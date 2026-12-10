import os
import re
import hashlib
from datetime import datetime
from typing import Dict, List, Any, Optional, Tuple
import pandas as pd
from sqlalchemy.orm import Session
from app.models import UploadedFile, ConsumptionTransaction

DEFAULT_UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
UPLOAD_DIR = os.getenv("UPLOAD_DIR", "").strip() or DEFAULT_UPLOAD_DIR
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Standard Target Fields and their Synonym Matchers
FIELD_SYNONYMS = {
    "item_name": [
        "item name", "item description", "material description", "material desc",
        "description", "item desc", "material name", "material", "product name",
        "product description", "steel description", "item", "product", "part description",
        "item_name", "material_desc"
    ],
    "item_code": [
        "item code", "material code", "item no", "part no", "sku", "mat code",
        "code", "material number", "material no", "item number", "item_code", "material_code"
    ],
    "transaction_date": [
        "issue vr date", "issue voucher date", "issue date", "transaction date", "date", "posting date", "doc date",
        "document date", "consumption date", "trans date", "txn date", "issue_date",
        "trans_date", "entry date", "voucher date"
    ],
    "quantity": [
        "issued quantity", "issued qty", "quantity", "qty", "consumed qty",
        "consumption qty", "issue qty", "qty issued", "consumption quantity",
        "quantity issued", "consumed quantity", "amount issued", "qty."
    ],
    "unit_of_measurement": [
        "um", "unit of measurement", "unit of measure", "unit", "uom", "measure unit",
        "base unit", "std unit", "unit_of_measurement", "unit of issue"
    ],
    "plant_name": [
        "plant name", "plant", "location", "works", "factory", "mill", "yard",
        "site", "production plant", "facility", "plant_name"
    ],
    "cost_centre_name": [
        "cost centre name", "cost center name", "department name", "dept name",
        "cost_centre_name", "department", "dept", "cc name"
    ],
    "cost_centre": [
        "cost centre", "cost center", "cost centre code", "cost center code",
        "cost_centre", "cost_center", "cc code", "cc", "section"
    ],
    "voucher_number": [
        "issue vr no", "issue voucher number", "voucher number", "voucher no", "issue voucher no",
        "voucher_number", "doc number", "voucher", "voucher num", "issue voucher", "doc no"
    ],
    "godown": [
        "godown", "warehouse", "store", "storage location", "location", "godown name",
        "stock godown", "sub store", "main store"
    ],
    "stock_type": [
        "stock type", "material type", "grade", "steel grade", "category",
        "stock_type", "type", "material category"
    ],
    "rate": [
        "rate", "unit rate", "unit price", "price", "unit cost", "rate/unit",
        "standard rate", "avg rate"
    ],
    "value": [
        "value", "total value", "amount", "total amount", "cost", "total cost",
        "consumption value", "total price", "net value"
    ],
}

SUBTOTAL_PATTERNS = [
    r"^\s*total\s*$", r"^\s*sub[\s\-_]*total\s*$", r"\bgrand[\s\-_]*total\b",
    r"\bplant[\s\-_]*total\b", r"\bdept[\s\-_]*total\b", r"-\s*total\s*$",
    r"\bsummary\b", r"\breport[\s\-_]*total\b", r"\bmonthly[\s\-_]*total\b",
    r"\byearly[\s\-_]*total\b", r"^\s*sum\s*$"
]


def normalize_string(val: Any) -> str:
    if val is None or pd.isna(val):
        return ""
    return " ".join(str(val).split())


