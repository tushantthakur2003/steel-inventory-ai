from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models import InventoryItem, ConsumptionTransaction, ForecastRun, ItemForecast
from app.schemas import InventoryItemCreate, InventoryItemUpdate


def get_items(db: Session, skip: int = 0, limit: int = 20000, search: str = None, category: str = None):
    query = db.query(InventoryItem)
    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            (InventoryItem.item_name.ilike(search_pattern)) |
            (InventoryItem.item_code.ilike(search_pattern)) |
            (InventoryItem.item_category.ilike(search_pattern))
        )
    if category and category != "All":
        query = query.filter(InventoryItem.item_category == category)
    
    items = query.order_by(InventoryItem.id.asc()).offset(skip).limit(limit).all()
    return [item.to_dict() for item in items]


def get_item_by_id(db: Session, item_id: int):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    return item.to_dict() if item else None


def get_item_by_code(db: Session, item_code: str):
    return db.query(InventoryItem).filter(InventoryItem.item_code == item_code).first()


def create_item(db: Session, item_in: InventoryItemCreate):
    # Check if item_code exists, make unique if needed or raise
    db_item = InventoryItem(
        item_code=item_in.item_code.strip().upper(),
        item_name=item_in.item_name.strip(),
        item_category=item_in.item_category.strip(),
        unit_of_measurement=item_in.unit_of_measurement.strip().upper(),
        available_quantity=float(item_in.available_quantity),
        minimum_stock_level=float(item_in.minimum_stock_level),
    )
    db.add(db_item)
    db.commit()
    db.refresh(db_item)
    return db_item.to_dict()


def delete_item(db: Session, item_id: int):
    item = db.query(InventoryItem).filter(InventoryItem.id == item_id).first()
    if item:
        db.delete(item)
        db.commit()
        return True
    return False


def get_categories(db: Session):
    results = db.query(InventoryItem.item_category).distinct().all()
    return [r[0] for r in results if r[0]]


def get_dashboard_stats(db: Session):
    items = db.query(InventoryItem).all()
    total_items = len(items)

    # Dynamic physical stock assessment:
    # If physical stock quantities have been entered/uploaded (> 0), compute real warehouse totals & low-stock alerts.
    # Otherwise, operate in Consumption-Driven alert mode using live AI forecasting trends.
    has_physical_stock = any((i.available_quantity or 0.0) > 0 for i in items)
    total_stock_value = round(sum(float(i.closing_value or 0.0) for i in items), 2)
    items_in_stock = sum(1 for i in items if (i.available_quantity or 0.0) > 0)
    out_of_stock_items = sum(
        1 for i in items if (i.minimum_stock_level or 0.0) > 0 and (i.available_quantity or 0.0) <= 0
    )
    stock_as_of = next((i.stock_as_of for i in items if i.stock_as_of), None)
    if has_physical_stock:
        stock_balance_status = "Active"
        total_stock = sum(float(i.available_quantity or 0.0) for i in items)
        low_stock_items = sum(
            1 for i in items
            if (i.minimum_stock_level or 0.0) > 0 and (i.available_quantity or 0.0) <= (i.minimum_stock_level or 0.0)
        )
    else:
        stock_balance_status = "Consumption-Driven"
        total_stock = 0.0
        latest_run = db.query(ForecastRun).order_by(ForecastRun.id.desc()).first()
        if latest_run:
            low_stock_items = (
                db.query(func.count(ItemForecast.id))
                .filter(
                    ItemForecast.run_id == latest_run.id,
                    ItemForecast.status != "insufficient_data",
                    ItemForecast.trend_direction == "increasing",
                )
                .scalar()
                or 0
            )
        else:
            low_stock_items = 0

    # Categories & plants count
    categories = {i.item_category for i in items if i.item_category}
    plants_count = db.query(func.count(func.distinct(ConsumptionTransaction.plant_name))).scalar() or 0

    # Check if historical consumption transactions exist
    tx_count = db.query(func.count(ConsumptionTransaction.id)).scalar() or 0
    if tx_count > 0:
        # Determine dominant unit by transaction volume
        unit_counts = (
            db.query(ConsumptionTransaction.unit_of_measurement, func.count(ConsumptionTransaction.id))
            .group_by(ConsumptionTransaction.unit_of_measurement)
            .order_by(func.count(ConsumptionTransaction.id).desc())
            .first()
        )
        dominant_unit = unit_counts[0] if unit_counts else "KGS"

        # Calculate exact time span in months (using day span / 30.4375 so 365 days = 12.0 months)
        dates = db.query(
            func.min(ConsumptionTransaction.transaction_date),
            func.max(ConsumptionTransaction.transaction_date)
        ).filter(ConsumptionTransaction.unit_of_measurement == dominant_unit).first()

        d_min, d_max = dates[0], dates[1]
        if d_min and d_max:
            months_span = max(1.0, ((d_max - d_min).days + 1) / 30.4375)
        else:
            months_span = 1.0

        total_qty_for_unit = (
            db.query(func.sum(ConsumptionTransaction.quantity))
            .filter(ConsumptionTransaction.unit_of_measurement == dominant_unit)
            .scalar() or 0.0
        )
        monthly_consumption = round(float(total_qty_for_unit) / months_span, 1)
        has_historical_data = True
        consumption_unit = dominant_unit
        demo_notice = (
            f"Live Production Ledger Active: {tx_count:,} consumption records, {total_items:,} store items "
            f"in {len(categories)} categories, {plants_count} plants"
            + (f" | Store stock as of {stock_as_of}" if stock_as_of else "")
            + "."
        )
    else:
        monthly_consumption = 0.0
        has_historical_data = False
        consumption_unit = "KGS"
        demo_notice = "System Ready: Upload your historical consumption Excel report to activate analytics and AI forecasting."
        stock_balance_status = "Awaiting Data"

    return {
        "total_items": total_items,
        "total_stock": round(total_stock, 2),
        "monthly_consumption": monthly_consumption,
        "low_stock_items": low_stock_items,
        "demo_notice": demo_notice,
        "categories_count": len(categories),
        "last_updated": datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC"),
        "has_historical_data": has_historical_data,
        "consumption_unit": consumption_unit,
        "stock_balance_status": stock_balance_status,
        "total_stock_value": total_stock_value,
        "items_in_stock": items_in_stock,
        "out_of_stock_items": out_of_stock_items,
        "stock_as_of": stock_as_of,
    }
