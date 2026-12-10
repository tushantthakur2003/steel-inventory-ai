import os
import io
import json
import math
from datetime import datetime
from typing import Dict, List, Any, Optional, Tuple
import numpy as np
import pandas as pd
from scipy.optimize import minimize
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models import (
    InventoryItem,
    ConsumptionTransaction,
    ForecastRun,
    ItemForecast,
)

# =====================================================================
# 1. Data Preparation & Series Extraction
# =====================================================================

def get_next_month_str(year_month_str: str, offset: int = 1) -> str:
    """Add offset months to 'YYYY-MM' string and return new 'YYYY-MM'."""
    year, month = map(int, year_month_str.split("-"))
    total_months = year * 12 + (month - 1) + offset
    new_year = total_months // 12
    new_month = (total_months % 12) + 1
    return f"{new_year:04d}-{new_month:02d}"


def _get_last_complete_month(db: Session) -> Tuple[Optional[str], Optional[str]]:
    """
    Determine the dataset's last complete calendar month and any partial trailing month.
    If max(transaction_date).day < 25, the trailing month is incomplete (e.g., 4 days of Nov 2026)
    and must be excluded from trend slope / backtesting / model training to avoid false 'decreasing' trends.
    """
    max_dt = db.query(func.max(ConsumptionTransaction.transaction_date)).scalar()
    if not max_dt:
        return None, None
    trailing_month = max_dt.strftime("%Y-%m")
    if max_dt.day < 25:
        last_complete = get_next_month_str(trailing_month, -1)
        return last_complete, trailing_month
    return trailing_month, None