def is_subtotal_row(row_dict: Dict[str, Any]) -> Tuple[bool, str]:
    """Check if the row represents a summary, subtotal, or grand total row to prevent double-counting."""
    # 1. Summary row with empty item name/date and aggregate totals
    name = normalize_string(row_dict.get("item_name", ""))
    date_val = normalize_string(row_dict.get("transaction_date", ""))
    qty_val = row_dict.get("quantity")
    if not name and not date_val and qty_val is not None and not pd.isna(qty_val):
        return True, "Summary row with empty item name/date and aggregate totals"

    # 2. Check metadata fields (including transaction_date for ERP 'Grand Total' labels)
    for field in ["item_code", "plant_name", "cost_centre", "cost_centre_name", "transaction_date"]:
        val = normalize_string(row_dict.get(field, "")).lower()
        if not val:
            continue
        for pattern in SUBTOTAL_PATTERNS:
            if re.search(pattern, val):
                return True, f"Identified as summary row matching '{pattern}' in {field} ('{val}')"

    # 3. Check item_name with strict protection for genuine materials containing 'Total' (e.g. Total Rubia oil)
    if name:
        val = name.lower()
        strict_item_subtotal_patterns = [
            r"^\s*total\s*$", r"^\s*sub[\s\-_]*total\s*$", r"\bgrand[\s\-_]*total\b",
            r"\bplant[\s\-_]*total\b", r"\bdept[\s\-_]*total\b", r"\breport[\s\-_]*total\b",
            r"^\s*sum\s*$"
        ]
        for pattern in strict_item_subtotal_patterns:
            if re.search(pattern, val):
                # Genuine material keywords check (Total brand lubricants, oils, greases)
                if any(w in val for w in ["oil", "grease", "rubia", "dacnis", "carter", "fluid", "lubricant", "15w", "20w", "tir"]):
                    continue
                return True, f"Identified as summary row matching '{pattern}' in item_name ('{name}')"

    return False, ""


def compute_transaction_hash(
    tx_date_str: str,
    item_name: str,
    qty: float,
    unit: str,
    plant: str = "",
    cost_centre: str = "",
    voucher_number: str = ""
) -> str:
    """Generate deterministic SHA-256 hash for duplicate transaction detection anchored on voucher number."""
    normalized_key = (
        f"{tx_date_str.strip()}|"
        f"{(voucher_number or '').strip().upper()}|"
        f"{item_name.strip().upper()}|"
        f"{float(qty):.4f}|"
        f"{unit.strip().upper()}|"
        f"{(plant or '').strip().upper()}|"
        f"{(cost_centre or '').strip().upper()}"
    )
    return hashlib.sha256(normalized_key.encode("utf-8")).hexdigest()


def detect_columns(columns: List[str]) -> Dict[str, Optional[str]]:
    """Heuristic automatic column detector with synonym matching."""
    mapping: Dict[str, Optional[str]] = {target: None for target in FIELD_SYNONYMS.keys()}
    used_cols = set()

    clean_cols = {}
    for col in columns:
        normalized_col = " ".join(str(col).split()).lower()
        clean = re.sub(r"[^a-zA-Z0-9\s]", "", normalized_col).strip()
        clean = re.sub(r"\s+", " ", clean)
        clean_cols[col] = clean

    # First pass: Exact matches
    for target, synonyms in FIELD_SYNONYMS.items():
        for col, clean in clean_cols.items():
            if col in used_cols:
                continue
            if clean in synonyms:
                mapping[target] = col
                used_cols.add(col)
                break

    # Second pass: Substring matches for unmapped targets
    for target, synonyms in FIELD_SYNONYMS.items():
        if mapping[target] is not None:
            continue
        for col, clean in clean_cols.items():
            if col in used_cols:
                continue
            for syn in synonyms:
                if syn in clean or clean in syn:
                    mapping[target] = col
                    used_cols.add(col)
                    break
            if mapping[target] is not None:
                break

    return mapping


def _detect_header_row_index(raw_df: pd.DataFrame) -> int:
    """Scan the first 10 rows to find the actual table header row (skips ERP title banners)."""
    best_idx = 0
    best_score = -1
    max_scan = min(10, len(raw_df))
    for i in range(max_scan):
        row_vals = [" ".join(str(v).split()) for v in raw_df.iloc[i].tolist() if v is not None and not pd.isna(v)]
        if len(row_vals) < 3:
            continue
        mapping = detect_columns(row_vals)
        score = sum(1 for v in mapping.values() if v is not None)
        if score > best_score:
            best_score = score
            best_idx = i
    return best_idx if best_score >= 3 else 0


