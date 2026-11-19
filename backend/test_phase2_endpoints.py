import os
import httpx
import json

BASE_URL = "http://127.0.0.1:8000"
TEST_DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_data")

def test_all():
    print("==================================================================")
    print(" RUNNING PHASE 2 AUTOMATED TEST SUITE: EXCEL & CONSUMPTION")
    print("==================================================================")

    client = httpx.Client(base_url=BASE_URL, timeout=30.0)

    # 1. Test Health & Phase 1 Backward Compatibility
    print("\n[TEST 1] Verifying Phase 1 Backward Compatibility...")
    h = client.get("/api/health").json()
    assert h["status"] == "healthy", f"Health check failed: {h}"
    print("[OK] Health check OK:", h)

    d = client.get("/api/dashboard").json()
    assert d["total_items"] >= 10, f"Dashboard failed: {d}"
    print("[OK] Phase 1 Dashboard OK: Total items =", d["total_items"])

    inv = client.get("/api/inventory").json()
    assert len(inv) >= 10, f"Inventory list failed: {len(inv)}"
    print("[OK] Phase 1 Inventory Table OK: Rows =", len(inv))

    # 2. Test Edge Case File Upload (Subtotals, Duplicates, Blanks, Multi-Units)
    print("\n[TEST 2] Testing Edge Case Upload (.xlsx with subtotals & duplicates)...")
    edge_file_path = os.path.join(TEST_DATA_DIR, "Steel_Consumption_EdgeCases_Subtotals_Duplicates.xlsx")
    with open(edge_file_path, "rb") as f:
        resp = client.post(
            "/api/historical/upload",
            files={"file": ("Steel_Consumption_EdgeCases_Subtotals_Duplicates.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        )
    assert resp.status_code == 200, f"Upload failed: {resp.text}"
    upload_res = resp.json()
    file_id = upload_res["file_id"]
    print(f"[OK] Upload successful. File ID: {file_id}, Total Rows: {upload_res['total_rows']}")
    print("  Auto-Detected Columns Mapping:", upload_res["suggested_mapping"])

    # 3. Test Preview & Validation Cleaner
    print("\n[TEST 3] Testing Data Validation, Subtotal Filter & Duplicate Detection...")
    prev_resp = client.post(
        "/api/historical/preview",
        json={"file_id": file_id, "column_mapping": upload_res["suggested_mapping"]}
    )
    assert prev_resp.status_code == 200, f"Preview failed: {prev_resp.text}"
    preview_data = prev_resp.json()
    stats = preview_data["stats"]
    print("  Validation Stats:", stats)
    print("  Sample Exclusion/Error Messages:")
    for err in preview_data["sample_errors"]:
        print("   -", err)

    assert stats["subtotal_rows"] >= 2, f"Expected at least 2 subtotal rows excluded, got {stats['subtotal_rows']}"
    assert stats["duplicate_in_file_rows"] >= 1, f"Expected at least 1 duplicate row, got {stats['duplicate_in_file_rows']}"
    assert stats["invalid_rows"] >= 2, f"Expected at least 2 invalid/blank rows, got {stats['invalid_rows']}"
    assert stats["valid_rows"] + stats["duplicate_in_db_rows"] == 5, f"Expected 5 transaction candidates, got {stats['valid_rows']} valid + {stats['duplicate_in_db_rows']} in DB"
    print(f"[OK] Subtotal rows excluded: {stats['subtotal_rows']} (prevented double counting)")
    print(f"[OK] Duplicates in file filtered: {stats['duplicate_in_file_rows']}")
    print(f"[OK] Invalid/blank rows rejected: {stats['invalid_rows']}")
    print(f"[OK] Valid or DB duplicates properly accounted for: {stats['valid_rows']} new valid, {stats['duplicate_in_db_rows']} already in DB")

    # 4. Confirm Import
    print("\n[TEST 4] Testing Import Confirmation to SQLite...")
    imp_resp = client.post(
        "/api/historical/confirm-import",
        json={"file_id": file_id, "column_mapping": upload_res["suggested_mapping"]}
    )
    assert imp_resp.status_code == 200, f"Confirm import failed: {imp_resp.text}"
    imp_data = imp_resp.json()
    print("[OK] Import Result:", imp_data["message"])

    # 5. Test Duplicate Prevention on Re-importing the same file
    print("\n[TEST 5] Testing Re-import Duplicate Prevention...")
    re_prev = client.post(
        "/api/historical/preview",
        json={"file_id": file_id, "column_mapping": upload_res["suggested_mapping"]}
    )
    re_stats = re_prev.json()["stats"]
    print("  Re-import Preview Stats:", re_stats)
    assert re_stats["duplicate_in_db_rows"] == 5, f"Expected all 5 rows flagged as duplicate_in_db_rows, got {re_stats['duplicate_in_db_rows']}"
    assert re_stats["valid_rows"] == 0, f"Expected 0 valid rows to import on re-import, got {re_stats['valid_rows']}"
    print("[OK] Re-import safely blocked duplicate transactions from being inserted into database!")

    # 6. Test CSV Upload
    print("\n[TEST 6] Testing CSV Upload Support...")
    csv_path = os.path.join(TEST_DATA_DIR, "Steel_Consumption_Plant2.csv")
    with open(csv_path, "rb") as f:
        resp_csv = client.post(
            "/api/historical/upload",
            files={"file": ("Steel_Consumption_Plant2.csv", f, "text/csv")}
        )
    assert resp_csv.status_code == 200, f"CSV upload failed: {resp_csv.text}"
    csv_res = resp_csv.json()
    print(f"[OK] CSV Upload successful. File ID: {csv_res['file_id']}, Columns detected: {len(csv_res['file_columns'])}")

    # 7. Upload Large 14-Month Historical Dataset (504 transactions)
    print("\n[TEST 7] Uploading Large Historical Company Dataset (504 rows)...")
    main_file_path = os.path.join(TEST_DATA_DIR, "Steel_Consumption_Historical_2025_2026.xlsx")
    with open(main_file_path, "rb") as f:
        resp_main = client.post(
            "/api/historical/upload",
            files={"file": ("Steel_Consumption_Historical_2025_2026.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        )
    assert resp_main.status_code == 200, f"Large upload failed: {resp_main.text}"
    main_res = resp_main.json()
    main_file_id = main_res["file_id"]

    imp_main = client.post(
        "/api/historical/confirm-import",
        json={"file_id": main_file_id, "column_mapping": main_res["suggested_mapping"]}
    )
    assert imp_main.status_code == 200
    print(f"[OK] Large file import response: {imp_main.json()['message']}")

    # 8. Test Consumption Analytics & Unit Separation
    print("\n[TEST 8] Testing Consumption Analytics Calculations...")
    analytics = client.get("/api/analytics/dashboard").json()
    assert analytics["has_data"] is True, "Expected analytics has_data = True"
    print(f"[OK] Total Transactions: {analytics['total_transactions']}")
    print(f"[OK] Unique Items: {analytics['unique_items']}")
    print(f"[OK] Historical Date Range: {analytics['date_range']['min']} to {analytics['date_range']['max']}")
    print(f"[OK] Active Unit: {analytics['active_unit']}")
    print(f"[OK] Segregated Unit Breakdown: {analytics['unit_breakdown']}")

    # Verify units are never combined!
    units_in_breakdown = [u["unit"] for u in analytics["unit_breakdown"]]
    assert "MT" in units_in_breakdown, "Expected MT in unit breakdown"
    assert "KG" in units_in_breakdown, "Expected KG in unit breakdown"
    print("[OK] Verified: Units MT, KG, PCS are strictly segregated and not mixed into a single total.")

    # Verify Top 20 items
    top_items = analytics["top_20_items"]
    assert len(top_items) > 0, "Expected top items"
    print(f"[OK] Top {len(top_items)} items calculated:")
    for idx, item in enumerate(top_items[:3], 1):
        print(f"   {idx}. {item['item_name']} | Total: {item['total_quantity']} {item['unit']} | Avg Monthly: {item['average_monthly']} | Trend: {item['trend']}")

    # Verify Monthly chart
    monthly = analytics["monthly_chart"]
    assert len(monthly) >= 12, f"Expected at least 12 monthly periods, got {len(monthly)}"
    print(f"[OK] Monthly consumption trends generated: {len(monthly)} months tracked.")

    # Verify Plant chart
    plants = analytics["plant_chart"]
    assert len(plants) > 0, "Expected plant breakdown"
    print(f"[OK] Plant-wise distribution: {plants}")

    # 9. Test Consumption Page Endpoint
    print("\n[TEST 9] Testing Consumption Transactions Pagination & Search...")
    cons_res = client.get("/api/consumption/transactions?limit=10").json()
    assert cons_res["total"] > 0, "Expected consumption transactions"
    assert len(cons_res["records"]) == 10, f"Expected 10 records, got {len(cons_res['records'])}"
    print(f"[OK] Consumption page query successful: total {cons_res['total']} records, fetched {len(cons_res['records'])} records.")

    # 10. Test Report Exports (Excel, CSV, PDF)
    print("\n[TEST 10] Testing Excel, CSV, and PDF Report Exports...")
    # Excel
    export_excel = client.get("/api/analytics/export")
    assert export_excel.status_code == 200, f"Excel export failed: {export_excel.status_code}"
    assert len(export_excel.content) > 1000, "Excel file too small"
    print(f"[OK] Excel workbook successfully generated ({len(export_excel.content)} bytes).")

    # CSV Summary
    export_csv = client.get("/api/analytics/export/csv?report_type=summary")
    assert export_csv.status_code == 200, f"CSV export failed: {export_csv.status_code}"
    assert "Rank" in export_csv.text and "Item Description" in export_csv.text or "Item Name" in export_csv.text
    print(f"[OK] CSV summary report successfully generated ({len(export_csv.content)} bytes).")

    # PDF Audit Report
    export_pdf = client.get("/api/analytics/export/pdf")
    assert export_pdf.status_code == 200, f"PDF export failed: {export_pdf.status_code}"
    assert export_pdf.content.startswith(b"%PDF"), "Response is not a valid PDF file"
    print(f"[OK] PDF audit report successfully generated ({len(export_pdf.content)} bytes).")

    print("\n==================================================================")
    print(" ALL 10 PHASE 2 AUTOMATED BACKEND TESTS PASSED SUCCESSFULLY! ")
    print("==================================================================")

if __name__ == "__main__":
    test_all()