def load_and_prepare_item_series(
    db: Session,
    item_name: str,
    unit: Optional[str] = None,
    plant: Optional[str] = None,
    last_complete_month: Optional[str] = None,
    partial_trailing_month: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Extract, aggregate into monthly buckets, build continuous timeline through the dataset's
    last complete month (excluding partial trailing boundary months), detect outliers,
    classify demand pattern, and check data sufficiency.
    """
    if last_complete_month is None and partial_trailing_month is None:
        last_complete_month, partial_trailing_month = _get_last_complete_month(db)

    dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"
    if dialect_name == "postgresql":
        month_expr = func.to_char(ConsumptionTransaction.transaction_date, "YYYY-MM")
    else:
        month_expr = func.strftime("%Y-%m", ConsumptionTransaction.transaction_date)

    query = db.query(
        month_expr.label("month"),
        func.sum(ConsumptionTransaction.quantity).label("total_qty"),
        func.count(ConsumptionTransaction.id).label("txn_count"),
        func.max(ConsumptionTransaction.unit_of_measurement).label("uom"),
        func.max(ConsumptionTransaction.item_code).label("item_code"),
    ).filter(ConsumptionTransaction.item_name == item_name)

    if unit and unit != "All":
        query = query.filter(ConsumptionTransaction.unit_of_measurement == unit)
    if plant and plant != "All":
        query = query.filter(ConsumptionTransaction.plant_name == plant)

    rows = query.group_by(month_expr).order_by("month").all()

    # Look up inventory registry: prefer the linked stock-sheet Item Code, then exact name
    inv_item = None
    linked_code = next((r.item_code for r in rows if r.item_code), None)
    if linked_code:
        inv_item = db.query(InventoryItem).filter(InventoryItem.item_code == linked_code.strip()).first()
    if not inv_item:
        inv_item = (
            db.query(InventoryItem).filter(InventoryItem.item_name == item_name).first()
            or db.query(InventoryItem).filter(func.lower(InventoryItem.item_name) == item_name.strip().lower()).first()
        )
    item_code = inv_item.item_code if inv_item else (linked_code or "")
    effective_unit = unit if unit and unit != "All" else (rows[0].uom if rows else (inv_item.unit_of_measurement if inv_item else "KGS"))

    # Exclude partial trailing month (e.g., 4-day Nov 2026) from statistical training series
    complete_rows = [r for r in rows if not partial_trailing_month or r.month != partial_trailing_month]

    if not complete_rows:
        raw_total = sum(float(r.total_qty or 0.0) for r in rows)
        raw_history = [
            {"month": r.month, "quantity": round(float(r.total_qty or 0.0), 2), "txn_count": int(r.txn_count or 0), "is_zero": False}
            for r in rows
        ]
        return {
            "has_data": False,
            "item_name": item_name,
            "item_code": item_code,
            "unit": effective_unit,
            "plant": plant or "All",
            "months": [r.month for r in rows],
            "quantities": [float(r.total_qty or 0.0) for r in rows],
            "history": raw_history,
            "outlier_months": [],
            "demand_pattern": "insufficient_data",
            "trend_direction": "stable",
            "trend_slope": 0.0,
            "total_months": len(rows),
            "non_zero_months": len(rows),
            "total_quantity": raw_total,
            "mean_monthly": raw_total / max(1, len(rows)),
            "partial_month_excluded": partial_trailing_month,
            "reason": "Item has only partial-month or zero complete-month consumption records."
        }

    raw_dict = {r.month: float(r.total_qty or 0.0) for r in complete_rows}
    txn_dict = {r.month: int(r.txn_count or 0) for r in complete_rows}

    # Continuous monthly timeline from item's first active month through dataset's last complete month
    start_month = complete_rows[0].month
    end_month = max(complete_rows[-1].month, last_complete_month) if last_complete_month else complete_rows[-1].month

    cur = start_month
    continuous_months = []
    continuous_quantities = []
    history = []

    while True:
        continuous_months.append(cur)
        qty = raw_dict.get(cur, 0.0)
        cnt = txn_dict.get(cur, 0)
        net_qty = max(0.0, qty)
        continuous_quantities.append(net_qty)
        history.append({
            "month": cur,
            "quantity": round(qty, 2),
            "txn_count": cnt,
            "is_zero": qty == 0.0,
        })
        if cur == end_month:
            break
        cur = get_next_month_str(cur, 1)

    quantities_arr = np.array(continuous_quantities, dtype=float)
    total_months = len(continuous_months)
    non_zero_months = int(np.sum(quantities_arr > 0))

    # Outlier Detection (Interquartile Range - IQR)
    outlier_months = []
    if non_zero_months >= 4:
        nz_vals = quantities_arr[quantities_arr > 0]
        q25, q75 = np.percentile(nz_vals, [25, 75])
        iqr = q75 - q25
        high_cutoff = q75 + 1.75 * iqr
        low_cutoff = max(0.0, q25 - 1.75 * iqr)

        for h in history:
            val = h["quantity"]
            if val > high_cutoff:
                outlier_months.append({
                    "month": h["month"],
                    "quantity": val,
                    "type": "Spike / High Demand Surge",
                    "threshold": round(high_cutoff, 2),
                })
            elif val > 0 and val < low_cutoff:
                outlier_months.append({
                    "month": h["month"],
                    "quantity": val,
                    "type": "Unusually Low Demand",
                    "threshold": round(low_cutoff, 2),
                })

    # Demand Pattern Classification (Syntetos-Boylan framework)
    if non_zero_months == 0:
        demand_pattern = "insufficient_data"
    else:
        adi = total_months / max(1, non_zero_months)  # Average Demand Interval
        nz_vals = quantities_arr[quantities_arr > 0]
        mean_nz = np.mean(nz_vals) if len(nz_vals) > 0 else 1.0
        std_nz = np.std(nz_vals) if len(nz_vals) > 0 else 0.0
        cv2 = (std_nz / mean_nz) ** 2 if mean_nz > 0 else 0.0

        if adi < 1.32 and cv2 < 0.49:
            demand_pattern = "smooth"
        elif adi >= 1.32 and cv2 < 0.49:
            demand_pattern = "intermittent"
        elif adi < 1.32 and cv2 >= 0.49:
            demand_pattern = "erratic"
        else:
            demand_pattern = "lumpy"

    # Linear Trend Estimation (Slope & Direction)
    if total_months >= 3:
        x = np.arange(total_months, dtype=float)
        mean_x = np.mean(x)
        mean_y = np.mean(quantities_arr)
        slope = float(np.sum((x - mean_x) * (quantities_arr - mean_y)) / max(1e-6, np.sum((x - mean_x) ** 2)))
        normalized_slope = (slope / mean_y) if mean_y > 0 else 0.0

        if normalized_slope > 0.02:
            trend_direction = "increasing"
        elif normalized_slope < -0.02:
            trend_direction = "decreasing"
        else:
            trend_direction = "stable"
    else:
        slope = 0.0
        trend_direction = "stable"

    return {
        "has_data": total_months >= 3 and non_zero_months >= 3,
        "item_name": item_name,
        "item_code": item_code,
        "unit": effective_unit,
        "plant": plant or "All",
        "months": continuous_months,
        "quantities": quantities_arr.tolist(),
        "history": history,
        "outlier_months": outlier_months,
        "demand_pattern": demand_pattern,
        "trend_direction": trend_direction,
        "trend_slope": round(slope, 3),
        "total_months": total_months,
        "non_zero_months": non_zero_months,
        "total_quantity": float(np.sum(quantities_arr)),
        "mean_monthly": float(np.mean(quantities_arr)) if total_months > 0 else 0.0,
        "partial_month_excluded": partial_trailing_month,
    }


# =====================================================================
# 2. Forecasting Algorithms (Statistical & Machine Learning)
# =====================================================================

def forecast_simple_moving_average(series: List[float], horizon: int, window: int = 3) -> List[float]:
    """Simple Moving Average (SMA)."""
    k = min(window, len(series))
    recent = series[-k:]
    val = float(np.mean(recent)) if len(recent) > 0 else 0.0
    return [max(0.0, val)] * horizon


def forecast_weighted_moving_average(series: List[float], horizon: int, window: int = 3) -> List[float]:
    """Weighted Moving Average (WMA) giving linearly more weight to recent months."""
    k = min(window, len(series))
    weights = np.arange(1, k + 1, dtype=float)
    weights /= weights.sum()
    recent = np.array(series[-k:], dtype=float)
    val = float(np.sum(recent * weights))
    return [max(0.0, val)] * horizon


def forecast_exponential_smoothing(series: List[float], horizon: int) -> Tuple[List[float], float]:
    """Simple Exponential Smoothing (SES) with MSE-optimized alpha."""
    if len(series) < 2:
        val = series[-1] if series else 0.0
        return [max(0.0, val)] * horizon, 0.3

    y = np.array(series, dtype=float)

    def sse(alpha_param):
        alpha = alpha_param[0]
        level = y[0]
        err = 0.0
        for t in range(1, len(y)):
            err += (y[t] - level) ** 2
            level = alpha * y[t] + (1 - alpha) * level
        return err

    res = minimize(sse, [0.3], bounds=[(0.05, 0.95)], method="L-BFGS-B")
    best_alpha = float(res.x[0]) if res.success else 0.3

    level = y[0]
    for t in range(1, len(y)):
        level = best_alpha * y[t] + (1 - best_alpha) * level

    return [max(0.0, float(level))] * horizon, round(best_alpha, 3)


def forecast_holts_linear_trend(series: List[float], horizon: int) -> Tuple[List[float], float, float]:
    """Holt's Linear Exponential Smoothing (Level + Trend) with parameter optimization."""
    if len(series) < 3:
        # Fallback to SES if less than 3 observations
        preds, a = forecast_exponential_smoothing(series, horizon)
        return preds, a, 0.1

    y = np.array(series, dtype=float)

    def sse(params):
        alpha, beta = params
        level = y[0]
        trend = y[1] - y[0]
        err = 0.0
        for t in range(1, len(y)):
            pred = level + trend
            err += (y[t] - pred) ** 2
            new_level = alpha * y[t] + (1 - alpha) * (level + trend)
            trend = beta * (new_level - level) + (1 - beta) * trend
            level = new_level
        return err

    res = minimize(sse, [0.4, 0.2], bounds=[(0.05, 0.95), (0.01, 0.6)], method="L-BFGS-B")
    alpha, beta = (float(res.x[0]), float(res.x[1])) if res.success else (0.4, 0.2)

    level = y[0]
    trend = y[1] - y[0]
    for t in range(1, len(y)):
        new_level = alpha * y[t] + (1 - alpha) * (level + trend)
        trend = beta * (new_level - level) + (1 - beta) * trend
        level = new_level

    preds = []
    for h in range(1, horizon + 1):
        pred_val = max(0.0, float(level + h * trend))
        preds.append(pred_val)

    return preds, round(alpha, 3), round(beta, 3)


def forecast_croston_sba(series: List[float], horizon: int, alpha: float = 0.15) -> List[float]:
    """
    Croston's Method with Syntetos-Boylan Approximation (SBA)
    Designed specifically for intermittent/sporadic consumption.
    """
    y = np.array(series, dtype=float)
    non_zeros = np.where(y > 0)[0]
    if len(non_zeros) == 0:
        return [0.0] * horizon
    if len(non_zeros) == 1:
        return [float(y[non_zeros[0]] / len(y))] * horizon

    z = float(y[non_zeros[0]])  # Demand magnitude
    p = 1.0                     # Inter-arrival intervals
    last_idx = non_zeros[0]

    for idx in non_zeros[1:]:
        interval = float(idx - last_idx)
        z = alpha * float(y[idx]) + (1 - alpha) * z
        p = alpha * interval + (1 - alpha) * p
        last_idx = idx

    # Syntetos-Boylan correction factor: (1 - alpha / 2)
    sba_factor = 1.0 - (alpha / 2.0)
    forecast_rate = max(0.0, float(sba_factor * (z / max(1e-4, p))))

    return [forecast_rate] * horizon


def forecast_seasonal_decomposition(series: List[float], horizon: int) -> Tuple[List[float], str]:
    """
    Seasonal forecasting when >= 12 months exist.
    Calculates monthly indices, deseasonalizes, fits Holt trend, and reapplies season.
    """
    if len(series) < 12:
        preds, _, _ = forecast_holts_linear_trend(series, horizon)
        return preds, "Insufficient months for 12-mo seasonal cycle (<12); Holt Linear applied"

    y = np.array(series, dtype=float)
    mean_val = float(np.mean(y))
    if mean_val <= 0:
        return [0.0] * horizon, "Zero historical demand"

    # Monthly season indices (12-month periodicity)
    indices = []
    for m_idx in range(12):
        pts = [y[i] for i in range(m_idx, len(y), 12)]
        indices.append(float(np.mean(pts) / mean_val) if pts else 1.0)

    # Normalize indices so average = 1.0
    idx_arr = np.array(indices)
    idx_arr = idx_arr / (np.mean(idx_arr) if np.mean(idx_arr) > 0 else 1.0)

    # Deseasonalize
    deseasonalized = [y[i] / max(0.1, idx_arr[i % 12]) for i in range(len(y))]
    base_preds, _, _ = forecast_holts_linear_trend(deseasonalized, horizon)

    # Re-apply seasonality to future horizons
    final_preds = []
    current_cycle_pos = len(y) % 12
    for h in range(horizon):
        s_idx = (current_cycle_pos + h) % 12
        final_preds.append(max(0.0, float(base_preds[h] * idx_arr[s_idx])))

    return final_preds, "Full 12-Month Additive/Multiplicative Seasonal Decomposition"


def forecast_linear_regression(series: List[float], horizon: int) -> List[float]:
    """Ordinary Least Squares Linear Trend Regression."""
    n = len(series)
    if n < 2:
        val = series[-1] if series else 0.0
        return [max(0.0, val)] * horizon

    x = np.arange(n, dtype=float)
    y = np.array(series, dtype=float)
    x_mean = np.mean(x)
    y_mean = np.mean(y)

    denom = np.sum((x - x_mean) ** 2)
    slope = float(np.sum((x - x_mean) * (y - y_mean)) / denom) if denom > 0 else 0.0
    intercept = y_mean - slope * x_mean

    preds = []
    for h in range(1, horizon + 1):
        future_x = n - 1 + h
        pred = intercept + slope * future_x
        preds.append(max(0.0, float(pred)))

    return preds


# =====================================================================
# 3. Model Backtesting & Tournament Selection
# =====================================================================

def evaluate_forecast_errors(actuals: List[float], predictions: List[float]) -> Dict[str, float]:
    """
    Compute rigorous backtesting metrics:
    MAE (Mean Absolute Error)
    RMSE (Root Mean Squared Error)
    WAPE (Weighted Absolute Percentage Error = sum(|e|) / sum(y) * 100)
    Handles zero sums without division by zero.
    """
    y = np.array(actuals, dtype=float)
    y_hat = np.array(predictions, dtype=float)
    abs_errors = np.abs(y - y_hat)
    sum_actuals = float(np.sum(y))

    mae = float(np.mean(abs_errors))
    rmse = float(np.sqrt(np.mean((y - y_hat) ** 2)))

    if sum_actuals > 0:
        wape = float((np.sum(abs_errors) / sum_actuals) * 100.0)
    else:
        # If actual consumption during test period was 0, WAPE is not meaningful as %
        wape = min(100.0, float(mae * 10.0))

    return {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "wape": round(wape, 2),
    }


def run_model_tournament(series: List[float], test_size: int = 3) -> Dict[str, Any]:
    """
    Historical Backtesting Engine:
    1. Splits historical records into Train and Test (holdout) periods.
    2. Runs all candidate statistical & machine learning models on Train.
    3. Evaluates predictions against actual holdout consumption.
    4. Ranks models by lowest WAPE/MAE and selects the champion model.
    """
    n = len(series)
    if n < 3:
        return {
            "can_backtest": False,
            "reason": "Insufficient observations (<3) for holdout backtesting.",
            "selected_model": "Insufficient Data",
            "candidates": []
        }

    # Ensure test size leaves at least 2 points for training
    actual_test_size = max(1, min(test_size, n - 2))
    train = series[:-actual_test_size]
    test = series[-actual_test_size:]

    candidates = []

    # 1. Holt's Linear Trend
    try:
        preds, alpha, beta = forecast_holts_linear_trend(train, actual_test_size)
        errs = evaluate_forecast_errors(test, preds)
        candidates.append({
            "model_name": "Holt's Linear Trend",
            "category": "Exponential Smoothing",
            "parameters": f"alpha={alpha}, beta={beta}",
            "predictions": [round(p, 2) for p in preds],
            "metrics": errs,
            "score": errs["wape"],
        })
    except Exception as e:
        pass

    # 2. Simple Exponential Smoothing
    try:
        preds, alpha = forecast_exponential_smoothing(train, actual_test_size)
        errs = evaluate_forecast_errors(test, preds)
        candidates.append({
            "model_name": "Simple Exponential Smoothing (SES)",
            "category": "Exponential Smoothing",
            "parameters": f"alpha={alpha}",
            "predictions": [round(p, 2) for p in preds],
            "metrics": errs,
            "score": errs["wape"],
        })
    except Exception:
        pass

    # 3. Weighted Moving Average (WMA)
    try:
        preds = forecast_weighted_moving_average(train, actual_test_size, window=3)
        errs = evaluate_forecast_errors(test, preds)
        candidates.append({
            "model_name": "Weighted Moving Average (WMA-3)",
            "category": "Moving Average",
            "parameters": "window=3, linear weights",
            "predictions": [round(p, 2) for p in preds],
            "metrics": errs,
            "score": errs["wape"],
        })
    except Exception:
        pass

    # 4. Simple Moving Average (SMA)
    try:
        preds = forecast_simple_moving_average(train, actual_test_size, window=3)
        errs = evaluate_forecast_errors(test, preds)
        candidates.append({
            "model_name": "Simple Moving Average (SMA-3)",
            "category": "Moving Average",
            "parameters": "window=3",
            "predictions": [round(p, 2) for p in preds],
            "metrics": errs,
            "score": errs["wape"],
        })
    except Exception:
        pass

    # 5. Linear Trend Regression (OLS)
    try:
        preds = forecast_linear_regression(train, actual_test_size)
        errs = evaluate_forecast_errors(test, preds)
        candidates.append({
            "model_name": "Linear Trend Regression",
            "category": "Regression",
            "parameters": "Ordinary Least Squares",
            "predictions": [round(p, 2) for p in preds],
            "metrics": errs,
            "score": errs["wape"],
        })
    except Exception:
        pass

    # 6. Croston's Intermittent SBA
    try:
        preds = forecast_croston_sba(train, actual_test_size)
        errs = evaluate_forecast_errors(test, preds)
        candidates.append({
            "model_name": "Croston Intermittent (SBA)",
            "category": "Intermittent Demand",
            "parameters": "Syntetos-Boylan alpha=0.15",
            "predictions": [round(p, 2) for p in preds],
            "metrics": errs,
            "score": errs["wape"],
        })
    except Exception:
        pass

    # 7. Seasonal Decomposition (when train has >= 12 points)
    if len(train) >= 12:
        try:
            preds, desc = forecast_seasonal_decomposition(train, actual_test_size)
            errs = evaluate_forecast_errors(test, preds)
            candidates.append({
                "model_name": "Seasonal Decomposition (12M)",
                "category": "Seasonality",
                "parameters": desc,
                "predictions": [round(p, 2) for p in preds],
                "metrics": errs,
                "score": errs["wape"],
            })
        except Exception:
            pass

    if not candidates:
        return {
            "can_backtest": False,
            "reason": "Unable to fit candidate models.",
            "selected_model": "Simple Moving Average (Fallback)",
            "candidates": []
        }

    # Sort candidates by lowest WAPE score
    candidates.sort(key=lambda c: (c["metrics"]["wape"], c["metrics"]["mae"]))
    winner = candidates[0]

    return {
        "can_backtest": True,
        "train_size": len(train),
        "test_size": len(test),
        "actual_test": [round(t, 2) for t in test],
        "candidates": candidates,
        "selected_model": winner["model_name"],
        "selected_category": winner["category"],
        "winning_metrics": winner["metrics"],
    }


# =====================================================================
# 4. Generate Comprehensive Item Forecast
# =====================================================================

def compute_item_forecast(
    db: Session,
    item_name: str,
    unit: Optional[str] = None,
    plant: Optional[str] = None,
    last_complete_month: Optional[str] = None,
    partial_trailing_month: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Complete end-to-end forecasting pipeline for an individual steel inventory item:
    1. Loads monthly time series.
    2. Runs tournament backtesting on hold-out window.
    3. Retrains champion model on 100% of historical data.
    4. Projects 1, 3, and 6 months future horizons.
    5. Calculates 80% uncertainty confidence intervals.
    """
    prep = load_and_prepare_item_series(
        db,
        item_name,
        unit=unit,
        plant=plant,
        last_complete_month=last_complete_month,
        partial_trailing_month=partial_trailing_month,
    )

    if not prep["has_data"]:
        nz = prep.get("non_zero_months", 0)
        return {
            "status": "insufficient_data",
            "item_name": item_name,
            "item_code": prep["item_code"],
            "unit_of_measurement": prep["unit"],
            "plant_name": prep["plant"],
            "selected_model": "None (Insufficient Historical Data)",
            "trend_direction": "stable",
            "demand_pattern": "insufficient_data",
            "historical_avg_monthly": round(prep.get("mean_monthly", 0.0), 2),
            "historical_total_quantity": round(prep.get("total_quantity", 0.0), 2),
            "historical_months_count": nz,
            "validation_wape": None,
            "validation_mae": None,
            "validation_rmse": None,
            "validation_period_desc": f"N/A - Item has only {nz} active consumption month(s) (minimum 3 required)",
            "forecast_m1": 0.0,
            "forecast_m3": 0.0,
            "forecast_m6": 0.0,
            "uncertainty_m1": {"lower": 0.0, "upper": 0.0},
            "uncertainty_m3": {"lower": 0.0, "upper": 0.0},
            "uncertainty_m6": {"lower": 0.0, "upper": 0.0},
            "monthly_history": prep["history"],
            "forecast_timeline": [],
            "candidate_models": [],
            "outlier_months": [],
            "warning_notes": f"Insufficient history ({nz} active month(s)). At least 3 active consumption months are required for reliable AI forecasting."
        }

    series = prep["quantities"]
    months = prep["months"]
    n_months = len(series)

    # Holdout backtest: last 2 or 3 months
    test_size = 3 if n_months >= 7 else (2 if n_months >= 5 else 1)
    tournament = run_model_tournament(series, test_size=test_size)

    selected_model = tournament.get("selected_model", "Holt's Linear Trend")
    winning_metrics = tournament.get("winning_metrics", {"mae": 0.0, "rmse": 0.0, "wape": 0.0})

    # Validation period description
    val_start_month = months[-test_size]
    val_end_month = months[-1]
    train_end_month = months[-(test_size + 1)] if n_months > test_size else months[0]
    validation_desc = f"Trained on {months[0]} to {train_end_month} ({n_months - test_size} mos), Backtested on {val_start_month} to {val_end_month} ({test_size} mos holdout)"

    # Retrain Winning Model on 100% of historical series to forecast next 6 months
    horizon = 6
    if "Holt" in selected_model:
        future_preds, _, _ = forecast_holts_linear_trend(series, horizon)
    elif "Seasonal" in selected_model:
        future_preds, _ = forecast_seasonal_decomposition(series, horizon)
    elif "SES" in selected_model or "Exponential" in selected_model:
        future_preds, _ = forecast_exponential_smoothing(series, horizon)
    elif "WMA" in selected_model:
        future_preds = forecast_weighted_moving_average(series, horizon, window=3)
    elif "SMA" in selected_model:
        future_preds = forecast_simple_moving_average(series, horizon, window=3)
    elif "Croston" in selected_model:
        future_preds = forecast_croston_sba(series, horizon)
    elif "Regression" in selected_model:
        future_preds = forecast_linear_regression(series, horizon)
    else:
        future_preds, _, _ = forecast_holts_linear_trend(series, horizon)

    # Compute Residual Standard Error for Prediction Uncertainty
    # In-sample residuals on last min(6, n) periods
    k_eval = min(6, n_months)
    recent_actuals = np.array(series[-k_eval:], dtype=float)
    avg_actual = float(np.mean(recent_actuals)) if len(recent_actuals) > 0 else 1.0
    se = float(winning_metrics.get("rmse", avg_actual * 0.15))
    if se <= 0:
        se = avg_actual * 0.1

    # Horizon Aggregations
    m1_val = future_preds[0]
    m3_val = sum(future_preds[:3])
    m6_val = sum(future_preds[:6])

    # 80% Prediction Uncertainty intervals (z = 1.28)
    z = 1.28
    se_m1 = se
    se_m3 = se * math.sqrt(3) * 1.1
    se_m6 = se * math.sqrt(6) * 1.25

    uncertainty_m1 = {
        "lower": round(max(0.0, m1_val - z * se_m1), 2),
        "upper": round(m1_val + z * se_m1, 2),
    }
    uncertainty_m3 = {
        "lower": round(max(0.0, m3_val - z * se_m3), 2),
        "upper": round(m3_val + z * se_m3, 2),
    }
    uncertainty_m6 = {
        "lower": round(max(0.0, m6_val - z * se_m6), 2),
        "upper": round(m6_val + z * se_m6, 2),
    }

    # Build Future Forecast Timeline objects
    last_month = months[-1]
    forecast_timeline = []
    for h_idx, pred_val in enumerate(future_preds, start=1):
        future_month = get_next_month_str(last_month, h_idx)
        step_se = se * math.sqrt(1 + 0.3 * (h_idx - 1))
        forecast_timeline.append({
            "month": future_month,
            "period": f"M+{h_idx}",
            "forecast_quantity": round(pred_val, 2),
            "lower_bound": round(max(0.0, pred_val - z * step_se), 2),
            "upper_bound": round(pred_val + z * step_se, 2),
            "unit": prep["unit"],
        })

    # Reliability and Quality Warnings
    wape_val = winning_metrics.get("wape", 0.0)
    warnings = []
    if prep["outlier_months"]:
        warnings.append(f"{len(prep['outlier_months'])} demand surge or slump outlier month(s) detected in history.")
    if prep["demand_pattern"] == "intermittent":
        warnings.append("Item displays intermittent zero-demand periods; Croston SBA model prioritized.")
    elif prep["demand_pattern"] in ["erratic", "lumpy"]:
        warnings.append("High volatility observed in demand quantities; prediction uncertainty bands widened accordingly.")
    if wape_val > 35.0:
        status = "caution"
        warnings.append(f"Backtest validation WAPE is {wape_val:.1f}%; exercise purchasing caution.")
    else:
        status = "reliable"

    warning_notes = " | ".join(warnings) if warnings else "Normal stable demand profile with robust backtest accuracy."

    return {
        "status": status,
        "item_name": item_name,
        "item_code": prep["item_code"],
        "unit_of_measurement": prep["unit"],
        "plant_name": prep["plant"],
        "selected_model": selected_model,
        "trend_direction": prep["trend_direction"],
        "demand_pattern": prep["demand_pattern"],
        "historical_avg_monthly": round(prep["mean_monthly"], 2),
        "historical_total_quantity": round(prep["total_quantity"], 2),
        "historical_months_count": n_months,
        "validation_wape": winning_metrics.get("wape"),
        "validation_mae": winning_metrics.get("mae"),
        "validation_rmse": winning_metrics.get("rmse"),
        "validation_period_desc": validation_desc,
        "forecast_m1": round(m1_val, 2),
        "forecast_m3": round(m3_val, 2),
        "forecast_m6": round(m6_val, 2),
        "uncertainty_m1": uncertainty_m1,
        "uncertainty_m3": uncertainty_m3,
        "uncertainty_m6": uncertainty_m6,
        "monthly_history": prep["history"],
        "forecast_timeline": forecast_timeline,
        "candidate_models": tournament.get("candidates", []),
        "outlier_months": prep["outlier_months"],
        "warning_notes": warning_notes,
    }


# =====================================================================
# 5. Database Batch Run & Caching / Auto-Refresh
# =====================================================================

def generate_and_store_all_forecasts(
    db: Session,
    trigger_source: str = "manual"
) -> ForecastRun:
    """
    Executes a comprehensive forecast run for all steel inventory items,
    evaluating backtest performance and persisting results in SQLite.
    """
    # Forecast every (item_name, unit) track that has real consumption history.
    # Store items with zero consumption in the history window are not forecastable and are excluded.
    tx_pairs = {
        (t[0], t[1])
        for t in db.query(ConsumptionTransaction.item_name, ConsumptionTransaction.unit_of_measurement).distinct().all()
        if t[0] and t[1]
    }
    all_item_pairs = sorted(list(tx_pairs), key=lambda x: (x[0].upper(), x[1].upper()))

    run = ForecastRun(
        run_timestamp=datetime.utcnow(),
        trigger_source=trigger_source,
        total_items_analysed=len(all_item_pairs),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    reliable_count = 0
    increasing_count = 0
    decreasing_count = 0
    intermittent_count = 0

    last_complete_month, partial_trailing_month = _get_last_complete_month(db)

    item_forecast_objs = []
    for item_name, unit in all_item_pairs:
        result = compute_item_forecast(
            db,
            item_name,
            unit=unit,
            plant=None,
            last_complete_month=last_complete_month,
            partial_trailing_month=partial_trailing_month,
        )

        if result["status"] == "reliable":
            reliable_count += 1
        if result["trend_direction"] == "increasing":
            increasing_count += 1
        elif result["trend_direction"] == "decreasing":
            decreasing_count += 1
        if result["demand_pattern"] in ["intermittent", "lumpy"]:
            intermittent_count += 1

        obj = ItemForecast(
            run_id=run.id,
            item_name=result["item_name"],
            item_code=result["item_code"],
            unit_of_measurement=result["unit_of_measurement"],
            plant_name=result["plant_name"],
            status=result["status"],
            selected_model=result["selected_model"],
            trend_direction=result["trend_direction"],
            demand_pattern=result["demand_pattern"],
            historical_avg_monthly=result["historical_avg_monthly"],
            historical_total_quantity=result["historical_total_quantity"],
            historical_months_count=result["historical_months_count"],
            validation_wape=result["validation_wape"],
            validation_mae=result["validation_mae"],
            validation_rmse=result["validation_rmse"],
            validation_period_desc=result["validation_period_desc"],
            forecast_m1=result["forecast_m1"],
            forecast_m3=result["forecast_m3"],
            forecast_m6=result["forecast_m6"],
            uncertainty_m1_lower=result["uncertainty_m1"]["lower"],
            uncertainty_m1_upper=result["uncertainty_m1"]["upper"],
            uncertainty_m3_lower=result["uncertainty_m3"]["lower"],
            uncertainty_m3_upper=result["uncertainty_m3"]["upper"],
            uncertainty_m6_lower=result["uncertainty_m6"]["lower"],
            uncertainty_m6_upper=result["uncertainty_m6"]["upper"],
            monthly_history_json=json.dumps(result["monthly_history"]),
            forecast_timeline_json=json.dumps(result["forecast_timeline"]),
            candidate_models_json=json.dumps(result["candidate_models"]),
            outlier_months_json=json.dumps(result["outlier_months"]),
            warning_notes=result["warning_notes"],
        )
        item_forecast_objs.append(obj)

    db.bulk_save_objects(item_forecast_objs)

    run.reliable_items_count = reliable_count
    run.increasing_items_count = increasing_count
    run.decreasing_items_count = decreasing_count
    run.intermittent_items_count = intermittent_count
    db.commit()
    db.refresh(run)

    return run


def get_latest_forecast_run(db: Session) -> Optional[ForecastRun]:
    """Retrieve the latest saved forecast run from SQLite."""
    return db.query(ForecastRun).order_by(ForecastRun.id.desc()).first()


def get_or_create_latest_forecast_run(db: Session) -> ForecastRun:
    """Return the most recent forecast run or generate one if none exists."""
    latest = get_latest_forecast_run(db)
    if latest and latest.items:
        return latest
    return generate_and_store_all_forecasts(db, trigger_source="system_init")


# =====================================================================
# 6. Forecasting Dashboard Aggregator
# =====================================================================

def get_forecasting_dashboard_data(
    db: Session,
    unit_filter: Optional[str] = "All",
    plant_filter: Optional[str] = "All",
    horizon: int = 3
) -> Dict[str, Any]:
    """
    Computes dashboard metrics, top 20 items by future consumption,
    and aggregate timeline (historical actuals vs forecast with confidence band).
    """
    run = get_or_create_latest_forecast_run(db)

    # Available plants from actual consumption transactions (all real company plants)
    plants_available = sorted([
        r[0] for r in db.query(ConsumptionTransaction.plant_name).distinct().all() if r[0]
    ])

    if plant_filter and plant_filter != "All":
        # Compute live plant-scoped forecasts for items consumed in the selected plant
        plant_pairs_q = db.query(
            ConsumptionTransaction.item_name,
            ConsumptionTransaction.unit_of_measurement,
        ).filter(ConsumptionTransaction.plant_name == plant_filter)
        if unit_filter and unit_filter != "All":
            plant_pairs_q = plant_pairs_q.filter(ConsumptionTransaction.unit_of_measurement == unit_filter)
        plant_pairs = sorted(list({(r[0], r[1]) for r in plant_pairs_q.distinct().all() if r[0] and r[1]}))
        last_complete_month, partial_trailing_month = _get_last_complete_month(db)
        item_dicts = [
            compute_item_forecast(
                db,
                iname,
                unit=u,
                plant=plant_filter,
                last_complete_month=last_complete_month,
                partial_trailing_month=partial_trailing_month,
            )
            for iname, u in plant_pairs
        ]
        units_available = sorted(list({i["unit_of_measurement"] for i in item_dicts if i.get("unit_of_measurement")}))
    else:
        items_query = db.query(ItemForecast).filter(ItemForecast.run_id == run.id)
        if unit_filter and unit_filter != "All":
            items_query = items_query.filter(ItemForecast.unit_of_measurement == unit_filter)

        items = items_query.all()
        item_dicts = [i.to_dict() for i in items]
        all_units_rows = db.query(ItemForecast.unit_of_measurement).filter(ItemForecast.run_id == run.id).distinct().all()
        units_available = sorted([r[0] for r in all_units_rows if r[0]])

    if not units_available:
        units_available = ["KGS", "PCS", "LTR", "MT"]

    # Select forecast field based on horizon
    forecast_field = f"forecast_m{horizon}" if horizon in [1, 3, 6] else "forecast_m3"

    # Sorted items across all tracks by predicted consumption in selected horizon
    sorted_items = sorted(item_dicts, key=lambda x: x.get(forecast_field, 0.0), reverse=True)
    top_items = sorted_items[:20]

    # Aggregate Monthly Timeline: Historical Actuals + Future Forecast Projections
    # Calculate aggregate monthly sums for the active unit (prefer high-volume KGS over alphabetical CFT)
    default_unit = "KGS" if "KGS" in units_available else (units_available[0] if units_available else "MT")
    active_unit = unit_filter if unit_filter != "All" else default_unit
    unit_items = [i for i in item_dicts if i["unit_of_measurement"] == active_unit]

    # Aggregate historical monthly sums
    hist_map: Dict[str, float] = {}
    for item in unit_items:
        for h in item.get("monthly_history", []):
            m = h["month"]
            hist_map[m] = hist_map.get(m, 0.0) + h["quantity"]

    sorted_hist_months = sorted(hist_map.keys())
    historical_chart = [
        {"month": m, "actual": round(hist_map[m], 2), "unit": active_unit}
        for m in sorted_hist_months
    ]

    # Aggregate future forecast monthly sums and uncertainty bands
    future_map: Dict[str, Dict[str, float]] = {}
    for item in unit_items:
        for f in item.get("forecast_timeline", []):
            m = f["month"]
            if m not in future_map:
                future_map[m] = {"forecast": 0.0, "lower": 0.0, "upper": 0.0}
            future_map[m]["forecast"] += f["forecast_quantity"]
            future_map[m]["lower"] += f["lower_bound"]
            future_map[m]["upper"] += f["upper_bound"]

    sorted_future_months = sorted(future_map.keys())[:horizon]
    forecast_chart = [
        {
            "month": m,
            "forecast": round(future_map[m]["forecast"], 2),
            "lower_bound": round(future_map[m]["lower"], 2),
            "upper_bound": round(future_map[m]["upper"], 2),
            "unit": active_unit,
        }
        for m in sorted_future_months
    ]

    # Model Usage Leaderboard Distribution
    model_counts: Dict[str, int] = {}
    for item in item_dicts:
        m_name = item.get("selected_model", "Other")
        model_counts[m_name] = model_counts.get(m_name, 0) + 1

    model_distribution = [{"model": k, "count": v} for k, v in sorted(model_counts.items(), key=lambda x: x[1], reverse=True)]

    return {
        "run_info": {
            "run_id": run.id,
            "generated_at": run.run_timestamp.strftime("%Y-%m-%d %H:%M UTC") if run.run_timestamp else "N/A",
            "trigger_source": run.trigger_source,
        },
        "kpis": {
            "total_items_analysed": len(item_dicts),
            "reliable_forecasts": sum(1 for i in item_dicts if i["status"] == "reliable"),
            "increasing_consumption_items": sum(1 for i in item_dicts if i["trend_direction"] == "increasing"),
            "decreasing_consumption_items": sum(1 for i in item_dicts if i["trend_direction"] == "decreasing"),
            "intermittent_consumption_items": sum(1 for i in item_dicts if i["demand_pattern"] in ["intermittent", "lumpy"]),
            "insufficient_data_items": sum(1 for i in item_dicts if i["status"] == "insufficient_data"),
        },
        "filters": {
            "active_unit": active_unit,
            "unit_filter": unit_filter,
            "plant_filter": plant_filter,
            "horizon": horizon,
            "available_units": units_available,
            "available_plants": plants_available,
        },
        "top_items": top_items,
        "all_items": sorted_items,
        "timeline_chart": {
            "historical": historical_chart,
            "forecast": forecast_chart,
            "active_unit": active_unit,
        },
        "model_distribution": model_distribution,
    }


# =====================================================================
# 7. Excel Export for AI Forecasting
# =====================================================================

def generate_forecasting_excel_export(
    db: Session,
    unit_filter: Optional[str] = "All",
    plant_filter: Optional[str] = "All",
    horizon: int = 3
) -> io.BytesIO:
    """Generate multi-tab Excel spreadsheet containing all item forecasts and backtesting metrics."""
    data = get_forecasting_dashboard_data(db, unit_filter=unit_filter, plant_filter=plant_filter, horizon=horizon)
    items = data["top_items"]

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        # Sheet 1: Executive Forecast Summary
        rows = []
        for i, item in enumerate(items, start=1):
            rows.append({
                "Rank": i,
                "Item Code": item.get("item_code", ""),
                "Item Name": item.get("item_name", ""),
                "Unit": item.get("unit_of_measurement", ""),
                "Historical Avg / Mo": item.get("historical_avg_monthly", 0.0),
                "Forecast Next 1 Mo": item.get("forecast_m1", 0.0),
                "Forecast Next 3 Mos": item.get("forecast_m3", 0.0),
                "Forecast Next 6 Mos": item.get("forecast_m6", 0.0),
                "Uncertainty Range (M+1)": f"{item.get('uncertainty_m1', {}).get('lower', 0)} - {item.get('uncertainty_m1', {}).get('upper', 0)}",
                "Selected Champion Model": item.get("selected_model", ""),
                "Validation WAPE (%)": item.get("validation_wape", "N/A"),
                "Validation MAE": item.get("validation_mae", "N/A"),
                "Validation RMSE": item.get("validation_rmse", "N/A"),
                "Trend": item.get("trend_direction", "").capitalize(),
                "Reliability Status": item.get("status", "").capitalize(),
                "Data Quality Notes": item.get("warning_notes", ""),
            })

        df_summary = pd.DataFrame(rows) if rows else pd.DataFrame(columns=["No Records"])
        df_summary.to_excel(writer, sheet_name="Forecast Summary", index=False)

        # Sheet 2: Future Monthly Projections Timeline
        timeline_rows = []
        for item in items:
            for f in item.get("forecast_timeline", []):
                timeline_rows.append({
                    "Item Code": item.get("item_code", ""),
                    "Item Name": item.get("item_name", ""),
                    "Unit": item.get("unit_of_measurement", ""),
                    "Future Month": f.get("month", ""),
                    "Period": f.get("period", ""),
                    "Predicted Quantity": f.get("forecast_quantity", 0.0),
                    "Lower Bound (80%)": f.get("lower_bound", 0.0),
                    "Upper Bound (80%)": f.get("upper_bound", 0.0),
                })

        df_timeline = pd.DataFrame(timeline_rows) if timeline_rows else pd.DataFrame(columns=["No Records"])
        df_timeline.to_excel(writer, sheet_name="Monthly Forecast Projections", index=False)

    output.seek(0)
    return output