def read_file_to_dataframe(file_path: str) -> pd.DataFrame:
    """Safely load Excel (.xlsx, .xls — including OOXML files with .xls extension) or CSV into a Pandas DataFrame."""
    ext = os.path.splitext(file_path)[1].lower()

    # Check magic bytes to detect OOXML (.xlsx) archives saved with a .xls extension
    with open(file_path, "rb") as f:
        magic = f.read(4)
    is_ooxml_zip = (magic == b"PK\x03\x04")

    if ext in [".xlsx", ".xlsm", ".xltx"] or (ext == ".xls" and is_ooxml_zip):
        with open(file_path, "rb") as f:
            raw_df = pd.read_excel(f, engine="openpyxl", header=None)
    elif ext == ".xls":
        try:
            raw_df = pd.read_excel(file_path, engine="xlrd", header=None)
        except Exception:
            with open(file_path, "rb") as f:
                raw_df = pd.read_excel(f, engine="openpyxl", header=None)
    elif ext == ".csv":
        for encoding in ["utf-8", "latin1", "cp1252", "utf-16"]:
            try:
                raw_df = pd.read_csv(file_path, encoding=encoding, header=None)
                break
            except (UnicodeDecodeError, Exception):
                continue
        else:
            raw_df = pd.read_csv(file_path, errors="replace", header=None)
    else:
        raise ValueError(f"Unsupported file format: {ext}. Please upload .xlsx, .xls, or .csv")

    if raw_df.empty:
        return raw_df

    header_idx = _detect_header_row_index(raw_df)
    headers = [
        " ".join(str(c).split()) if (c is not None and not pd.isna(c) and str(c).strip()) else f"Unnamed_{i}"
        for i, c in enumerate(raw_df.iloc[header_idx].tolist())
    ]
    df = raw_df.iloc[header_idx + 1 :].copy().reset_index(drop=True)
    df.columns = headers
    return df


def parse_date_value(val: Any) -> Optional[datetime]:
    """Robust date parsing for various date formats."""
    if val is None or pd.isna(val) or val == "":
        return None
    if isinstance(val, (datetime, pd.Timestamp)):
        return val.to_pydatetime() if hasattr(val, "to_pydatetime") else val
    
    val_str = str(val).strip()
    # Try common formats
    formats = [
        "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y",
        "%Y/%m/%d", "%d.%m.%Y", "%Y-%m-%d %H:%M:%S",
        "%d-%b-%Y", "%d-%B-%Y", "%Y%m%d"
    ]
    for fmt in formats:
        try:
            return datetime.strptime(val_str, fmt)
        except ValueError:
            pass

    # Fallback to dateutil / pandas
    try:
        dt = pd.to_datetime(val_str, dayfirst=True)
        return dt.to_pydatetime()
    except Exception:
        return None


def parse_numeric(val: Any) -> Optional[float]:
    """Parse numeric float from strings like '1,250.50 MT', '1250', '$45.00'."""
    if val is None or pd.isna(val) or val == "":
        return None
    if isinstance(val, (int, float)):
        return float(val)
    
    val_str = str(val).replace(",", "").replace("$", "").replace("₹", "").strip()
    # Extract leading float
    match = re.search(r"[-+]?\d*\.?\d+", val_str)
    if match:
        try:
            return float(match.group(0))
        except ValueError:
            return None
    return None


