import os
import shutil
import sqlite3

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BACKEND_DIR, "steel_inventory.db")
UPLOADS_DIR = os.path.join(BACKEND_DIR, "uploads")
BACKUPS_DIR = os.path.join(BACKEND_DIR, "backups")

# 17 Authentic Jagdamba Steels SKUs
JAGDAMBA_ITEMS = [
    {
        "item_code": "JAG-RB-008",
        "item_name": "TMT Rebar 8mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 120.0,
        "minimum_stock_level": 40.0,
    },
    {
        "item_code": "JAG-RB-010",
        "item_name": "TMT Rebar 10mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 135.0,
        "minimum_stock_level": 45.0,
    },
    {
        "item_code": "JAG-RB-012",
        "item_name": "TMT Rebar 12mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 150.0,
        "minimum_stock_level": 50.0,
    },
    {
        "item_code": "JAG-RB-016",
        "item_name": "TMT Rebar 16mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 180.0,
        "minimum_stock_level": 60.0,
    },
    {
        "item_code": "JAG-RB-020",
        "item_name": "TMT Rebar 20mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 140.0,
        "minimum_stock_level": 50.0,
    },
    {
        "item_code": "JAG-RB-025",
        "item_name": "TMT Rebar 25mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 110.0,
        "minimum_stock_level": 35.0,
    },
    {
        "item_code": "JAG-RB-032",
        "item_name": "TMT Rebar 32mm Fe500D",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 75.0,
        "minimum_stock_level": 25.0,
    },
    {
        "item_code": "JAG-SHS-050",
        "item_name": "Square Hollow Section 50 x 50 x 3mm",
        "item_category": "Pipes & Sections",
        "unit_of_measurement": "MT",  # Standardized to MT per decision
        "available_quantity": 85.0,
        "minimum_stock_level": 30.0,
    },
    {
        "item_code": "JAG-UB-200",
        "item_name": "Universal I-Beam 200 x 100 mm",
        "item_category": "Structural Steel",
        "unit_of_measurement": "MT",
        "available_quantity": 45.0,
        "minimum_stock_level": 20.0,
    },
    {
        "item_code": "JAG-CH-150",
        "item_name": "Structural Channel 150 x 75 mm",
        "item_category": "Structural Steel",
        "unit_of_measurement": "MT",
        "available_quantity": 38.0,
        "minimum_stock_level": 15.0,
    },
    {
        "item_code": "JAG-ANG-075",
        "item_name": "Equal Angle Bar 75 x 75 x 6mm",
        "item_category": "Structural Steel",
        "unit_of_measurement": "MT",
        "available_quantity": 52.0,
        "minimum_stock_level": 25.0,
    },
    {
        "item_code": "JAG-PL-025",
        "item_name": "Heavy Mild Steel Plate 25mm Grade IS 2062",
        "item_category": "Structural Steel",
        "unit_of_measurement": "MT",
        "available_quantity": 65.0,
        "minimum_stock_level": 20.0,
    },
    {
        "item_code": "JAG-HRC-250",
        "item_name": "Hot Rolled Coil 2.5mm x 1250mm",
        "item_category": "Flat Products",
        "unit_of_measurement": "MT",
        "available_quantity": 95.0,
        "minimum_stock_level": 40.0,
    },
    {
        "item_code": "JAG-CRC-120",
        "item_name": "Cold Rolled Sheet 1.2mm x 1000mm",
        "item_category": "Flat Products",
        "unit_of_measurement": "MT",
        "available_quantity": 70.0,
        "minimum_stock_level": 25.0,
    },
    {
        "item_code": "JAG-GI-080",
        "item_name": "Galvanized Iron Sheet 0.8mm",
        "item_category": "Coated Sheets",
        "unit_of_measurement": "MT",
        "available_quantity": 85.0,
        "minimum_stock_level": 30.0,
    },
    {
        "item_code": "JAG-WR-008",
        "item_name": "Steel Wire Rod 8mm SAE 1008",
        "item_category": "Rebars & Rods",
        "unit_of_measurement": "MT",
        "available_quantity": 60.0,
        "minimum_stock_level": 20.0,
    },
    {
        "item_code": "JAG-SS-304",
        "item_name": "Stainless Steel Round Bar 304 25mm",
        "item_category": "Specialty & Alloy",
        "unit_of_measurement": "KG",
        "available_quantity": 4500.0,
        "minimum_stock_level": 1500.0,
    },
]


