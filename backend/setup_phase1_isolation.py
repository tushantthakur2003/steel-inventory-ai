import os
import shutil
import sqlite3
import hashlib
import stat

BACKEND_DIR = r"F:\steel-inventory-ai\backend"
BACKUP_DB = os.path.join(BACKEND_DIR, "backups", "steel_inventory_pre_migration_20261109_103450.db")
EXPECTED_BACKUP_HASH = "bfd6c26f90b895671508a37e0e1d9d14e9756d495e6c156074697a41d98c328b"

DEMO_ARCHIVE_DIR = os.path.join(BACKEND_DIR, "demo_archive")
DEMO_ARCHIVE_DB = os.path.join(DEMO_ARCHIVE_DIR, "steel_inventory_demo.db")

LIVE_DB = os.path.join(BACKEND_DIR, "steel_inventory_live.db")
CURRENT_CLEAN_DB = os.path.join(BACKEND_DIR, "steel_inventory.db")


def file_sha256(filepath):
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()


def run_setup():
    print("=" * 70)
    print("PHASE 1: DATABASE ISOLATION AND ARCHIVE SETUP")
    print("=" * 70)

    # 1. Verify Original Backup
    print("\n[STEP 1] Verifying Original Pre-Migration Backup...")
    if not os.path.exists(BACKUP_DB):
        raise FileNotFoundError(f"Backup database missing at: {BACKUP_DB}")

    backup_hash = file_sha256(BACKUP_DB)
    print(f"  Backup Path: {BACKUP_DB}")
    print(f"  SHA-256:     {backup_hash}")
    assert backup_hash.lower() == EXPECTED_BACKUP_HASH.lower(), f"Backup hash mismatch! Got {backup_hash}"
    print("  [OK] Original backup checksum verified perfectly.")

    # 2. Establish Demo Archive Location
    print("\n[STEP 2] Establishing Designated Demo Archive Location...")
    if not os.path.exists(DEMO_ARCHIVE_DIR):
        os.makedirs(DEMO_ARCHIVE_DIR, exist_ok=True)
        print(f"  Created directory: {DEMO_ARCHIVE_DIR}")

    if os.path.exists(DEMO_ARCHIVE_DB):
        print(f"  [INFO] Destination {DEMO_ARCHIVE_DB} already exists. Inspecting...")
        archive_hash = file_sha256(DEMO_ARCHIVE_DB)
        print(f"  Existing archive hash: {archive_hash}")
    else:
        print(f"  Restoring separate copy of demo DB into: {DEMO_ARCHIVE_DB}")
        shutil.copy2(BACKUP_DB, DEMO_ARCHIVE_DB)
        # Set file attribute to read-only for protection
        os.chmod(DEMO_ARCHIVE_DB, stat.S_IREAD | stat.S_IRGRP | stat.S_IROTH)
        print("  [OK] Copied and marked read-only.")

    # Verify Demo Archive DB
    conn = sqlite3.connect(f"file:{DEMO_ARCHIVE_DB}?mode=ro", uri=True)
    c = conn.cursor()
    c.execute("PRAGMA integrity_check;")
    integrity = c.fetchone()[0]
    tx_count = c.execute("SELECT COUNT(*) FROM consumption_transactions;").fetchone()[0]
    item_count = c.execute("SELECT COUNT(*) FROM inventory_items;").fetchone()[0]
    file_count = c.execute("SELECT COUNT(*) FROM uploaded_files;").fetchone()[0]
    run_count = c.execute("SELECT COUNT(*) FROM forecast_runs;").fetchone()[0]
    conn.close()

    print(f"  Demo Archive PRAGMA integrity_check: {integrity}")
    print(f"  Demo Archive Row Counts:")
    print(f"    - consumption_transactions: {tx_count} (expected 509)")
    print(f"    - inventory_items:          {item_count} (expected 11)")
    print(f"    - uploaded_files:           {file_count} (expected 11)")
    print(f"    - forecast_runs:            {run_count} (expected 4)")
    assert integrity == "ok", "Demo archive integrity check failed!"
    assert tx_count == 509, f"Expected 509 demo transactions, got {tx_count}"
    print("  [OK] Demo Archive verified with all 509 original transactions.")

    # 3. Establish Dedicated Live Database (steel_inventory_live.db)
    print("\n[STEP 3] Establishing Dedicated Live Database (steel_inventory_live.db)...")
    if os.path.exists(LIVE_DB):
        print(f"  [INFO] {LIVE_DB} already exists. Inspecting...")
    else:
        print(f"  Initializing {LIVE_DB} from clean 17-item Jagdamba template...")
        shutil.copy2(CURRENT_CLEAN_DB, LIVE_DB)
        print(f"  [OK] Created {LIVE_DB}")

    # Verify Live Database
    live_conn = sqlite3.connect(LIVE_DB)
    lc = live_conn.cursor()
    lc.execute("PRAGMA integrity_check;")
    live_integrity = lc.fetchone()[0]
    live_tx = lc.execute("SELECT COUNT(*) FROM consumption_transactions;").fetchone()[0]
    live_items = lc.execute("SELECT COUNT(*) FROM inventory_items;").fetchone()[0]
    live_files = lc.execute("SELECT COUNT(*) FROM uploaded_files;").fetchone()[0]
    live_conn.close()

    print(f"  Live DB PRAGMA integrity_check: {live_integrity}")
    print(f"  Live DB Row Counts:")
    print(f"    - inventory_items:          {live_items} (expected 17 Jagdamba items)")
    print(f"    - consumption_transactions: {live_tx} (clean ledger, 0)")
    print(f"    - uploaded_files:           {live_files} (clean ledger, 0)")
    assert live_integrity == "ok", "Live DB integrity check failed!"
    assert live_tx == 0, "Live DB consumption_transactions should be 0!"
    assert live_items == 17, f"Expected 17 Jagdamba items in live DB, got {live_items}"
    print("  [OK] Dedicated Live Database established and verified.")

    print("\n" + "=" * 70)
    print("PHASE 1 DATABASE ISOLATION SETUP COMPLETED SUCCESSFULLY")
    print("=" * 70)


if __name__ == "__main__":
    run_setup()