def preview_and_validate_file(
    file_path: str,
    column_mapping: Optional[Dict[str, Optional[str]]] = None,
    db: Optional[Session] = None
) -> Dict[str, Any]:
    """Preview file data, check column mapping, validate rows, and detect subtotals and duplicates."""
    df = read_file_to_dataframe(file_path)
    total_raw_rows = len(df)
    file_columns = list(df.columns)

    # Detect mapping if not provided
    auto_mapping = detect_columns(file_columns)
    effective_mapping = column_mapping if column_mapping else auto_mapping

    # Ensure required fields have candidates
    item_name_col = effective_mapping.get("item_name")
    date_col = effective_mapping.get("transaction_date")
    qty_col = effective_mapping.get("quantity")
    unit_col = effective_mapping.get("unit_of_measurement")

    valid_records = []
    subtotal_records = []
    duplicate_in_file_count = 0
    duplicate_in_db_count = 0
    invalid_records = []
    sample_errors = []

    seen_hashes_in_file = set()
    existing_hashes_in_db = set()

    if db:
        # Pre-load existing hashes for fast membership testing
        existing_hashes_tuples = db.query(ConsumptionTransaction.transaction_hash).all()
        existing_hashes_in_db = {t[0] for t in existing_hashes_tuples}

    for idx, row in df.iterrows():
        excel_row_num = idx + 2  # 1-based index + header

        # Build mapped row dict
        row_dict = {}
        for target_field, src_col in effective_mapping.items():
            if src_col and src_col in df.columns:
                row_dict[target_field] = row[src_col]
            else:
                row_dict[target_field] = None

        # 1. Check for blank row
        item_name = normalize_string(row_dict.get("item_name", ""))
        date_raw = row_dict.get("transaction_date")
        qty_raw = row_dict.get("quantity")

        if not item_name and (date_raw is None or pd.isna(date_raw)) and (qty_raw is None or pd.isna(qty_raw)):
            invalid_records.append({"row": excel_row_num, "reason": "Entirely blank row"})
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: Blank row skipped")
            continue

        # 2. Check for subtotal / summary row to avoid double counting
        is_subtotal, subtotal_reason = is_subtotal_row(row_dict)
        if is_subtotal:
            subtotal_records.append({"row": excel_row_num, "reason": subtotal_reason})
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: {subtotal_reason} (excluded from import)")
            continue

        # 3. Validate Required Item Name
        if not item_name:
            invalid_records.append({"row": excel_row_num, "reason": "Missing Item Name"})
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: Missing item name / material description")
            continue

        # 4. Validate Date
        parsed_date = parse_date_value(date_raw)
        if not parsed_date:
            invalid_records.append({"row": excel_row_num, "reason": f"Invalid or unparseable date '{date_raw}'"})
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: Could not parse transaction date '{date_raw}'")
            continue

        # 5. Validate Quantity (Supports negative quantities as returns)
        parsed_qty = parse_numeric(qty_raw)
        if parsed_qty is None or parsed_qty == 0:
            invalid_records.append({"row": excel_row_num, "reason": f"Invalid or zero quantity '{qty_raw}'"})
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: Invalid or zero quantity '{qty_raw}' (blank or zero row)")
            continue

        # 6. Validate or Default Unit of Measurement
        unit = normalize_string(row_dict.get("unit_of_measurement", ""))
        if not unit:
            unit = "MT"  # Default steel industry unit if unmapped

        plant = normalize_string(row_dict.get("plant_name", "")) or "Main Mill"
        cost_centre = normalize_string(row_dict.get("cost_centre", ""))
        cost_centre_name = normalize_string(row_dict.get("cost_centre_name", ""))
        voucher_number = normalize_string(row_dict.get("voucher_number", ""))
        godown = normalize_string(row_dict.get("godown", ""))
        item_code = normalize_string(row_dict.get("item_code", ""))
        stock_type = normalize_string(row_dict.get("stock_type", ""))

        # If negative quantity, tag as Return if stock_type is empty
        if parsed_qty < 0 and not stock_type:
            stock_type = "Return"

        rate = parse_numeric(row_dict.get("rate"))
        val = parse_numeric(row_dict.get("value"))

        # If value is missing but rate is provided, calculate value; retain zero-value transactions
        if val is None and rate is not None:
            val = round(parsed_qty * rate, 2)
        elif val is None and rate is None:
            val = 0.0

        # 7. Duplicate Detection Check (Voucher-Aware)
        tx_hash = compute_transaction_hash(
            tx_date_str=parsed_date.strftime("%Y-%m-%d"),
            item_name=item_name,
            qty=parsed_qty,
            unit=unit,
            plant=plant,
            cost_centre=cost_centre,
            voucher_number=voucher_number
        )

        if tx_hash in seen_hashes_in_file:
            duplicate_in_file_count += 1
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: Duplicate transaction within this file (Voucher: {voucher_number or 'N/A'}, {item_name}, {parsed_qty} {unit})")
            continue

        seen_hashes_in_file.add(tx_hash)

        if tx_hash in existing_hashes_in_db:
            duplicate_in_db_count += 1
            if len(sample_errors) < 25:
                sample_errors.append(f"Row {excel_row_num}: Transaction already exists in database (Voucher: {voucher_number or 'N/A'}, {item_name}, {parsed_date.strftime('%Y-%m-%d')})")
            continue

        # Valid Record ready for import!
        valid_records.append({
            "transaction_hash": tx_hash,
            "item_code": item_code,
            "item_name": item_name,
            "transaction_date": parsed_date,
            "quantity": parsed_qty,
            "unit_of_measurement": unit.upper(),
            "plant_name": plant,
            "cost_centre": cost_centre,
            "cost_centre_name": cost_centre_name,
            "voucher_number": voucher_number,
            "godown": godown,
            "stock_type": stock_type,
            "rate": rate,
            "value": val,
        })

    # Sample rows for frontend preview table (first 8 rows of dataframe)
    preview_df = df.head(8).fillna("")
    sample_preview_rows = preview_df.to_dict(orient="records")

    return {
        "file_columns": file_columns,
        "auto_mapping": auto_mapping,
        "effective_mapping": effective_mapping,
        "sample_preview_rows": sample_preview_rows,
        "stats": {
            "total_rows": total_raw_rows,
            "valid_rows": len(valid_records),
            "subtotal_rows": len(subtotal_records),
            "duplicate_in_file_rows": duplicate_in_file_count,
            "duplicate_in_db_rows": duplicate_in_db_count,
            "invalid_rows": len(invalid_records),
        },
        "sample_errors": sample_errors,
        "can_import": len(valid_records) > 0,
        "valid_records": valid_records,  # Used by import process
    }


