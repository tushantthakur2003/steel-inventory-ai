from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


# ==========================================
# Phase 1: Inventory Schemas (Preserved)
# ==========================================

class InventoryItemBase(BaseModel):
    item_code: str = Field(..., description="Unique steel item code (e.g. STL-RB-012 or JAG-0001)")
    official_item_code: Optional[str] = Field(None, description="Official company ERP / SAP code if mapped")
    item_name: str = Field(..., description="Full descriptive name of the item")
    item_category: str = Field(..., description="Category (e.g. Rebars, Structural Steel, Flat Products, Spares)")
    unit_of_measurement: str = Field(..., description="Unit of measurement (MT, KG, PCS, MTR, LITRE, NOS)")
    available_quantity: float = Field(..., ge=0, description="Current physical quantity in stock")
    minimum_stock_level: float = Field(..., ge=0, description="Threshold minimum stock before low stock warning")


class InventoryItemCreate(InventoryItemBase):
    pass


class InventoryItemUpdate(BaseModel):
    item_code: Optional[str] = None
    item_name: Optional[str] = None
    item_category: Optional[str] = None
    unit_of_measurement: Optional[str] = None
    available_quantity: Optional[float] = Field(None, ge=0)
    minimum_stock_level: Optional[float] = Field(None, ge=0)


class InventoryItemResponse(InventoryItemBase):
    id: int
    serial_number: str
    is_low_stock: bool
    stock_status: Optional[str] = None
    opening_quantity: Optional[float] = None
    closing_value: Optional[float] = None
    godown_breakdown: Optional[list] = None
    stock_as_of: Optional[str] = None
    avg_monthly_consumption: Optional[float] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None

    class Config:
        from_attributes = True


class DashboardStatsResponse(BaseModel):
    total_items: int
    total_stock: float
    monthly_consumption: float
    low_stock_items: int
    demo_notice: str
    categories_count: int
    last_updated: str
    has_historical_data: Optional[bool] = False
    consumption_unit: Optional[str] = "MT"
    stock_balance_status: Optional[str] = "Stock Balance Not Available"
    total_stock_value: Optional[float] = 0.0
    items_in_stock: Optional[int] = 0
    out_of_stock_items: Optional[int] = 0
    stock_as_of: Optional[str] = None


# ==========================================
# Phase 2: Historical Data & Analytics Schemas
# ==========================================

class FileUploadResponse(BaseModel):
    file_id: int
    filename: str
    original_filename: str
    file_size: int
    file_columns: List[str]
    suggested_mapping: Dict[str, Optional[str]]
    sample_preview_rows: List[Dict[str, Any]]
    total_rows: int


class ColumnMappingRequest(BaseModel):
    file_id: int
    column_mapping: Dict[str, Optional[str]]


class ValidationStats(BaseModel):
    total_rows: int
    valid_rows: int
    subtotal_rows: int
    duplicate_in_file_rows: int
    duplicate_in_db_rows: int
    invalid_rows: int


class ParsePreviewResponse(BaseModel):
    file_id: int
    file_columns: List[str]
    effective_mapping: Dict[str, Optional[str]]
    sample_preview_rows: List[Dict[str, Any]]
    stats: ValidationStats
    sample_errors: List[str]
    can_import: bool


class ImportConfirmRequest(BaseModel):
    file_id: int
    column_mapping: Optional[Dict[str, Optional[str]]] = None


class ImportConfirmResponse(BaseModel):
    success: bool
    file_id: int
    imported_rows: int
    stats: ValidationStats
    message: str


class UploadedFileSummary(BaseModel):
    id: int
    original_filename: str
    file_size: int
    uploaded_at: Optional[str] = None
    total_rows: int
    imported_rows: int
    subtotal_rows: int
    duplicate_rows: int
    invalid_rows: int
    status: str


class ConsumptionTransactionResponse(BaseModel):
    id: int
    item_code: Optional[str] = None
    item_name: str
    transaction_date: str
    quantity: float
    unit_of_measurement: str
    plant_name: Optional[str] = None
    cost_centre: Optional[str] = None
    cost_centre_name: Optional[str] = None
    voucher_number: Optional[str] = None
    godown: Optional[str] = None
    stock_type: Optional[str] = None
    rate: Optional[float] = None
    value: Optional[float] = None


# ==========================================
# Phase 3 (Production): Auth & User Schemas
# ==========================================

class AuthSetupRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: Optional[str] = None
    last_login_at: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UserCreateRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="viewer", pattern="^(admin|manager|viewer)$")


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    role: Optional[str] = Field(None, pattern="^(admin|manager|viewer)$")
    is_active: Optional[bool] = None
    password: Optional[str] = Field(None, min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)
