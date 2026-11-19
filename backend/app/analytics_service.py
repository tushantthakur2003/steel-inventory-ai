import io
import csv
from datetime import datetime
from typing import Dict, List, Any, Optional
import pandas as pd
from sqlalchemy.orm import Session
from sqlalchemy import func, distinct, extract
from fpdf import FPDF
from app.models import ConsumptionTransaction, UploadedFile


def get_available_filters(db: Session) -> Dict[str, Any]:
    """Retrieve distinct units, plants, cost centres, and date bounds from the database."""
    total_tx = db.query(func.count(ConsumptionTransaction.id)).scalar() or 0
    if total_tx == 0:
        return {
            "has_data": False,
            "units": [],
            "plants": [],
            "cost_centres": [],
            "date_min": None,
            "date_max": None,
            "total_transactions": 0,
        }

    units = [r[0] for r in db.query(distinct(ConsumptionTransaction.unit_of_measurement)).all() if r[0]]
    plants = [r[0] for r in db.query(distinct(ConsumptionTransaction.plant_name)).all() if r[0]]
    cost_centres = [r[0] for r in db.query(distinct(ConsumptionTransaction.cost_centre)).all() if r[0]]
    
    date_min = db.query(func.min(ConsumptionTransaction.transaction_date)).scalar()
    date_max = db.query(func.max(ConsumptionTransaction.transaction_date)).scalar()

    return {
        "has_data": True,
        "units": sorted(units),
        "plants": sorted(plants),
        "cost_centres": sorted(cost_centres),
        "date_min": date_min.strftime("%Y-%m-%d") if date_min else None,
        "date_max": date_max.strftime("%Y-%m-%d") if date_max else None,
        "total_transactions": total_tx,
    }