def execute_import(
    db: Session,
    uploaded_file_id: int,
    valid_records: List[Dict[str, Any]],
    stats: Dict[str, int]
) -> int:
    """Safely commit verified valid transactions into consumption_transactions."""
    uploaded_file = db.query(UploadedFile).filter(UploadedFile.id == uploaded_file_id).first()
    
    imported_count = 0
    # Process in batches of 500 for high performance with large reports
    batch_size = 500
    for i in range(0, len(valid_records), batch_size):
        batch = valid_records[i : i + batch_size]
        db_objects = []
        for rec in batch:
            obj = ConsumptionTransaction(
                file_id=uploaded_file_id,
                transaction_hash=rec["transaction_hash"],
                item_code=rec["item_code"],
                item_name=rec["item_name"],
                transaction_date=rec["transaction_date"],
                quantity=rec["quantity"],
                unit_of_measurement=rec["unit_of_measurement"],
                plant_name=rec["plant_name"],
                cost_centre=rec["cost_centre"],
                cost_centre_name=rec.get("cost_centre_name", ""),
                voucher_number=rec.get("voucher_number", ""),
                godown=rec.get("godown", ""),
                stock_type=rec["stock_type"],
                rate=rec["rate"],
                value=rec["value"],
            )
            db_objects.append(obj)
        db.bulk_save_objects(db_objects)
        db.commit()
        imported_count += len(batch)

    if uploaded_file:
        uploaded_file.imported_rows = imported_count
        uploaded_file.total_rows = stats.get("total_rows", 0)
        uploaded_file.subtotal_rows = stats.get("subtotal_rows", 0)
        uploaded_file.duplicate_rows = stats.get("duplicate_in_file_rows", 0) + stats.get("duplicate_in_db_rows", 0)
        uploaded_file.invalid_rows = stats.get("invalid_rows", 0)
        uploaded_file.status = "imported"
        db.commit()

    return imported_count
