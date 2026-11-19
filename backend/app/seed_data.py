from sqlalchemy.orm import Session
from app.models import InventoryItem

# 17 Authentic Jagdamba Steels Master Catalogue SKUs
SEED_ITEMS = [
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
        "unit_of_measurement": "MT",  # Standardized to MT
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


def seed_database_if_empty(db: Session):
    count = db.query(InventoryItem).count()
    if count == 0:
        for item_data in SEED_ITEMS:
            item = InventoryItem(**item_data)
            db.add(item)
        db.commit()
        return len(SEED_ITEMS)
    return 0