def compute_consumption_analytics(
    db: Session,
    unit_filter: Optional[str] = None,
    plant_filter: Optional[str] = None,
    cost_centre_filter: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate thorough consumption analysis while strictly respecting unit boundaries."""
    query = db.query(ConsumptionTransaction)

    # Apply date filters
    if date_from:
        try:
            d_from = datetime.strptime(date_from, "%Y-%m-%d")
            query = query.filter(ConsumptionTransaction.transaction_date >= d_from)
        except ValueError:
            pass
    if date_to:
        try:
            d_to = datetime.strptime(date_to, "%Y-%m-%d")
            d_to = d_to.replace(hour=23, minute=59, second=59)
            query = query.filter(ConsumptionTransaction.transaction_date <= d_to)
        except ValueError:
            pass

    # Apply categorical filters
    if plant_filter and plant_filter != "All":
        query = query.filter(ConsumptionTransaction.plant_name == plant_filter)
    if cost_centre_filter and cost_centre_filter != "All":
        query = query.filter(ConsumptionTransaction.cost_centre == cost_centre_filter)
    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            (ConsumptionTransaction.item_name.ilike(search_pattern)) |
            (ConsumptionTransaction.item_code.ilike(search_pattern))
        )

    all_tx = query.all()
    if not all_tx:
        return {
            "has_data": False,
            "total_transactions": 0,
            "unique_items": 0,
            "date_range": {"min": None, "max": None},
            "unit_breakdown": [],
            "top_20_items": [],
            "monthly_chart": [],
            "yearly_chart": [],
            "plant_chart": [],
            "cost_centre_chart": [],
            "active_unit": unit_filter or "None",
        }

    # Units breakdown across all matching records (NEVER COMBINE DIFFERENT UNITS)
    unit_totals: Dict[str, float] = {}
    unit_counts: Dict[str, int] = {}
    for tx in all_tx:
        u = tx.unit_of_measurement or "MT"
        unit_totals[u] = unit_totals.get(u, 0.0) + tx.quantity
        unit_counts[u] = unit_counts.get(u, 0) + 1

    unit_breakdown = [
        {"unit": u, "total_quantity": round(qty, 2), "transaction_count": unit_counts[u]}
        for u, qty in sorted(unit_totals.items(), key=lambda x: x[1], reverse=True)
    ]

    # Determine active unit: user selected or the one with the highest transaction count
    active_unit = unit_filter if unit_filter and unit_filter != "All" else unit_breakdown[0]["unit"]

    # Filter transactions for the active unit to ensure homogenous aggregations
    unit_tx = [tx for tx in all_tx if tx.unit_of_measurement == active_unit]

    # Global date range for the active records
    all_dates = [tx.transaction_date for tx in all_tx if tx.transaction_date]
    min_date = min(all_dates) if all_dates else None
    max_date = max(all_dates) if all_dates else None

    # Calculate month count for monthly average
    if min_date and max_date:
        months_span = max(1, (max_date.year - min_date.year) * 12 + max_date.month - min_date.month + 1)
    else:
        months_span = 1

    # Group by item for Top 20 items & trend calculation
    item_groups: Dict[str, Dict[str, Any]] = {}
    for tx in unit_tx:
        key = tx.item_name
        if key not in item_groups:
            item_groups[key] = {
                "item_name": tx.item_name,
                "item_code": tx.item_code or "",
                "unit": active_unit,
                "total_quantity": 0.0,
                "total_value": 0.0,
                "has_value": False,
                "transaction_count": 0,
                "monthly_distribution": {},
                "dates": [],
                "quantities": [],
            }
        item_groups[key]["total_quantity"] += tx.quantity
        if tx.value is not None:
            item_groups[key]["total_value"] += tx.value
            item_groups[key]["has_value"] = True
        item_groups[key]["transaction_count"] += 1
        
        m_key = tx.transaction_date.strftime("%Y-%m")
        item_groups[key]["monthly_distribution"][m_key] = (
            item_groups[key]["monthly_distribution"].get(m_key, 0.0) + tx.quantity
        )
        item_groups[key]["dates"].append(tx.transaction_date)
        item_groups[key]["quantities"].append(tx.quantity)

    # Compute item metrics and trends
    items_list = []
    midpoint_date = None
    if min_date and max_date and min_date != max_date:
        midpoint_date = min_date + (max_date - min_date) / 2

    for key, data in item_groups.items():
        total_q = data["total_quantity"]
        tx_count = data["transaction_count"]
        avg_monthly = total_q / months_span
        val = round(data["total_value"], 2) if data["has_value"] else None
        avg_rate = round(val / total_q, 2) if (val and total_q > 0) else None

        # Trend calculation: compare first half of time range vs second half
        trend = "Stable"
        if midpoint_date:
            h1_qty = sum(q for d, q in zip(data["dates"], data["quantities"]) if d <= midpoint_date)
            h2_qty = sum(q for d, q in zip(data["dates"], data["quantities"]) if d > midpoint_date)
            if h1_qty > 0 and h2_qty > 0:
                change_pct = ((h2_qty - h1_qty) / h1_qty) * 100
                if change_pct > 15:
                    trend = "Increasing"
                elif change_pct < -15:
                    trend = "Decreasing"
            elif h2_qty > 0 and h1_qty == 0:
                trend = "Increasing"
            elif h1_qty > 0 and h2_qty == 0:
                trend = "Decreasing"

        items_list.append({
            "item_name": data["item_name"],
            "item_code": data["item_code"],
            "unit": active_unit,
            "total_quantity": round(total_q, 2),
            "average_monthly": round(avg_monthly, 2),
            "transaction_count": tx_count,
            "total_value": val,
            "avg_rate": avg_rate,
            "trend": trend,
            "monthly_distribution": {k: round(v, 2) for k, v in data["monthly_distribution"].items()},
        })

    # Sort items by Total Consumption Quantity (descending) -> Top 20
    top_20_items = sorted(items_list, key=lambda x: x["total_quantity"], reverse=True)[:20]

    # Monthly aggregation (for active unit)
    monthly_data: Dict[str, Dict[str, Any]] = {}
    for tx in unit_tx:
        m_str = tx.transaction_date.strftime("%Y-%m")
        if m_str not in monthly_data:
            monthly_data[m_str] = {"month": m_str, "quantity": 0.0, "value": 0.0, "count": 0}
        monthly_data[m_str]["quantity"] += tx.quantity
        if tx.value:
            monthly_data[m_str]["value"] += tx.value
        monthly_data[m_str]["count"] += 1

    monthly_chart = [
        {
            "month": m,
            "quantity": round(v["quantity"], 2),
            "value": round(v["value"], 2),
            "count": v["count"],
            "unit": active_unit,
        }
        for m, v in sorted(monthly_data.items(), key=lambda x: x[0])
    ]

    # Yearly aggregation (for active unit)
    yearly_data: Dict[str, Dict[str, Any]] = {}
    for tx in unit_tx:
        y_str = tx.transaction_date.strftime("%Y")
        if y_str not in yearly_data:
            yearly_data[y_str] = {"year": y_str, "quantity": 0.0, "value": 0.0, "count": 0}
        yearly_data[y_str]["quantity"] += tx.quantity
        if tx.value:
            yearly_data[y_str]["value"] += tx.value
        yearly_data[y_str]["count"] += 1

    yearly_chart = [
        {
            "year": y,
            "quantity": round(v["quantity"], 2),
            "value": round(v["value"], 2),
            "count": v["count"],
            "unit": active_unit,
        }
        for y, v in sorted(yearly_data.items(), key=lambda x: x[0])
    ]

    # Plant-wise breakdown (for active unit)
    plant_data: Dict[str, Dict[str, Any]] = {}
    for tx in unit_tx:
        p_name = tx.plant_name or "Unassigned"
        if p_name not in plant_data:
            plant_data[p_name] = {"plant": p_name, "quantity": 0.0, "count": 0}
        plant_data[p_name]["quantity"] += tx.quantity
        plant_data[p_name]["count"] += 1

    plant_chart = [
        {
            "plant": p,
            "quantity": round(v["quantity"], 2),
            "count": v["count"],
            "unit": active_unit,
        }
        for p, v in sorted(plant_data.items(), key=lambda x: x[1]["quantity"], reverse=True)
    ]

    # Cost Centre breakdown (for active unit)
    cc_data: Dict[str, Dict[str, Any]] = {}
    for tx in unit_tx:
        cc_name = tx.cost_centre or "Unassigned"
        if cc_name not in cc_data:
            cc_data[cc_name] = {"cost_centre": cc_name, "quantity": 0.0, "count": 0}
        cc_data[cc_name]["quantity"] += tx.quantity
        cc_data[cc_name]["count"] += 1

    cost_centre_chart = [
        {
            "cost_centre": cc,
            "quantity": round(v["quantity"], 2),
            "count": v["count"],
            "unit": active_unit,
        }
        for cc, v in sorted(cc_data.items(), key=lambda x: x[1]["quantity"], reverse=True)
    ]

    unique_items_count = len({tx.item_name for tx in all_tx})

    return {
        "has_data": True,
        "total_transactions": len(all_tx),
        "active_unit_transactions": len(unit_tx),
        "unique_items": unique_items_count,
        "date_range": {
            "min": min_date.strftime("%Y-%m-%d") if min_date else None,
            "max": max_date.strftime("%Y-%m-%d") if max_date else None,
        },
        "active_unit": active_unit,
        "unit_breakdown": unit_breakdown,
        "top_20_items": top_20_items,
        "monthly_chart": monthly_chart,
        "yearly_chart": yearly_chart,
        "plant_chart": plant_chart,
        "cost_centre_chart": cost_centre_chart,
    }


def get_consumption_transactions(
    db: Session,
    skip: int = 0,
    limit: int = 100,
    plant: Optional[str] = None,
    cost_centre: Optional[str] = None,
    unit: Optional[str] = None,
    search: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Dict[str, Any]:
    """Paginated retrieval of imported consumption transactions for the Consumption page."""
    query = db.query(ConsumptionTransaction)

    if plant and plant != "All":
        query = query.filter(ConsumptionTransaction.plant_name == plant)
    if cost_centre and cost_centre != "All":
        query = query.filter(ConsumptionTransaction.cost_centre == cost_centre)
    if unit and unit != "All":
        query = query.filter(ConsumptionTransaction.unit_of_measurement == unit)
    if date_from:
        try:
            d_from = datetime.strptime(date_from, "%Y-%m-%d")
            query = query.filter(ConsumptionTransaction.transaction_date >= d_from)
        except ValueError:
            pass
    if date_to:
        try:
            d_to = datetime.strptime(date_to, "%Y-%m-%d")
            d_to = d_to.replace(hour=23, minute=59, second=59)
            query = query.filter(ConsumptionTransaction.transaction_date <= d_to)
        except ValueError:
            pass
    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            (ConsumptionTransaction.item_name.ilike(search_pattern)) |
            (ConsumptionTransaction.item_code.ilike(search_pattern))
        )

    total_count = query.count()
    records = query.order_by(ConsumptionTransaction.transaction_date.desc()).offset(skip).limit(limit).all()

    return {
        "total": total_count,
        "skip": skip,
        "limit": limit,
        "records": [r.to_dict() for r in records]
    }


def generate_excel_export(
    db: Session,
    unit_filter: Optional[str] = None,
    plant_filter: Optional[str] = None,
    cost_centre_filter: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
) -> io.BytesIO:
    """Generate professional multi-tab Excel report containing summary, monthly, plant, and raw data."""
    analytics = compute_consumption_analytics(
        db=db,
        unit_filter=unit_filter,
        plant_filter=plant_filter,
        cost_centre_filter=cost_centre_filter,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )

    output = io.BytesIO()
    with pd.ExcelWriter(output, engine="openpyxl") as writer:
        # Sheet 1: Top Items Consumption Summary
        items_data = []
        for i, item in enumerate(analytics.get("top_20_items", []), start=1):
            items_data.append({
                "Rank": i,
                "Item Code": item.get("item_code", ""),
                "Item Name": item.get("item_name", ""),
                "Unit": item.get("unit", ""),
                "Total Consumption": item.get("total_quantity", 0),
                "Average Monthly": item.get("average_monthly", 0),
                "Transaction Count": item.get("transaction_count", 0),
                "Total Value (NPR)": item.get("total_value", ""),
                "Average Rate": item.get("avg_rate", ""),
                "Consumption Trend": item.get("trend", ""),
            })
        df_items = pd.DataFrame(items_data) if items_data else pd.DataFrame(columns=["No Records"])
        df_items.to_excel(writer, sheet_name="Top Consumed Items", index=False)

        # Sheet 2: Monthly Breakdown
        monthly_data = analytics.get("monthly_chart", [])
        df_monthly = pd.DataFrame(monthly_data) if monthly_data else pd.DataFrame(columns=["No Records"])
        df_monthly.to_excel(writer, sheet_name="Monthly Trends", index=False)

        # Sheet 3: Plant & Cost Centre
        plant_data = analytics.get("plant_chart", [])
        df_plant = pd.DataFrame(plant_data) if plant_data else pd.DataFrame(columns=["No Records"])
        df_plant.to_excel(writer, sheet_name="Plant Breakdown", index=False)

        # Sheet 4: Raw Transactions (first 5,000 for size management)
        raw_query = db.query(ConsumptionTransaction)
        if unit_filter and unit_filter != "All":
            raw_query = raw_query.filter(ConsumptionTransaction.unit_of_measurement == unit_filter)
        if plant_filter and plant_filter != "All":
            raw_query = raw_query.filter(ConsumptionTransaction.plant_name == plant_filter)
        if cost_centre_filter and cost_centre_filter != "All":
            raw_query = raw_query.filter(ConsumptionTransaction.cost_centre == cost_centre_filter)

        raw_records = raw_query.order_by(ConsumptionTransaction.transaction_date.desc()).limit(5000).all()
        raw_list = [
            {
                "Transaction Date": r.transaction_date.strftime("%Y-%m-%d"),
                "Item Code": r.item_code or "",
                "Item Name": r.item_name,
                "Issued Quantity": r.quantity,
                "Unit": r.unit_of_measurement,
                "Plant Name": r.plant_name or "",
                "Cost Centre": r.cost_centre or "",
                "Stock Type": r.stock_type or "",
                "Rate": r.rate,
                "Value": r.value,
            }
            for r in raw_records
        ]
        df_raw = pd.DataFrame(raw_list) if raw_list else pd.DataFrame(columns=["No Records"])
        df_raw.to_excel(writer, sheet_name="Raw Transactions", index=False)

    output.seek(0)
    return output


def generate_csv_export(
    db: Session,
    report_type: str = "summary",
    unit_filter: Optional[str] = None,
    plant_filter: Optional[str] = None,
    cost_centre_filter: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
) -> str:
    """Generate clean CSV export text for consumption reports."""
    analytics = compute_consumption_analytics(
        db=db,
        unit_filter=unit_filter,
        plant_filter=plant_filter,
        cost_centre_filter=cost_centre_filter,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )

    output = io.StringIO()
    writer = csv.writer(output)

    if report_type == "monthly":
        writer.writerow(["Month", "Unit", "Consumed Quantity", "Total Value", "Transaction Count"])
        for row in analytics.get("monthly_chart", []):
            writer.writerow([row["month"], row["unit"], row["quantity"], row["value"], row["count"]])
    elif report_type == "plants":
        writer.writerow(["Plant", "Unit", "Total Consumed Quantity", "Transaction Count"])
        for row in analytics.get("plant_chart", []):
            writer.writerow([row["plant"], row["unit"], row["quantity"], row["count"]])
    elif report_type == "transactions":
        writer.writerow(["Transaction Date", "Item Code", "Item Name", "Quantity", "Unit", "Plant", "Cost Centre", "Rate", "Value"])
        raw_query = db.query(ConsumptionTransaction)
        if unit_filter and unit_filter != "All":
            raw_query = raw_query.filter(ConsumptionTransaction.unit_of_measurement == unit_filter)
        for r in raw_query.order_by(ConsumptionTransaction.transaction_date.desc()).limit(10000).all():
            writer.writerow([
                r.transaction_date.strftime("%Y-%m-%d"),
                r.item_code or "",
                r.item_name,
                r.quantity,
                r.unit_of_measurement,
                r.plant_name or "",
                r.cost_centre or "",
                r.rate or "",
                r.value or "",
            ])
    else:  # default: summary top items
        writer.writerow(["Rank", "Item Code", "Item Name", "Unit", "Total Consumption", "Monthly Average", "Transactions", "Total Value", "Trend"])
        for i, item in enumerate(analytics.get("top_20_items", []), 1):
            writer.writerow([
                i,
                item.get("item_code", ""),
                item.get("item_name", ""),
                item.get("unit", ""),
                item.get("total_quantity", 0),
                item.get("average_monthly", 0),
                item.get("transaction_count", 0),
                item.get("total_value", ""),
                item.get("trend", ""),
            ])

    return output.getvalue()


class SteelPDFReport(FPDF):
    def header(self):
        self.set_font("Helvetica", "B", 15)
        self.set_text_color(15, 31, 56)  # Deep Navy
        self.cell(0, 8, "Steel Inventory AI - Consumption Audit Report", ln=True)
        self.set_font("Helvetica", "", 9)
        self.set_text_color(100, 116, 139)
        self.cell(0, 5, f"Official Report Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')} | Plant Operations", ln=True)
        self.set_draw_color(226, 232, 240)
        self.line(10, 24, 200, 24)
        self.ln(6)

    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(148, 163, 184)
        self.cell(0, 10, f"Page {self.page_no()}/{{nb}} - Steel Inventory AI Enterprise Systems", align="C")


def generate_pdf_export(
    db: Session,
    unit_filter: Optional[str] = None,
    plant_filter: Optional[str] = None,
    cost_centre_filter: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
) -> io.BytesIO:
    """Generate clean, publication-ready PDF report of consumption analysis using fpdf2."""
    analytics = compute_consumption_analytics(
        db=db,
        unit_filter=unit_filter,
        plant_filter=plant_filter,
        cost_centre_filter=cost_centre_filter,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )

    pdf = SteelPDFReport(orientation="P", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    active_unit = analytics.get("active_unit", "MT")
    date_min = analytics.get("date_range", {}).get("min") or "N/A"
    date_max = analytics.get("date_range", {}).get("max") or "N/A"

    # Metadata Executive Summary Box
    pdf.set_fill_color(248, 250, 252)
    pdf.set_draw_color(203, 213, 225)
    pdf.rect(10, 28, 190, 24, style="FD")
    
    pdf.set_xy(14, 31)
    pdf.set_font("Helvetica", "B", 10)
    pdf.set_text_color(15, 31, 56)
    pdf.cell(60, 5, "Executive Summary Metrics:")
    pdf.set_xy(14, 37)
    pdf.set_font("Helvetica", "", 9)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(60, 5, f"Total Transactions: {analytics.get('total_transactions', 0)}")
    pdf.cell(60, 5, f"Unique Items: {analytics.get('unique_items', 0)}")
    pdf.cell(60, 5, f"Active Unit: {active_unit}")
    pdf.set_xy(14, 43)
    pdf.cell(100, 5, f"Historical Date Range: {date_min} to {date_max}")
    pdf.ln(16)

    # Section 1: Top 20 Consumed Items Table
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(15, 31, 56)
    pdf.cell(0, 8, f"Top Consumed Materials (Unit: {active_unit})", ln=True)
    pdf.ln(1)

    # Table Header
    pdf.set_fill_color(24, 46, 75)  # Navy
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 8)
    pdf.cell(12, 7, "#", border=1, fill=True, align="C")
    pdf.cell(24, 7, "Code", border=1, fill=True)
    pdf.cell(72, 7, "Item Description", border=1, fill=True)
    pdf.cell(26, 7, f"Total ({active_unit})", border=1, fill=True, align="R")
    pdf.cell(26, 7, f"Avg/Mo ({active_unit})", border=1, fill=True, align="R")
    pdf.cell(16, 7, "Txns", border=1, fill=True, align="C")
    pdf.cell(14, 7, "Trend", border=1, fill=True, align="C")
    pdf.ln(7)

    # Table Rows
    pdf.set_text_color(30, 41, 59)
    pdf.set_font("Helvetica", "", 8)
    top_items = analytics.get("top_20_items", [])
    if not top_items:
        pdf.cell(190, 8, "No records found matching current criteria.", border=1, align="C")
        pdf.ln(8)
    else:
        for idx, itm in enumerate(top_items, 1):
            fill = (idx % 2 == 0)
            pdf.set_fill_color(241, 245, 249) if fill else pdf.set_fill_color(255, 255, 255)
            
            # Truncate long descriptions
            name = itm.get("item_name", "")
            if len(name) > 38:
                name = name[:36] + "..."

            pdf.cell(12, 6, str(idx), border=1, fill=fill, align="C")
            pdf.cell(24, 6, str(itm.get("item_code", ""))[:12], border=1, fill=fill)
            pdf.cell(72, 6, name, border=1, fill=fill)
            pdf.cell(26, 6, f"{itm.get('total_quantity', 0):,.1f}", border=1, fill=fill, align="R")
            pdf.cell(26, 6, f"{itm.get('average_monthly', 0):,.1f}", border=1, fill=fill, align="R")
            pdf.cell(16, 6, str(itm.get("transaction_count", 0)), border=1, fill=fill, align="C")
            pdf.cell(14, 6, str(itm.get("trend", "Stable"))[:6], border=1, fill=fill, align="C")
            pdf.ln(6)

    pdf.ln(6)

    # Section 2: Monthly Trends Summary
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(15, 31, 56)
    pdf.cell(0, 8, f"Monthly Consumption Distribution ({active_unit})", ln=True)
    pdf.ln(1)

    pdf.set_fill_color(24, 46, 75)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 8)
    pdf.cell(40, 7, "Month", border=1, fill=True, align="C")
    pdf.cell(50, 7, f"Quantity Consumed ({active_unit})", border=1, fill=True, align="R")
    pdf.cell(50, 7, "Total Value (NPR)", border=1, fill=True, align="R")
    pdf.cell(50, 7, "Transaction Count", border=1, fill=True, align="C")
    pdf.ln(7)

    pdf.set_text_color(30, 41, 59)
    pdf.set_font("Helvetica", "", 8)
    monthly_data = analytics.get("monthly_chart", [])
    if not monthly_data:
        pdf.cell(190, 8, "No monthly data available.", border=1, align="C")
        pdf.ln(8)
    else:
        for idx, m in enumerate(monthly_data, 1):
            fill = (idx % 2 == 0)
            pdf.set_fill_color(241, 245, 249) if fill else pdf.set_fill_color(255, 255, 255)
            pdf.cell(40, 6, m.get("month", ""), border=1, fill=fill, align="C")
            pdf.cell(50, 6, f"{m.get('quantity', 0):,.1f}", border=1, fill=fill, align="R")
            val_str = f"NPR {m.get('value', 0):,.2f}" if m.get("value") else "-"
            pdf.cell(50, 6, val_str, border=1, fill=fill, align="R")
            pdf.cell(50, 6, str(m.get("count", 0)), border=1, fill=fill, align="C")
            pdf.ln(6)

    output = io.BytesIO()
    pdf.output(output)
    output.seek(0)
    return output
