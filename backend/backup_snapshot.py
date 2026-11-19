import sqlite3
import os
import shutil
from datetime import datetime

timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
backend_dir = r"F:\steel-inventory-ai\backend"
backup_dir = os.path.join(backend_dir, "backups")
os.makedirs(backup_dir, exist_ok=True)

# 1. Atomic Hot SQLite Snapshot
db_source = os.path.join(backend_dir, "steel_inventory.db")
db_backup = os.path.join(backup_dir, f"steel_inventory_pre_migration_{timestamp}.db")

print(f"Connecting to source database: {db_source}")
conn = sqlite3.connect(db_source)

# Ensure WAL checkpoint before vacuum if applicable
try:
    conn.execute("PRAGMA wal_checkpoint(FULL);")
except Exception:
    pass

print(f"Executing atomic VACUUM INTO -> {db_backup}")
conn.execute(f"VACUUM INTO '{db_backup.replace(os.sep, '/')}'")
conn.close()

# 2. Verify Backup Integrity
print("Verifying backup integrity...")
backup_conn = sqlite3.connect(db_backup)
cur = backup_conn.cursor()
cur.execute("PRAGMA integrity_check;")
check_res = cur.fetchone()[0]
print(f"PRAGMA integrity_check result: {check_res}")
assert check_res == "ok", f"Integrity check failed: {check_res}"

# Verify row counts
cur.execute("SELECT name FROM sqlite_master WHERE type='table';")
tables = [r[0] for r in cur.fetchall()]
print(f"Backup Tables verified: {tables}")
counts = {}
for t in tables:
    cur.execute(f"SELECT COUNT(*) FROM '{t}';")
    cnt = cur.fetchone()[0]
    counts[t] = cnt
    print(f"  - Table {t}: {cnt} rows")

backup_conn.close()

# 3. Mirror Uploads Directory
uploads_source = os.path.join(backend_dir, "uploads")
uploads_backup = os.path.join(backup_dir, f"uploads_pre_migration_{timestamp}")
print(f"Mirroring uploads directory: {uploads_source} -> {uploads_backup}")
shutil.copytree(uploads_source, uploads_backup)
upload_files_count = len(os.listdir(uploads_backup))
print(f"Uploads mirror complete: {upload_files_count} files archived.")

print("\n=======================================================")
print(" STEP 1 BACKUP COMPLETED & VERIFIED SUCCESSFULLY!")
print(f" Database Snapshot: {db_backup} ({os.path.getsize(db_backup):,} bytes)")
print(f" Uploads Mirror:    {uploads_backup} ({upload_files_count} files)")
print("=======================================================")
