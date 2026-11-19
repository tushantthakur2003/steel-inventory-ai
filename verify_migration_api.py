import os
import sqlite3
import urllib.request
import json

BACKEND_DIR = r"F:\steel-inventory-ai\backend"
DB_PATH = os.path.join(BACKEND_DIR, "steel_inventory.db")
BACKUP_DB = os.path.join(BACKEND_DIR, "backups", "steel_inventory_pre_migration_20261109_103450.db")
BACKUP_UPLOADS = os.path.join(BACKEND_DIR, "backups", "uploads_pre_migration_20261109_103450")

def test_api():
    print("=" * 65)
    print("STEEL INVENTORY AI - POST-MIGRATION SYSTEM VERIFICATION")
    print("=" * 65)

    # 1. Database Direct Integrity Check
    print("\n[CHECK 1] Database & Backup Integrity:")
    assert os.path.exists(BACKUP_DB), "Backup DB missing!"
    assert os.path.exists(BACKUP_UPLOADS), "Backup uploads folder missing!"
    print(f"  [PASS] Pre-migration backup verified at: {BACKUP_DB}")

    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("PRAGMA integrity_check;")
    assert c.fetchone()[0] == "ok", "DB integrity check failed!"
    print("  [PASS] Live DB PRAGMA integrity_check: ok")

    c.execute("PRAGMA foreign_key_check;")
    fk_violations = c.fetchall()
    assert len(fk_violations) == 0, f"FK violations: {fk_violations}"
    print("  [PASS] Live DB PRAGMA foreign_key_check: 0 violations")

    # Check row counts
    counts = {
        "inventory_items": c.execute("SELECT COUNT(*) FROM inventory_items").fetchone()[0],
        "consumption_transactions": c.execute("SELECT COUNT(*) FROM consumption_transactions").fetchone()[0],
        "uploaded_files": c.execute("SELECT COUNT(*) FROM uploaded_files").fetchone()[0],
        "forecast_runs": c.execute("SELECT COUNT(*) FROM forecast_runs").fetchone()[0],
        "item_forecasts": c.execute("SELECT COUNT(*) FROM item_forecasts").fetchone()[0],
    }
    print(f"  [INFO] Row counts: {counts}")
    assert counts["inventory_items"] == 17, f"Expected 17 items, got {counts['inventory_items']}"
    assert counts["consumption_transactions"] == 0, "Expected 0 consumption transactions!"
    assert counts["uploaded_files"] == 0, "Expected 0 uploaded files!"
    # Either 0 runs (before visiting dashboard) or 1 baseline run with all 17 items flagged as insufficient_data
    assert counts["forecast_runs"] in [0, 1], f"Unexpected forecast_runs count: {counts['forecast_runs']}"
    if counts["forecast_runs"] == 1:
        insufficient_count = c.execute("SELECT COUNT(*) FROM item_forecasts WHERE status = 'insufficient_data'").fetchone()[0]
        assert insufficient_count == 17, f"Expected 17 insufficient_data item forecasts, got {insufficient_count}"
        print(f"  [PASS] Initial baseline forecast run properly initialized with 17/17 items in 'insufficient_data' state.")
    print("  [PASS] Synthetic demo data completely purged; 17 master items registered.")

    # Check TMT Rebar 16mm
    r16 = c.execute("SELECT item_code, item_name, unit_of_measurement FROM inventory_items WHERE item_code = 'JAG-RB-016'").fetchone()
    assert r16 is not None, "Missing TMT Rebar 16mm!"
    assert r16[2] == "MT", f"Expected MT for rebar 16mm, got {r16[2]}"
    print(f"  [PASS] TMT Rebar 16mm present: {r16}")

    # Check Square Hollow Section unit
    shs = c.execute("SELECT item_code, item_name, unit_of_measurement FROM inventory_items WHERE item_code = 'JAG-SHS-050'").fetchone()
    assert shs is not None, "Missing Square Hollow Section!"
    assert shs[2] == "MT", f"Expected MT for Square Hollow Section, got {shs[2]}"
    print(f"  [PASS] Square Hollow Section standardized to MT: {shs}")
    conn.close()

    # 2. Test Backend API Endpoints
    print("\n[CHECK 2] Testing Live FastAPI Backend Endpoints (http://127.0.0.1:8000):")
    
    # /api/health
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/health")
    health = json.loads(req.read().decode())
    assert health["status"] == "healthy", f"Unhealthy status: {health}"
    print(f"  [PASS] /api/health: {health['status']} ({health['service']})")

    # /api/dashboard
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/dashboard")
    dash = json.loads(req.read().decode())
    assert dash["total_items"] == 17, f"Expected 17 items in dashboard, got {dash['total_items']}"
    assert dash["monthly_consumption"] == 0.0, f"Expected 0.0 monthly consumption, got {dash['monthly_consumption']}"
    assert dash["has_historical_data"] is False, "Expected has_historical_data=False"
    print(f"  [PASS] /api/dashboard: total_items={dash['total_items']}, monthly_consumption={dash['monthly_consumption']}, has_historical_data={dash['has_historical_data']}")
    print(f"         Demo notice: '{dash['demo_notice']}'")

    # /api/inventory
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/inventory")
    inv = json.loads(req.read().decode())
    assert len(inv) == 17, f"Expected 17 items from /api/inventory, got {len(inv)}"
    print(f"  [PASS] /api/inventory: {len(inv)} items returned cleanly.")

    # /api/analytics/filters
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/analytics/filters")
    filters = json.loads(req.read().decode())
    assert filters["has_data"] is False, "Expected has_data=False in filters"
    print(f"  [PASS] /api/analytics/filters: has_data={filters['has_data']}")

    # /api/consumption/transactions
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/consumption/transactions")
    tx_data = json.loads(req.read().decode())
    assert tx_data["total"] == 0, f"Expected 0 transactions, got {tx_data['total']}"
    print(f"  [PASS] /api/consumption/transactions: total={tx_data['total']} (empty transaction ledger)")

    # /api/historical/files
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/historical/files")
    files = json.loads(req.read().decode())
    assert len(files) == 0, f"Expected 0 historical files, got {len(files)}"
    print(f"  [PASS] /api/historical/files: {len(files)} files (clean ledger ready for user uploads)")

    # /api/forecasting/dashboard
    req = urllib.request.urlopen("http://127.0.0.1:8000/api/forecasting/dashboard")
    f_dash = json.loads(req.read().decode())
    kpis = f_dash["kpis"]
    assert kpis["total_items_analysed"] == 17, f"Expected 17 items analysed, got {kpis['total_items_analysed']}"
    assert kpis["insufficient_data_items"] == 17, f"Expected 17 insufficient_data, got {kpis['insufficient_data_items']}"
    print(f"  [PASS] /api/forecasting/dashboard: total_analysed={kpis['total_items_analysed']}, insufficient_data={kpis['insufficient_data_items']}")

    # 3. Test Frontend Dev Server
    print("\n[CHECK 3] Testing Live Frontend Server (http://127.0.0.1:5173):")
    req = urllib.request.urlopen("http://127.0.0.1:5173/")
    html = req.read().decode()
    assert "<title>Steel Inventory AI" in html, "Frontend index.html did not match title!"
    print("  [PASS] Frontend root index.html responding (200 OK)")

    req = urllib.request.urlopen("http://127.0.0.1:5173/src/App.jsx")
    app_js = req.read().decode()
    assert "export default App" in app_js or "App" in app_js, "App.jsx failed to bundle"
    print("  [PASS] Vite compiling & serving App.jsx (200 OK)")

    print("\n" + "=" * 65)
    print("ALL VERIFICATION CHECKS PASSED PERFECTLY!")
    print("=" * 65)

if __name__ == "__main__":
    test_api()
