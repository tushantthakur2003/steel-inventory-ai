import json
from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from app.database import Base


class InventoryItem(Base):
    __tablename__ = "inventory_items"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    item_code = Column(String(50), unique=True, index=True, nullable=False)
    official_item_code = Column(String(50), nullable=True, index=True)
    item_name = Column(String(255), nullable=False, index=True)
    item_category = Column(String(100), nullable=False, index=True)
    unit_of_measurement = Column(String(20), nullable=False)
    available_quantity = Column(Float, nullable=False, default=0.0)
    minimum_stock_level = Column(Float, nullable=False, default=0.0)
    # Store stock sheet fields (exactly as provided in the ERP Store Stock Sheet)
    opening_quantity = Column(Float, nullable=True)
    closing_value = Column(Float, nullable=True)
    godown_breakdown = Column(Text, nullable=True)  # JSON list: [{"godown", "opening_qty", "closing_qty", "closing_value"}]
    stock_as_of = Column(String(30), nullable=True)
    avg_monthly_consumption = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        avail = float(self.available_quantity or 0.0)
        min_lvl = float(self.minimum_stock_level or 0.0)
        is_low = bool(min_lvl > 0 and avail <= min_lvl)
        if is_low and avail <= 0:
            status = "out_of_stock"
        elif is_low:
            status = "low"
        elif avail > 0:
            status = "adequate"
        else:
            status = "zero_no_demand"
        try:
            godowns = json.loads(self.godown_breakdown) if self.godown_breakdown else []
        except (ValueError, TypeError):
            godowns = []
        return {
            "id": self.id,
            "serial_number": f"STL-{self.id:04d}",
            "opening_quantity": self.opening_quantity,
            "closing_value": self.closing_value,
            "godown_breakdown": godowns,
            "stock_as_of": self.stock_as_of,
            "avg_monthly_consumption": self.avg_monthly_consumption,
            "item_code": self.item_code,
            "official_item_code": self.official_item_code or "",
            "item_name": self.item_name,
            "item_category": self.item_category,
            "unit_of_measurement": self.unit_of_measurement,
            "available_quantity": self.available_quantity,
            "minimum_stock_level": self.minimum_stock_level,
            "is_low_stock": is_low,
            "stock_status": status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class UploadedFile(Base):
    __tablename__ = "uploaded_files"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    stored_filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    file_hash = Column(String(64), index=True, nullable=False)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    total_rows = Column(Integer, default=0)
    imported_rows = Column(Integer, default=0)
    subtotal_rows = Column(Integer, default=0)
    duplicate_rows = Column(Integer, default=0)
    invalid_rows = Column(Integer, default=0)
    status = Column(String(50), default="uploaded")  # uploaded, previewed, imported

    transactions = relationship("ConsumptionTransaction", back_populates="file", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "stored_filename": self.stored_filename,
            "original_filename": self.original_filename,
            "file_size": self.file_size,
            "file_hash": self.file_hash,
            "uploaded_at": self.uploaded_at.isoformat() if self.uploaded_at else None,
            "total_rows": self.total_rows,
            "imported_rows": self.imported_rows,
            "subtotal_rows": self.subtotal_rows,
            "duplicate_rows": self.duplicate_rows,
            "invalid_rows": self.invalid_rows,
            "status": self.status,
        }


class ConsumptionTransaction(Base):
    __tablename__ = "consumption_transactions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    file_id = Column(Integer, ForeignKey("uploaded_files.id", ondelete="SET NULL"), nullable=True, index=True)
    transaction_hash = Column(String(64), unique=True, index=True, nullable=False)

    item_code = Column(String(50), index=True, nullable=True)
    item_name = Column(String(255), index=True, nullable=False)
    transaction_date = Column(DateTime, index=True, nullable=False)
    quantity = Column(Float, nullable=False)
    unit_of_measurement = Column(String(20), index=True, nullable=False)
    plant_name = Column(String(100), index=True, nullable=True)
    cost_centre = Column(String(100), index=True, nullable=True)
    cost_centre_name = Column(String(200), index=True, nullable=True)
    voucher_number = Column(String(100), index=True, nullable=True)
    godown = Column(String(100), index=True, nullable=True)
    stock_type = Column(String(50), nullable=True)
    rate = Column(Float, nullable=True)
    value = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    file = relationship("UploadedFile", back_populates="transactions")

    def to_dict(self):
        return {
            "id": self.id,
            "file_id": self.file_id,
            "transaction_hash": self.transaction_hash,
            "item_code": self.item_code or "",
            "item_name": self.item_name,
            "transaction_date": self.transaction_date.strftime("%Y-%m-%d") if self.transaction_date else None,
            "quantity": self.quantity,
            "unit_of_measurement": self.unit_of_measurement,
            "plant_name": self.plant_name or "",
            "cost_centre": self.cost_centre or "",
            "cost_centre_name": self.cost_centre_name or "",
            "voucher_number": self.voucher_number or "",
            "godown": self.godown or "",
            "stock_type": self.stock_type or "",
            "rate": self.rate,
            "value": self.value,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ForecastRun(Base):
    __tablename__ = "forecast_runs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    run_timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    trigger_source = Column(String(50), default="manual")  # manual, auto_import, system_init
    total_items_analysed = Column(Integer, default=0)
    reliable_items_count = Column(Integer, default=0)
    increasing_items_count = Column(Integer, default=0)
    decreasing_items_count = Column(Integer, default=0)
    intermittent_items_count = Column(Integer, default=0)

    items = relationship("ItemForecast", back_populates="run", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "run_timestamp": self.run_timestamp.isoformat() if self.run_timestamp else None,
            "trigger_source": self.trigger_source,
            "total_items_analysed": self.total_items_analysed,
            "reliable_items_count": self.reliable_items_count,
            "increasing_items_count": self.increasing_items_count,
            "decreasing_items_count": self.decreasing_items_count,
            "intermittent_items_count": self.intermittent_items_count,
        }


class ItemForecast(Base):
    __tablename__ = "item_forecasts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    run_id = Column(Integer, ForeignKey("forecast_runs.id", ondelete="CASCADE"), index=True)
    item_name = Column(String(255), index=True, nullable=False)
    item_code = Column(String(50), index=True, nullable=True)
    unit_of_measurement = Column(String(20), index=True, nullable=False)
    plant_name = Column(String(100), default="All", index=True)
    status = Column(String(50), default="reliable")  # reliable, caution, insufficient_data
    selected_model = Column(String(100), nullable=True)
    trend_direction = Column(String(50), default="stable")  # increasing, decreasing, stable, intermittent
    demand_pattern = Column(String(50), default="smooth")  # smooth, intermittent, erratic, lumpy
    historical_avg_monthly = Column(Float, default=0.0)
    historical_total_quantity = Column(Float, default=0.0)
    historical_months_count = Column(Integer, default=0)
    validation_wape = Column(Float, nullable=True)
    validation_mae = Column(Float, nullable=True)
    validation_rmse = Column(Float, nullable=True)
    validation_period_desc = Column(String(255), nullable=True)
    forecast_m1 = Column(Float, default=0.0)
    forecast_m3 = Column(Float, default=0.0)
    forecast_m6 = Column(Float, default=0.0)
    uncertainty_m1_lower = Column(Float, default=0.0)
    uncertainty_m1_upper = Column(Float, default=0.0)
    uncertainty_m3_lower = Column(Float, default=0.0)
    uncertainty_m3_upper = Column(Float, default=0.0)
    uncertainty_m6_lower = Column(Float, default=0.0)
    uncertainty_m6_upper = Column(Float, default=0.0)
    monthly_history_json = Column(Text, nullable=True)
    forecast_timeline_json = Column(Text, nullable=True)
    candidate_models_json = Column(Text, nullable=True)
    outlier_months_json = Column(Text, nullable=True)
    warning_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    run = relationship("ForecastRun", back_populates="items")

    def to_dict(self):
        import json
        return {
            "id": self.id,
            "run_id": self.run_id,
            "item_name": self.item_name,
            "item_code": self.item_code or "",
            "unit_of_measurement": self.unit_of_measurement,
            "plant_name": self.plant_name or "All",
            "status": self.status,
            "selected_model": self.selected_model,
            "trend_direction": self.trend_direction,
            "demand_pattern": self.demand_pattern,
            "historical_avg_monthly": round(self.historical_avg_monthly, 2) if self.historical_avg_monthly is not None else 0.0,
            "historical_total_quantity": round(self.historical_total_quantity, 2) if self.historical_total_quantity is not None else 0.0,
            "historical_months_count": self.historical_months_count,
            "validation_wape": round(self.validation_wape, 2) if self.validation_wape is not None else None,
            "validation_mae": round(self.validation_mae, 2) if self.validation_mae is not None else None,
            "validation_rmse": round(self.validation_rmse, 2) if self.validation_rmse is not None else None,
            "validation_period_desc": self.validation_period_desc,
            "forecast_m1": round(self.forecast_m1, 2) if self.forecast_m1 is not None else 0.0,
            "forecast_m3": round(self.forecast_m3, 2) if self.forecast_m3 is not None else 0.0,
            "forecast_m6": round(self.forecast_m6, 2) if self.forecast_m6 is not None else 0.0,
            "uncertainty_m1": {
                "lower": round(self.uncertainty_m1_lower, 2) if self.uncertainty_m1_lower is not None else 0.0,
                "upper": round(self.uncertainty_m1_upper, 2) if self.uncertainty_m1_upper is not None else 0.0,
            },
            "uncertainty_m3": {
                "lower": round(self.uncertainty_m3_lower, 2) if self.uncertainty_m3_lower is not None else 0.0,
                "upper": round(self.uncertainty_m3_upper, 2) if self.uncertainty_m3_upper is not None else 0.0,
            },
            "uncertainty_m6": {
                "lower": round(self.uncertainty_m6_lower, 2) if self.uncertainty_m6_lower is not None else 0.0,
                "upper": round(self.uncertainty_m6_upper, 2) if self.uncertainty_m6_upper is not None else 0.0,
            },
            "monthly_history": json.loads(self.monthly_history_json) if self.monthly_history_json else [],
            "forecast_timeline": json.loads(self.forecast_timeline_json) if self.forecast_timeline_json else [],
            "candidate_models": json.loads(self.candidate_models_json) if self.candidate_models_json else [],
            "outlier_months": json.loads(self.outlier_months_json) if self.outlier_months_json else [],
            "warning_notes": self.warning_notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False, default="viewer")  # admin, manager, viewer
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login_at = Column(DateTime, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "email": self.email,
            "full_name": self.full_name,
            "role": self.role,
            "is_active": bool(self.is_active),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "last_login_at": self.last_login_at.isoformat() if self.last_login_at else None,
        }
