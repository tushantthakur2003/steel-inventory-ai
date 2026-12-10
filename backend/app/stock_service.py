"""
Store Stock Sheet importer.

Reads the ERP "STOCK SHEET - STORE STOCK SHEET" workbook (columns:
Item Sch-L2 Name | Item Code | Item Name | Godown Name | Um | Opening Qty | Closing Qty | Closing Value)
and rebuilds the Inventory Master exactly as provided in the sheet:

- item_code           = Item Code
- item_name           = Item Name (only the ERP's trailing/leading padding spaces removed)
- item_category       = Item Sch-L2 Name
- unit_of_measurement = Um
- available_quantity  = SUM(Closing Qty) across all godown rows of that Item Code
- opening_quantity    = SUM(Opening Qty)
- closing_value       = SUM(Closing Value)
- godown_breakdown    = per-godown rows (JSON)

Minimum stock level (15-day safety buffer) is derived from real consumption history.
Consumption transactions are linked to the stock sheet Item Code so forecasts & alerts
stay connected even where names differ only by inch-mark style (" vs ').
"""
import json
import math
import os
import re
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import openpyxl
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import ConsumptionTransaction, InventoryItem

REQUIRED_HEADERS = ["item code", "item name", "um", "closing qty"]
DISCRETE_UNITS = {"PCS", "PAI", "PKT", "SET", "NOS", "ROL", "COI"}
SAFETY_BUFFER_MONTHS = 0.5  # 15-day safety stock


def _norm_header(v: Any) -> str:
    return " ".join(str(v or "").split()).strip().lower()


def match_key(name: Any) -> str:
    """Matching key between consumption report names and stock sheet names."""
    return " ".join(str(name or "").split()).upper().replace('"', "'")


def _num(v: Any) -> float:
    if v is None or v == "":
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace(",", "").strip()
    try:
        return float(s)
    except ValueError:
        return 0.0


def parse_stock_sheet(file_path: str) -> Dict[str, Any]:
    """Parse the main stock sheet (first worksheet containing the stock headers)."""
    with open(file_path, "rb") as f:
        wb = openpyxl.load_workbook(f, data_only=True)

    target_ws = None
    header_idx = None
    header_map: Dict[str, int] = {}
    stock_as_of = None
    banner_lines: List[str] = []

    for ws in wb.worksheets:
        rows_iter = ws.iter_rows(values_only=True)
        for i, row in enumerate(rows_iter):
            if i > 15:
                break
            normed = [_norm_header(c) for c in row]
            if all(h in normed for h in REQUIRED_HEADERS):
                target_ws = ws
                header_idx = i
                header_map = {h: normed.index(h) for h in normed if h}
                break
            first = " ".join(str(row[0] or "").split()) if row else ""
            if first:
                banner_lines.append(first)
        if target_ws is not None:
            break

    if target_ws is None:
        raise ValueError(
            "Could not find stock sheet headers (Item Code, Item Name, Um, Closing Qty). "
            "Please upload the ERP Store Stock Sheet."
        )

    for line in banner_lines:
        m = re.search(r"to\s+(\d{2}-[A-Z]{3}-\d{2,4})", line, re.IGNORECASE)
        if m:
            stock_as_of = m.group(1).upper()
        elif stock_as_of is None:
            m2 = re.search(r"Printed On\s*:?\s*(\d{2}-[A-Z]{3}-\d{2,4})", line, re.IGNORECASE)
            if m2:
                stock_as_of = m2.group(1).upper()

    c_cat = header_map.get("item sch-l2 name")
    c_code = header_map["item code"]
    c_name = header_map["item name"]
    c_godown = header_map.get("godown name")
    c_um = header_map["um"]
    c_open = header_map.get("opening qty")
    c_close = header_map["closing qty"]
    c_val = header_map.get("closing value")

    items: Dict[str, Dict[str, Any]] = {}
    order: List[str] = []
    row_count = 0
    skipped_rows = 0
    total_closing_qty = 0.0
    total_closing_value = 0.0
    conflicts: List[str] = []

    for i, row in enumerate(target_ws.iter_rows(values_only=True)):
        if i <= header_idx:
            continue
        if not row or all(v is None or str(v).strip() == "" for v in row):
            continue
        code = str(row[c_code]).strip() if row[c_code] is not None else ""
        name_raw = row[c_name]
        if not code or name_raw is None or str(name_raw).strip() == "":
            skipped_rows += 1  # subtotal / summary rows have no item code
            continue

        row_count += 1
        name = str(name_raw).strip()
        category = str(row[c_cat]).strip() if c_cat is not None and row[c_cat] is not None else "Uncategorised"
        unit = str(row[c_um]).strip().upper() if row[c_um] is not None else ""
        godown = str(row[c_godown]).strip() if c_godown is not None and row[c_godown] is not None else ""
        o_qty = _num(row[c_open]) if c_open is not None else 0.0
        c_qty = _num(row[c_close])
        c_val_v = _num(row[c_val]) if c_val is not None else 0.0

        total_closing_qty += c_qty
        total_closing_value += c_val_v

        if code not in items:
            items[code] = {
                "item_code": code,
                "item_name": name,
                "item_category": category,
                "unit_of_measurement": unit,
                "opening_quantity": 0.0,
                "available_quantity": 0.0,
                "closing_value": 0.0,
                "godowns": [],
            }
            order.append(code)
        else:
            it = items[code]
            if it["item_name"] != name or it["unit_of_measurement"] != unit or it["item_category"] != category:
                conflicts.append(code)

        it = items[code]
        it["opening_quantity"] += o_qty
        it["available_quantity"] += c_qty
        it["closing_value"] += c_val_v
        it["godowns"].append({
            "godown": godown,
            "opening_qty": round(o_qty, 4),
            "closing_qty": round(c_qty, 4),
            "closing_value": round(c_val_v, 2),
        })

    wb.close()
    return {
        "sheet_name": target_ws.title,
        "stock_as_of": stock_as_of,
        "items": [items[c] for c in order],
        "row_count": row_count,
        "skipped_rows": skipped_rows,
        "total_closing_qty": total_closing_qty,
        "total_closing_value": total_closing_value,
        "conflicting_codes": sorted(set(conflicts)),
    }


