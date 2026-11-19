import os
import sys

# Ensure UTF-8 output
sys.stdout.reconfigure(encoding="utf-8")

from app.database import engine, Base, SessionLocal
from app.models import ForecastRun, ItemForecast
from app import forecasting_service

print("==================================================")
print(" TESTING PHASE 3: AI FORECASTING SERVICE & DB")
print("==================================================")

# 1. Create tables
Base.metadata.create_all(bind=engine)
db = SessionLocal()

# 2. Run forecasting batch
print("\n[STEP 1] Generating and storing forecast batch in SQLite...")
run = forecasting_service.generate_and_store_all_forecasts(db, trigger_source="test_verification")
print(f"[OK] Run ID: {run.id}")
print(f"[OK] Total Items Analysed: {run.total_items_analysed}")
print(f"[OK] Reliable Forecasts: {run.reliable_items_count}")
print(f"[OK] Increasing Trends: {run.increasing_items_count}")
print(f"[OK] Decreasing Trends: {run.decreasing_items_count}")
print(f"[OK] Intermittent Items: {run.intermittent_items_count}")

# 3. Test Dashboard Aggregation
print("\n[STEP 2] Testing Dashboard Aggregation for MT...")
dash_mt = forecasting_service.get_forecasting_dashboard_data(db, unit_filter="MT", horizon=3)
print(f"[OK] Total items returned: {len(dash_mt['top_items'])}")
print(f"[OK] Active unit: {dash_mt['filters']['active_unit']}")
print(f"[OK] Historical timeline points: {len(dash_mt['timeline_chart']['historical'])}")
print(f"[OK] Future forecast points: {len(dash_mt['timeline_chart']['forecast'])}")

print("\n--- Top Predicted Items (MT, 3 Months) ---")
for idx, item in enumerate(dash_mt['top_items'][:5], start=1):
    print(f"{idx}. {item['item_name']}")
    print(f"   Code: {item['item_code']} | Status: {item['status']}")
    print(f"   Champion Model: {item['selected_model']}")
    print(f"   Backtest WAPE: {item['validation_wape']}% | MAE: {item['validation_mae']} | RMSE: {item['validation_rmse']}")
    print(f"   Historical Avg: {item['historical_avg_monthly']} MT/mo")
    print(f"   Forecast M+1: {item['forecast_m1']} MT (80% Range: {item['uncertainty_m1']['lower']} - {item['uncertainty_m1']['upper']})")
    print(f"   Forecast M+3: {item['forecast_m3']} MT (80% Range: {item['uncertainty_m3']['lower']} - {item['uncertainty_m3']['upper']})")
    print(f"   Forecast M+6: {item['forecast_m6']} MT (80% Range: {item['uncertainty_m6']['lower']} - {item['uncertainty_m6']['upper']})")
    print(f"   Trend: {item['trend_direction']} | Pattern: {item['demand_pattern']}")
    print(f"   Notes: {item['warning_notes']}")

# 4. Test Insufficient Data Handling
print("\n[STEP 3] Testing Insufficient Data Handling for items without history...")
insufficient_item = forecasting_service.compute_item_forecast(db, "Equal Angle Bar 75 x 75 x 6mm")
print(f"[OK] Item: {insufficient_item['item_name']}")
print(f"[OK] Status: {insufficient_item['status']}")
print(f"[OK] Selected Model: {insufficient_item['selected_model']}")
print(f"[OK] Warning: {insufficient_item['warning_notes']}")
assert insufficient_item['status'] == "insufficient_data"
assert "Reliable machine learning forecast cannot yet be generated" in insufficient_item['warning_notes']

# 5. Test Units Segregation (KG and PCS)
print("\n[STEP 4] Testing Unit Segregation (KG)...")
dash_kg = forecasting_service.get_forecasting_dashboard_data(db, unit_filter="KG", horizon=1)
print(f"[OK] KG items: {len(dash_kg['top_items'])}")
for it in dash_kg['top_items']:
    print(f"   - {it['item_name']}: {it['forecast_m1']} {it['unit_of_measurement']} (Model: {it['selected_model']}, WAPE: {it['validation_wape']}%)")
    assert it['unit_of_measurement'] == "KG"

# 6. Test Excel Export
print("\n[STEP 5] Testing Excel Export Generation...")
excel_buf = forecasting_service.generate_forecasting_excel_export(db, unit_filter="All", horizon=3)
excel_bytes = excel_buf.getvalue()
print(f"[OK] Excel export generated successfully: {len(excel_bytes)} bytes")
assert len(excel_bytes) > 5000

# 7. Test SQLite Persistence across re-queries
print("\n[STEP 6] Testing SQLite Persistence...")
latest_run = forecasting_service.get_latest_forecast_run(db)
assert latest_run is not None
print(f"[OK] Successfully verified persistent run in SQLite (ID: {latest_run.id}, Timestamp: {latest_run.run_timestamp})")

db.close()
print("\n==================================================")
print(" ALL PHASE 3 BACKEND FORECASTING TESTS PASSED!")
print("==================================================")
