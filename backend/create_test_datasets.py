import os
import pandas as pd
from datetime import datetime, timedelta
import random

TEST_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_data")
os.makedirs(TEST_DIR, exist_ok=True)

# Realistic steel company items
STEEL_ITEMS = [
    ("STL-RB-012", "TMT Rebar 12mm Fe500D", "MT", 580.0, ["Rolling Mill #1", "Fabrication Yard"]),
    ("STL-RB-016", "TMT Rebar 16mm Fe500D", "MT", 575.0, ["Rolling Mill #1", "Construction Unit"]),
    ("STL-HRC-250", "Hot Rolled Coil 2.5mm x 1250mm", "MT", 620.0, ["Coil Slitting Plant", "Heavy Press Bay"]),
    ("STL-UB-200", "Universal I-Beam 200 x 100 mm", "MT", 690.0, ["Structural Fabrication Bay", "Assembly Yard"]),
    ("STL-CRC-120", "Cold Rolled Sheet 1.2mm x 1000mm", "MT", 710.0, ["Automotive Stamping Bay", "Coil Slitting Plant"]),
    ("STL-CH-150", "Structural Channel 150 x 75 mm", "MT", 660.0, ["Structural Fabrication Bay"]),
    ("STL-GI-080", "Galvanized Iron Sheet 0.8mm", "MT", 750.0, ["Roofing & Cladding Unit"]),
    ("STL-SS-304", "Stainless Steel Round Bar 304 25mm", "KG", 4.20, ["Specialty Machine Shop", "Tool Room"]),
    ("STL-SHS-050", "Square Hollow Section 50 x 50 x 3mm", "PCS", 42.0, ["Fabrication Yard", "Maintenance Dept"]),
    ("STL-WR-008", "Steel Wire Rod 8mm SAE 1008", "MT", 540.0, ["Drawing Mill #2", "Fastener Unit"]),
]

COST_CENTRES = ["CC-101 Production", "CC-102 Fabrication", "CC-103 Maintenance", "CC-104 Projects", "CC-105 Utilities"]


def generate_main_historical_excel():
    """Generate 12-month historical consumption dataset across multiple plants and cost centres."""
    random.seed(42)
    records = []
    start_date = datetime(2025, 1, 1)

    for month_offset in range(14):  # Jan 2025 to Feb 2026
        cur_month_start = start_date + timedelta(days=month_offset * 30)
        
        for item_code, item_name, unit, base_rate, plants in STEEL_ITEMS:
            # 2 to 5 transactions per item per month
            num_tx = random.randint(2, 5)
            for _ in range(num_tx):
                day_offset = random.randint(1, 27)
                tx_date = cur_month_start + timedelta(days=day_offset)
                
                # Quantity scale depending on unit
                if unit == "MT":
                    qty = round(random.uniform(5.0, 45.0), 2)
                elif unit == "KG":
                    qty = round(random.uniform(250.0, 1800.0), 1)
                else:  # PCS
                    qty = float(random.randint(20, 150))

                plant = random.choice(plants)
                cc = random.choice(COST_CENTRES)
                rate = round(base_rate * random.uniform(0.95, 1.05), 2)
                val = round(qty * rate, 2)

                records.append({
                    "Material Code": item_code,
                    "Material Description": item_name,
                    "Posting Date": tx_date.strftime("%Y-%m-%d"),
                    "Issued Quantity": qty,
                    "Unit of Measure": unit,
                    "Works Location": plant,
                    "Cost Centre": cc,
                    "Material Category": "Raw Steel",
                    "Standard Rate": rate,
                    "Total Consumption Value": val,
                })

    df = pd.DataFrame(records)
    file_path = os.path.join(TEST_DIR, "Steel_Consumption_Historical_2025_2026.xlsx")
    df.to_excel(file_path, index=False)
    print(f"Generated {len(df)} transactions in {file_path}")
    return file_path


def generate_edge_case_report():
    """Dataset with subtotal rows, duplicate rows, blank rows, and unparseable rows to test validation & cleaner."""
    records = [
        # Normal rows
        {"Item Code": "STL-RB-012", "Item Name": "TMT Rebar 12mm Fe500D", "Issue Date": "2026-01-10", "Qty": 25.0, "UOM": "MT", "Plant": "Yard 1", "Dept": "CC-101", "Rate": 580, "Value": 14500},
        {"Item Code": "STL-RB-016", "Item Name": "TMT Rebar 16mm Fe500D", "Issue Date": "2026-01-11", "Qty": 30.0, "UOM": "MT", "Plant": "Yard 1", "Dept": "CC-101", "Rate": 575, "Value": 17250},
        # Deliberate Subtotal row (must be excluded)
        {"Item Code": "", "Item Name": "Sub Total Rebars Yard 1", "Issue Date": "", "Qty": 55.0, "UOM": "MT", "Plant": "Yard 1", "Dept": "", "Rate": "", "Value": 31750},
        
        # Another normal row
        {"Item Code": "STL-UB-200", "Item Name": "Universal I-Beam 200 x 100 mm", "Issue Date": "2026-01-15", "Qty": 18.5, "UOM": "MT", "Plant": "Yard 2", "Dept": "CC-102", "Rate": 690, "Value": 12765},
        # Deliberate Duplicate of the above row (must be detected and counted once)
        {"Item Code": "STL-UB-200", "Item Name": "Universal I-Beam 200 x 100 mm", "Issue Date": "2026-01-15", "Qty": 18.5, "UOM": "MT", "Plant": "Yard 2", "Dept": "CC-102", "Rate": 690, "Value": 12765},
        
        # Row with different unit (KG)
        {"Item Code": "STL-SS-304", "Item Name": "Stainless Steel Round Bar 304 25mm", "Issue Date": "2026-01-18", "Qty": 500.0, "UOM": "KG", "Plant": "Shop 3", "Dept": "CC-103", "Rate": 4.2, "Value": 2100},
        # Row with PCS unit
        {"Item Code": "STL-SHS-050", "Item Name": "Square Hollow Section 50 x 50 x 3mm", "Issue Date": "2026-01-20", "Qty": 50.0, "UOM": "PCS", "Plant": "Yard 1", "Dept": "CC-104", "Rate": 42, "Value": 2100},
        
        # Deliberate Blank row (must be rejected)
        {"Item Code": "", "Item Name": "", "Issue Date": "", "Qty": "", "UOM": "", "Plant": "", "Dept": "", "Rate": "", "Value": ""},
        # Deliberate Invalid date row (must be rejected)
        {"Item Code": "STL-GI-080", "Item Name": "Galvanized Iron Sheet 0.8mm", "Issue Date": "NOT_A_DATE", "Qty": 15.0, "UOM": "MT", "Plant": "Yard 2", "Dept": "CC-101", "Rate": 750, "Value": 11250},
        # Deliberate Grand Total row (must be excluded)
        {"Item Code": "", "Item Name": "Grand Total Company All Plants", "Issue Date": "", "Qty": 638.5, "UOM": "", "Plant": "All", "Dept": "", "Rate": "", "Value": 74365},
    ]

    df = pd.DataFrame(records)
    file_path = os.path.join(TEST_DIR, "Steel_Consumption_EdgeCases_Subtotals_Duplicates.xlsx")
    df.to_excel(file_path, index=False)
    print(f"Generated {len(df)} rows in {file_path}")

    # Also generate a CSV version
    csv_path = os.path.join(TEST_DIR, "Steel_Consumption_Plant2.csv")
    df.to_csv(csv_path, index=False)
    print(f"Generated CSV in {csv_path}")


if __name__ == "__main__":
    generate_main_historical_excel()
    generate_edge_case_report()