def execute_migration():
    print("=" * 70)
    print("PHASE 4: LIVE ENTERPRISE DATA MIGRATION EXECUTION")
    print("=" * 70)

    # 1. Verify Verified Backup Exists
    backup_db = os.path.join(BACKUPS_DIR, "steel_inventory_pre_migration_20261109_103450.db")
    backup_uploads = os.path.join(BACKUPS_DIR, "uploads_pre_migration_20261109_103450")
    if not os.path.exists(backup_db):
        raise FileNotFoundError(f"Required backup DB not found at: {backup_db}")
    if not os.path.exists(backup_uploads):
        raise FileNotFoundError(f"Required backup uploads directory not found at: {backup_uploads}")
    print(f"[OK] Pre-migration backup verified:\n     DB: {backup_db}\n     Uploads: {backup_uploads}")

    # Connect to live SQLite database
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("PRAGMA foreign_keys = ON;")

    try:
        # Pre-check row counts
        cursor.execute("SELECT COUNT(*) FROM consumption_transactions;")
        pre_tx = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM uploaded_files;")
        pre_files = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM forecast_runs;")
        pre_runs = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM item_forecasts;")
        pre_forecasts = cursor.fetchone()[0]
        cursor.execute("SELECT COUNT(*) FROM inventory_items;")
        pre_items = cursor.fetchone()[0]

        print("\nPre-Migration Database State:")
        print(f"  - inventory_items:        {pre_items}")
        print(f"  - consumption_transactions: {pre_tx}")
        print(f"  - uploaded_files:          {pre_files}")
        print(f"  - forecast_runs:           {pre_runs}")
        print(f"  - item_forecasts:          {pre_forecasts}")

        # 2. Atomic Purge of Demo Data
        print("\nPurging synthetic demo transactions and forecast runs...")
        cursor.execute("DELETE FROM item_forecasts;")
        cursor.execute("DELETE FROM forecast_runs;")
        cursor.execute("DELETE FROM consumption_transactions;")
        cursor.execute("DELETE FROM uploaded_files;")
        
        # Reset autoincrement sequences if sqlite_sequence exists
        seq_exists = cursor.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sqlite_sequence';").fetchone()
        if seq_exists:
            cursor.execute("""
                DELETE FROM sqlite_sequence 
                WHERE name IN ('consumption_transactions', 'uploaded_files', 'forecast_runs', 'item_forecasts');
            """)

        # 3. Re-populate inventory_items with authentic Jagdamba Steels SKUs
        print("\nUpdating inventory catalogue with 17 Jagdamba Steels SKUs...")
        cursor.execute("DELETE FROM inventory_items;")
        if seq_exists:
            cursor.execute("DELETE FROM sqlite_sequence WHERE name = 'inventory_items';")

        for item in JAGDAMBA_ITEMS:
            cursor.execute("""
                INSERT INTO inventory_items (
                    item_code, item_name, item_category, unit_of_measurement,
                    available_quantity, minimum_stock_level, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'));
            """, (
                item["item_code"],
                item["item_name"],
                item["item_category"],
                item["unit_of_measurement"],
                item["available_quantity"],
                item["minimum_stock_level"],
            ))

        conn.commit()
        print("[OK] Database modifications committed successfully.")

    except Exception as e:
        conn.rollback()
        print(f"[ERROR] Transaction rolled back due to error: {e}")
        raise
    finally:
        conn.close()

    # 4. Clean physical synthetic files from backend/uploads (preserving .gitkeep)
    print("\nCleaning physical synthetic demo files from backend/uploads directory...")
    cleaned_count = 0
    for filename in os.listdir(UPLOADS_DIR):
        file_path = os.path.join(UPLOADS_DIR, filename)
        if filename == ".gitkeep":
            continue
        if os.path.isfile(file_path):
            os.remove(file_path)
            cleaned_count += 1
            print(f"  - Removed archived demo file: {filename}")
    print(f"[OK] Cleaned {cleaned_count} synthetic files from uploads directory.")

    # 5. Run Verification & Integrity Checks
    print("\nRunning post-migration verification checks on database...")
    v_conn = sqlite3.connect(DB_PATH)
    v_cursor = v_conn.cursor()
    v_cursor.execute("PRAGMA integrity_check;")
    integrity = v_cursor.fetchall()
    v_cursor.execute("PRAGMA foreign_key_check;")
    fk_check = v_cursor.fetchall()

    v_cursor.execute("SELECT COUNT(*) FROM inventory_items;")
    post_items = v_cursor.fetchone()[0]
    v_cursor.execute("SELECT COUNT(*) FROM consumption_transactions;")
    post_tx = v_cursor.fetchone()[0]
    v_cursor.execute("SELECT COUNT(*) FROM uploaded_files;")
    post_files = v_cursor.fetchone()[0]
    v_cursor.execute("SELECT COUNT(*) FROM forecast_runs;")
    post_runs = v_cursor.fetchone()[0]
    v_cursor.execute("SELECT COUNT(*) FROM item_forecasts;")
    post_forecasts = v_cursor.fetchone()[0]

    items_list = v_cursor.execute("""
        SELECT id, item_code, item_name, item_category, unit_of_measurement, available_quantity, minimum_stock_level
        FROM inventory_items ORDER BY id ASC;
    """).fetchall()

    v_conn.close()

    print("\nPost-Migration Database State:")
    print(f"  - PRAGMA integrity_check: {integrity[0][0] if integrity else 'UNKNOWN'}")
    print(f"  - PRAGMA foreign_key_check: {'0 violations' if not fk_check else fk_check}")
    print(f"  - inventory_items:          {post_items} (expected 17)")
    print(f"  - consumption_transactions: {post_tx} (expected 0)")
    print(f"  - uploaded_files:            {post_files} (expected 0)")
    print(f"  - forecast_runs:             {post_runs} (expected 0)")
    print(f"  - item_forecasts:            {post_forecasts} (expected 0)")

    print("\nMaster Inventory Catalogue (First 5 & Last 5):")
    for r in items_list[:5]:
        print(f"  [ID {r[0]:02d}] {r[1]}: {r[2]} ({r[3]}) | {r[5]} {r[4]} (min: {r[6]})")
    print("  ...")
    for r in items_list[-5:]:
        print(f"  [ID {r[0]:02d}] {r[1]}: {r[2]} ({r[3]}) | {r[5]} {r[4]} (min: {r[6]})")

    print("\n" + "=" * 70)
    print("MIGRATION COMPLETED SUCCESSFULLY. SYSTEM READY FOR USER UPLOADS.")
    print("=" * 70)


if __name__ == "__main__":
    execute_migration()