def _consumption_profile(db: Session) -> Tuple[Dict[Tuple[str, str], float], float]:
    """Return {(match_key(item_name), unit): total_qty} and the history span in months."""
    rows = (
        db.query(
            ConsumptionTransaction.item_name,
            ConsumptionTransaction.unit_of_measurement,
            func.sum(ConsumptionTransaction.quantity),
        )
        .group_by(ConsumptionTransaction.item_name, ConsumptionTransaction.unit_of_measurement)
        .all()
    )
    totals: Dict[Tuple[str, str], float] = defaultdict(float)
    for name, unit, qty in rows:
        totals[(match_key(name), (unit or "").upper())] += float(qty or 0.0)

    d_min, d_max = db.query(
        func.min(ConsumptionTransaction.transaction_date),
        func.max(ConsumptionTransaction.transaction_date),
    ).first()
    if d_min and d_max:
        months = max(1.0, ((d_max - d_min).days + 1) / 30.4375)
    else:
        months = 12.0
    return totals, months


def import_stock_sheet(db: Session, file_path: str) -> Dict[str, Any]:
    """Rebuild the Inventory Master from the stock sheet and link consumption history."""
    parsed = parse_stock_sheet(file_path)
    if parsed["conflicting_codes"]:
        raise ValueError(
            f"{len(parsed['conflicting_codes'])} item codes have conflicting names/units/categories "
            f"across godown rows (e.g. {parsed['conflicting_codes'][:5]}). Import aborted to avoid mistakes."
        )

    totals, months_span = _consumption_profile(db)

    # Name -> codes index (to link consumption transactions to stock codes)
    name_index: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for it in parsed["items"]:
        name_index[match_key(it["item_name"])].append(it)

    stock_as_of = parsed["stock_as_of"] or datetime.utcnow().strftime("%d-%b-%y").upper()

    # Replace inventory registry with the stock sheet (exact items from the sheet)
    db.query(InventoryItem).delete()
    db.flush()

    objs = []
    items_with_demand = 0
    for it in parsed["items"]:
        unit = it["unit_of_measurement"]
        total_consumed = totals.get((match_key(it["item_name"]), unit), 0.0)
        # Only attribute consumption to this code if the name is unambiguous or resolved by unit
        candidates = name_index[match_key(it["item_name"])]
        if len(candidates) > 1:
            same_unit = [c for c in candidates if c["unit_of_measurement"] == unit]
            if len(same_unit) > 1:
                total_consumed = 0.0

        avg_monthly = total_consumed / months_span if total_consumed > 0 else 0.0
        if avg_monthly > 0:
            items_with_demand += 1
            raw_min = avg_monthly * SAFETY_BUFFER_MONTHS
            min_stock = float(max(1, math.ceil(raw_min))) if unit in DISCRETE_UNITS else round(max(0.01, raw_min), 2)
        else:
            min_stock = 0.0

        objs.append(InventoryItem(
            item_code=it["item_code"],
            official_item_code=it["item_code"],
            item_name=it["item_name"],
            item_category=it["item_category"],
            unit_of_measurement=unit,
            available_quantity=round(it["available_quantity"], 4),
            minimum_stock_level=min_stock,
            opening_quantity=round(it["opening_quantity"], 4),
            closing_value=round(it["closing_value"], 2),
            godown_breakdown=json.dumps(it["godowns"]),
            stock_as_of=stock_as_of,
            avg_monthly_consumption=round(avg_monthly, 4) if avg_monthly else 0.0,
        ))

    db.bulk_save_objects(objs)
    db.flush()

    # Link consumption transactions to stock sheet item codes
    linked = 0
    unlinked_names = set()
    tx_pairs = db.query(
        ConsumptionTransaction.item_name, ConsumptionTransaction.unit_of_measurement
    ).distinct().all()
    for name, unit in tx_pairs:
        cands = name_index.get(match_key(name), [])
        if len(cands) > 1:
            cands = [c for c in cands if c["unit_of_measurement"] == (unit or "").upper()] or cands
        if len(cands) == 1:
            code = cands[0]["item_code"]
            linked += (
                db.query(ConsumptionTransaction)
                .filter(
                    ConsumptionTransaction.item_name == name,
                    ConsumptionTransaction.unit_of_measurement == unit,
                )
                .update({ConsumptionTransaction.item_code: code}, synchronize_session=False)
            )
        else:
            unlinked_names.add(name)

    db.commit()

    return {
        "sheet_name": parsed["sheet_name"],
        "stock_as_of": stock_as_of,
        "rows_read": parsed["row_count"],
        "items_imported": len(objs),
        "items_in_stock": sum(1 for o in objs if (o.available_quantity or 0) > 0),
        "items_with_consumption_history": items_with_demand,
        "total_closing_qty": round(parsed["total_closing_qty"], 4),
        "total_closing_value": round(parsed["total_closing_value"], 2),
        "consumption_transactions_linked": linked,
        "consumption_items_unlinked": sorted(unlinked_names),
    }
