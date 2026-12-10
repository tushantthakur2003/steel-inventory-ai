import os
import io
import shutil
import hashlib
from datetime import datetime
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, Query, UploadFile, File, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from app.config import (
    APP_ENV,
    IS_PRODUCTION,
    CORS_ORIGINS,
    ALLOW_DEMO_RESET,
    DB_ENGINE_NAME,
)
from app.database import engine, Base, get_db, SessionLocal
from app.models import InventoryItem, UploadedFile, ConsumptionTransaction, User
from app.schemas import (
    InventoryItemCreate,
    InventoryItemResponse,
    DashboardStatsResponse,
    FileUploadResponse,
    ColumnMappingRequest,
    ParsePreviewResponse,
    ImportConfirmRequest,
    ImportConfirmResponse,
    UploadedFileSummary,
    AuthSetupRequest,
    LoginRequest,
    UserResponse,
    TokenResponse,
    UserCreateRequest,
    UserUpdateRequest,
    ChangePasswordRequest,
)
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    get_current_user_for_export,
    require_roles,
    bootstrap_admin_if_configured,
)
from app import crud
from app.seed_data import seed_database_if_empty, SEED_ITEMS
from app import excel_service, analytics_service, forecasting_service, stock_service

UPLOAD_DIR = excel_service.UPLOAD_DIR


def _ensure_inventory_stock_columns():
    """Lightweight migration: add store stock sheet columns to existing inventory_items tables."""
    from sqlalchemy import inspect, text
    new_cols = {
        "opening_quantity": "FLOAT",
        "closing_value": "FLOAT",
        "godown_breakdown": "TEXT",
        "stock_as_of": "VARCHAR(30)",
        "avg_monthly_consumption": "FLOAT",
    }
    existing = {c["name"] for c in inspect(engine).get_columns("inventory_items")}
    with engine.begin() as conn:
        for col, ddl in new_cols.items():
            if col not in existing:
                conn.execute(text(f"ALTER TABLE inventory_items ADD COLUMN {col} {ddl}"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create DB tables (including users)
    Base.metadata.create_all(bind=engine)
    _ensure_inventory_stock_columns()
    db = SessionLocal()
    try:
        # Bootstrap initial admin if DEFAULT_ADMIN_* env vars are configured
        bootstrap_admin_if_configured(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Steel Inventory AI - API",
    description="Enterprise steel inventory, historical consumption analytics, and AI forecasting platform",
    version="3.0.0",
    lifespan=lifespan,
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
)

# Enable CORS for configured frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


# =====================================================================
# Phase 3 (Production): Authentication & User Management Endpoints
# =====================================================================

@app.get("/api/auth/status")
def auth_status(db: Session = Depends(get_db)):
    """Public status endpoint for frontend login vs initial admin setup."""
    user_count = db.query(User).count()
    return {
        "needs_setup": user_count == 0,
        "app_env": APP_ENV,
        "allow_demo_reset": ALLOW_DEMO_RESET,
        "db_engine": DB_ENGINE_NAME,
    }


@app.post("/api/auth/setup", response_model=TokenResponse, status_code=201)
def initial_admin_setup(req: AuthSetupRequest, db: Session = Depends(get_db)):
    """One-time setup to create the first Admin account when no users exist."""
    if db.query(User).count() > 0:
        raise HTTPException(
            status_code=403,
            detail="Initial setup already completed. Please sign in with your account.",
        )

    email = req.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    admin = User(
        email=email,
        full_name=req.full_name.strip(),
        hashed_password=hash_password(req.password),
        role="admin",
        is_active=True,
        last_login_at=datetime.utcnow(),
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)

    token = create_access_token(admin)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": admin.to_dict(),
    }


@app.post("/api/auth/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    """Authenticate user with email and password and return JWT bearer token."""
    email = req.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(req.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account has been deactivated. Contact an administrator.")

    user.last_login_at = datetime.utcnow()
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user.to_dict(),
    }


@app.get("/api/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    """Return the currently authenticated user profile."""
    return current_user.to_dict()


@app.post("/api/auth/change-password")
def change_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow an authenticated user to change their own password."""
    if not verify_password(req.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    current_user.hashed_password = hash_password(req.new_password)
    db.commit()
    return {"message": "Password updated successfully."}


@app.get("/api/auth/users", response_model=list[UserResponse])
def list_users(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    """Admin-only: list all registered users."""
    users = db.query(User).order_by(User.id.asc()).all()
    return [u.to_dict() for u in users]


@app.post("/api/auth/users", response_model=UserResponse, status_code=201)
def create_user(
    req: UserCreateRequest,
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    """Admin-only: create a new company user with assigned role."""
    email = req.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail=f"User with email '{email}' already exists.")

    new_user = User(
        email=email,
        full_name=req.full_name.strip(),
        hashed_password=hash_password(req.password),
        role=req.role,
        is_active=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user.to_dict()


@app.patch("/api/auth/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    req: UserUpdateRequest,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    """Admin-only: update a user's name, role, active status, or reset password."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    # Prevent demoting or deactivating the last active admin
    if target.role == "admin" and target.is_active:
        will_lose_admin = (req.role is not None and req.role != "admin") or (req.is_active is False)
        if will_lose_admin:
            active_admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
            if active_admins <= 1:
                raise HTTPException(
                    status_code=400,
                    detail="Cannot deactivate or demote the last active administrator.",
                )

    if req.full_name is not None:
        target.full_name = req.full_name.strip()
    if req.role is not None:
        target.role = req.role
    if req.is_active is not None:
        target.is_active = req.is_active
    if req.password is not None:
        target.hashed_password = hash_password(req.password)

    db.commit()
    db.refresh(target)
    return target.to_dict()


@app.delete("/api/auth/users/{user_id}")
def delete_user(
    user_id: int,
    admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    """Admin-only: delete a user account."""
    if admin.id == user_id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account.")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    if target.role == "admin" and target.is_active:
        active_admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        if active_admins <= 1:
            raise HTTPException(status_code=400, detail="Cannot delete the last active administrator.")

    db.delete(target)
    db.commit()
    return {"message": "User deleted successfully.", "id": user_id}


# =====================================================================
# Phase 1: Endpoints (Protected with Auth & RBAC)
# =====================================================================

@app.get("/api/health")
def health_check():
    from app.database import DB_PATH
    payload = {
        "status": "healthy",
        "service": "Steel Inventory AI Backend",
        "version": "3.0.0",
        "app_env": APP_ENV,
        "db_engine": DB_ENGINE_NAME,
        "allow_demo_reset": ALLOW_DEMO_RESET,
    }
    if not IS_PRODUCTION:
        payload["database_file"] = os.path.basename(DB_PATH)
    return payload


@app.get("/api/dashboard", response_model=DashboardStatsResponse)
def get_dashboard(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns top-level KPIs: Total Items, Total Stock, Monthly Consumption, Low Stock Items."""
    stats = crud.get_dashboard_stats(db)
    return stats


@app.get("/api/inventory", response_model=list[InventoryItemResponse])
def list_inventory(
    skip: int = Query(0, ge=0),
    limit: int = Query(20000, ge=1, le=50000),
    search: str = Query(None, description="Search term for name, code or category"),
    category: str = Query(None, description="Filter by category"),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Returns list of steel inventory items with calculated fields."""
    return crud.get_items(db, skip=skip, limit=limit, search=search, category=category)


@app.post("/api/inventory", response_model=InventoryItemResponse, status_code=201)
def add_inventory_item(
    item: InventoryItemCreate,
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    """Add a new steel inventory item into the database."""
    existing = crud.get_item_by_code(db, item.item_code.strip().upper())
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"An item with code '{item.item_code.strip().upper()}' already exists."
        )
    return crud.create_item(db, item)


@app.post("/api/inventory/import-stock-sheet")
def import_store_stock_sheet(
    file: UploadFile = File(...),
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    """Upload the ERP Store Stock Sheet to rebuild the Inventory Master with real closing balances."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".xlsx", ".xlsm", ".xls"):
        raise HTTPException(status_code=400, detail="Please upload the stock sheet as an Excel file (.xlsx).")
    stamp = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    safe_name = f"stock_sheet_{stamp}{ext}"
    dest = os.path.join(UPLOAD_DIR, safe_name)
    with open(dest, "wb") as out:
        shutil.copyfileobj(file.file, out)
    try:
        result = stock_service.import_stock_sheet(db, dest)
    except ValueError as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    # Refresh AI forecasts so alerts reflect the new stock registry
    try:
        forecasting_service.generate_and_store_all_forecasts(db, trigger_source="stock_sheet_import")
    except Exception:
        db.rollback()
    result["original_filename"] = file.filename
    return result


@app.get("/api/inventory/{item_id}", response_model=InventoryItemResponse)
def get_inventory_item(
    item_id: int,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = crud.get_item_by_id(db, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    return item


@app.delete("/api/inventory/{item_id}")
def delete_inventory_item(
    item_id: int,
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    success = crud.delete_item(db, item_id)
    if not success:
        raise HTTPException(status_code=404, detail="Item not found")
    return {"message": "Item deleted successfully", "id": item_id}


@app.get("/api/categories")
def get_categories(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    categories = crud.get_categories(db)
    return {"categories": categories}


@app.post("/api/reset-demo")
def reset_demo_data(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    """Utility endpoint to re-seed Phase 1 demo data (disabled in production)."""
    if not ALLOW_DEMO_RESET:
        raise HTTPException(
            status_code=403,
            detail="Demo reset is disabled in production mode to protect live company data.",
        )
    db.query(InventoryItem).delete()
    for item_data in SEED_ITEMS:
        item = InventoryItem(**item_data)
        db.add(item)
    db.commit()
    return {"message": "Demo data reset successfully", "count": len(SEED_ITEMS)}


# =====================================================================
# Phase 2: Historical Excel Upload & Column Mapping Endpoints
# =====================================================================

@app.post("/api/historical/upload", response_model=FileUploadResponse)
async def upload_historical_file(
    file: UploadFile = File(...),
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db)
):
    """Upload Excel (.xlsx, .xls) or CSV file, save securely, detect columns, and return preview."""
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in [".xlsx", ".xls", ".csv", ".xlsm"]:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed formats: .xlsx, .xls, .csv"
        )

    # Read content to compute hash and preserve file
    contents = await file.read()
    file_size = len(contents)
    file_hash = hashlib.sha256(contents).hexdigest()

    # Create safe unique stored filename
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    safe_basename = "".join(c for c in file.filename if c.isalnum() or c in (".", "_", "-"))
    stored_filename = f"{timestamp}_{safe_basename}"
    stored_path = os.path.join(UPLOAD_DIR, stored_filename)

    with open(stored_path, "wb") as f:
        f.write(contents)

    # Record in database
    uploaded_record = UploadedFile(
        stored_filename=stored_filename,
        original_filename=file.filename,
        file_size=file_size,
        file_hash=file_hash,
        status="uploaded"
    )
    db.add(uploaded_record)
    db.commit()
    db.refresh(uploaded_record)

    # Parse initial preview & auto-detect columns
    try:
        preview_data = excel_service.preview_and_validate_file(
            file_path=stored_path,
            db=db
        )
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Error reading file '{file.filename}': {str(e)}"
        )

    return {
        "file_id": uploaded_record.id,
        "filename": stored_filename,
        "original_filename": file.filename,
        "file_size": file_size,
        "file_columns": preview_data["file_columns"],
        "suggested_mapping": preview_data["auto_mapping"],
        "sample_preview_rows": preview_data["sample_preview_rows"],
        "total_rows": preview_data["stats"]["total_rows"],
    }


@app.post("/api/historical/preview", response_model=ParsePreviewResponse)
def preview_column_mapping(
    req: ColumnMappingRequest,
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db)
):
    """Re-validate file using the user-specified or edited column mapping."""
    file_record = db.query(UploadedFile).filter(UploadedFile.id == req.file_id).first()
    if not file_record:
        raise HTTPException(status_code=404, detail="Uploaded file record not found")

    file_path = os.path.join(UPLOAD_DIR, file_record.stored_filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Physical file not found in storage")

    try:
        preview_data = excel_service.preview_and_validate_file(
            file_path=file_path,
            column_mapping=req.column_mapping,
            db=db
        )
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Validation failed: {str(e)}")

    return {
        "file_id": file_record.id,
        "file_columns": preview_data["file_columns"],
        "effective_mapping": preview_data["effective_mapping"],
        "sample_preview_rows": preview_data["sample_preview_rows"],
        "stats": preview_data["stats"],
        "sample_errors": preview_data["sample_errors"],
        "can_import": preview_data["can_import"],
    }


@app.post("/api/historical/confirm-import", response_model=ImportConfirmResponse)
def confirm_historical_import(
    req: ImportConfirmRequest,
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db)
):
    """Execute final import of validated transactions into SQLite database."""
    file_record = db.query(UploadedFile).filter(UploadedFile.id == req.file_id).first()
    if not file_record:
        raise HTTPException(status_code=404, detail="Uploaded file record not found")

    file_path = os.path.join(UPLOAD_DIR, file_record.stored_filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Physical file not found in storage")

    preview_data = excel_service.preview_and_validate_file(
        file_path=file_path,
        column_mapping=req.column_mapping,
        db=db
    )

    valid_records = preview_data["valid_records"]
    stats = preview_data["stats"]

    if not valid_records:
        if stats.get("duplicate_in_db_rows", 0) > 0 or stats.get("duplicate_in_file_rows", 0) > 0:
            return {
                "success": True,
                "file_id": file_record.id,
                "imported_rows": 0,
                "stats": stats,
                "message": "All transactions in this file already exist in the database (0 new records added to prevent duplication)."
            }
        raise HTTPException(
            status_code=400,
            detail="No valid records available to import. Please check column mapping and file content."
        )

    imported_count = excel_service.execute_import(
        db=db,
        uploaded_file_id=file_record.id,
        valid_records=valid_records,
        stats=stats
    )

    # Automatically refresh AI forecasts when new transactions are imported
    if imported_count > 0:
        try:
            forecasting_service.generate_and_store_all_forecasts(db, trigger_source="auto_import")
        except Exception as e:
            print(f"Warning: Auto-refresh of forecasts after import failed: {e}")

    return {
        "success": True,
        "file_id": file_record.id,
        "imported_rows": imported_count,
        "stats": stats,
        "message": f"Successfully imported {imported_count} consumption transactions into SQLite database."
    }


@app.get("/api/historical/files", response_model=list[UploadedFileSummary])
def list_uploaded_files(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List historical file upload logs with row counts and status."""
    files = db.query(UploadedFile).order_by(UploadedFile.id.desc()).all()
    return [
        {
            "id": f.id,
            "original_filename": f.original_filename,
            "file_size": f.file_size,
            "uploaded_at": f.uploaded_at.strftime("%Y-%m-%d %H:%M:%S") if f.uploaded_at else "",
            "total_rows": f.total_rows,
            "imported_rows": f.imported_rows,
            "subtotal_rows": f.subtotal_rows,
            "duplicate_rows": f.duplicate_rows,
            "invalid_rows": f.invalid_rows,
            "status": f.status,
        }
        for f in files
    ]


@app.delete("/api/historical/files/{file_id}")
def delete_uploaded_file(
    file_id: int,
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    """Delete an uploaded file record and its associated imported transactions."""
    file_record = db.query(UploadedFile).filter(UploadedFile.id == file_id).first()
    if not file_record:
        raise HTTPException(status_code=404, detail="File record not found")

    # Delete transactions associated with this file
    db.query(ConsumptionTransaction).filter(ConsumptionTransaction.file_id == file_id).delete()
    
    # Remove physical file if present
    file_path = os.path.join(UPLOAD_DIR, file_record.stored_filename)
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception:
            pass

    db.delete(file_record)
    db.commit()
    return {"message": "File and associated transactions deleted successfully", "id": file_id}


# =====================================================================
# Phase 2: Consumption Analytics & Excel Export Endpoints
# =====================================================================

@app.get("/api/analytics/filters")
def get_analytics_filter_options(
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return available filter options: distinct units, plants, cost centres, date range."""
    return analytics_service.get_available_filters(db)


@app.get("/api/analytics/dashboard")
def get_analytics_dashboard(
    unit: Optional[str] = Query(None, description="Unit of measurement filter"),
    plant: Optional[str] = Query(None, description="Plant filter"),
    cost_centre: Optional[str] = Query(None, description="Cost centre filter"),
    date_from: Optional[str] = Query(None, description="Start date YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date YYYY-MM-DD"),
    search: Optional[str] = Query(None, description="Search item name or code"),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Return comprehensive consumption analytics data strictly segregated by unit."""
    return analytics_service.compute_consumption_analytics(
        db=db,
        unit_filter=unit,
        plant_filter=plant,
        cost_centre_filter=cost_centre,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )


@app.get("/api/consumption/transactions")
def list_consumption_transactions(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    plant: Optional[str] = Query(None),
    cost_centre: Optional[str] = Query(None),
    unit: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Retrieve paginated consumption transaction records with plant, cost centre, and date filters."""
    return analytics_service.get_consumption_transactions(
        db=db,
        skip=skip,
        limit=limit,
        plant=plant,
        cost_centre=cost_centre,
        unit=unit,
        search=search,
        date_from=date_from,
        date_to=date_to,
    )


@app.get("/api/analytics/export")
def export_analytics_excel(
    unit: Optional[str] = Query(None),
    plant: Optional[str] = Query(None),
    cost_centre: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    _user: User = Depends(get_current_user_for_export),
    db: Session = Depends(get_db)
):
    """Generate and stream a multi-sheet Excel workbook of consumption analysis."""
    excel_stream = analytics_service.generate_excel_export(
        db=db,
        unit_filter=unit,
        plant_filter=plant,
        cost_centre_filter=cost_centre,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )

    filename = f"Steel_Consumption_Analysis_{datetime.utcnow().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@app.get("/api/analytics/export/csv")
def export_analytics_csv(
    report_type: str = Query("summary", description="summary, monthly, plants, or transactions"),
    unit: Optional[str] = Query(None),
    plant: Optional[str] = Query(None),
    cost_centre: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    _user: User = Depends(get_current_user_for_export),
    db: Session = Depends(get_db)
):
    """Generate and stream a CSV export of consumption reports."""
    csv_text = analytics_service.generate_csv_export(
        db=db,
        report_type=report_type,
        unit_filter=unit,
        plant_filter=plant,
        cost_centre_filter=cost_centre,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )

    filename = f"Steel_Consumption_{report_type}_{datetime.utcnow().strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        io.BytesIO(csv_text.encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@app.get("/api/analytics/export/pdf")
def export_analytics_pdf(
    unit: Optional[str] = Query(None),
    plant: Optional[str] = Query(None),
    cost_centre: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    _user: User = Depends(get_current_user_for_export),
    db: Session = Depends(get_db)
):
    """Generate and stream an official PDF audit report of consumption analysis."""
    pdf_stream = analytics_service.generate_pdf_export(
        db=db,
        unit_filter=unit,
        plant_filter=plant,
        cost_centre_filter=cost_centre,
        date_from=date_from,
        date_to=date_to,
        search=search,
    )

    filename = f"Steel_Consumption_Report_{datetime.utcnow().strftime('%Y%m%d')}.pdf"
    return StreamingResponse(
        pdf_stream,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@app.post("/api/historical/seed-demo-history")
def seed_demo_historical_data(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    """Seed comprehensive sample historical company consumption data (disabled in production)."""
    if not ALLOW_DEMO_RESET:
        raise HTTPException(
            status_code=403,
            detail="Demo historical seeding is disabled in production mode.",
        )
    from create_test_datasets import generate_main_historical_excel
    excel_path = generate_main_historical_excel()
    
    # Check if already imported
    existing_count = db.query(ConsumptionTransaction).count()
    if existing_count > 0:
        return {"message": f"Historical data already contains {existing_count} transactions.", "count": existing_count}

    with open(excel_path, "rb") as f:
        contents = f.read()
    
    file_size = len(contents)
    file_hash = hashlib.sha256(contents).hexdigest()
    stored_filename = "demo_seed_Steel_Consumption_Historical_2025_2026.xlsx"
    stored_path = os.path.join(UPLOAD_DIR, stored_filename)
    with open(stored_path, "wb") as f:
        f.write(contents)

    uploaded_record = UploadedFile(
        stored_filename=stored_filename,
        original_filename="Sample_Steel_Consumption_Historical_2025_2026.xlsx",
        file_size=file_size,
        file_hash=file_hash,
        status="uploaded"
    )
    db.add(uploaded_record)
    db.commit()
    db.refresh(uploaded_record)

    preview_data = excel_service.preview_and_validate_file(file_path=stored_path, db=db)
    imported = excel_service.execute_import(
        db=db,
        uploaded_file_id=uploaded_record.id,
        valid_records=preview_data["valid_records"],
        stats=preview_data["stats"]
    )

    if imported > 0:
        try:
            forecasting_service.generate_and_store_all_forecasts(db, trigger_source="auto_import_demo")
        except Exception as e:
            print(f"Warning: Auto-refresh of forecasts after demo seed failed: {e}")

    return {
        "message": f"Successfully loaded {imported} demo historical company transactions across 2025-2026.",
        "imported_rows": imported,
        "is_demo_data": True
    }


# =====================================================================
# Phase 3: AI Consumption Forecasting Endpoints
# =====================================================================

@app.get("/api/forecasting/dashboard")
def get_forecasting_dashboard(
    unit: str = Query("All", description="Active Unit: All, MT, KG, PCS"),
    plant: str = Query("All", description="Plant / Yard filter"),
    horizon: int = Query(3, description="Forecast horizon in months: 1, 3, or 6"),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns AI forecasting dashboard metrics, top items ranked by predicted future consumption,
    aggregate timeline chart with historical actuals vs forecast and 80% prediction uncertainty bands.
    """
    if horizon not in [1, 3, 6]:
        horizon = 3
    return forecasting_service.get_forecasting_dashboard_data(
        db=db,
        unit_filter=unit,
        plant_filter=plant,
        horizon=horizon
    )


@app.get("/api/forecasting/item/{item_name}")
def get_item_forecast(
    item_name: str,
    unit: Optional[str] = Query(None),
    plant: Optional[str] = Query(None),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns detailed individual item forecasting analysis:
    - Monthly consumption history and outlier detection
    - Candidate model tournament leaderboard with MAE, RMSE, WAPE
    - Champion model selection rationale
    - 1, 3, 6 month forecast breakdowns
    - 80% and 95% prediction uncertainty intervals
    - Data quality and volatility warnings
    """
    result = forecasting_service.compute_item_forecast(
        db=db,
        item_name=item_name,
        unit=unit,
        plant=plant
    )
    return result


@app.post("/api/forecasting/refresh")
def refresh_all_forecasts(
    _user: User = Depends(require_roles("admin", "manager")),
    db: Session = Depends(get_db),
):
    """
    Triggers a fresh machine learning backtesting and forecasting run
    across all steel inventory items, saving the new run in SQLite.
    """
    run = forecasting_service.generate_and_store_all_forecasts(db, trigger_source="manual")
    return {
        "success": True,
        "message": f"Forecasts successfully refreshed. Analyzed {run.total_items_analysed} items.",
        "run": run.to_dict(),
    }


@app.get("/api/forecasting/export/excel")
def export_forecasting_excel(
    unit: str = Query("All"),
    plant: str = Query("All"),
    horizon: int = Query(3),
    _user: User = Depends(get_current_user_for_export),
    db: Session = Depends(get_db)
):
    """
    Generates and streams a professional multi-sheet Excel report of AI forecasting
    including summary rankings, champion models, accuracy metrics, and monthly projections.
    """
    excel_stream = forecasting_service.generate_forecasting_excel_export(
        db=db,
        unit_filter=unit,
        plant_filter=plant,
        horizon=horizon
    )
    filename = f"Steel_Inventory_AI_Forecast_{datetime.utcnow().strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


# =====================================================================
# Phase 4 (Cloud Production): Serve Compiled React SPA from FastAPI
# =====================================================================

_DEFAULT_STATIC_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist")
)
STATIC_DIR = os.path.abspath(os.getenv("STATIC_DIR", "").strip() or _DEFAULT_STATIC_DIR)

if os.path.isdir(STATIC_DIR) and os.path.isfile(os.path.join(STATIC_DIR, "index.html")):
    _assets_dir = os.path.join(STATIC_DIR, "assets")
    if os.path.isdir(_assets_dir):
        app.mount("/assets", StaticFiles(directory=_assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        # Never swallow unknown API routes
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found")

        candidate = os.path.realpath(os.path.join(STATIC_DIR, full_path))
        if candidate.startswith(os.path.realpath(STATIC_DIR) + os.sep) and os.path.isfile(candidate):
            return FileResponse(candidate)

        return FileResponse(os.path.join(STATIC_DIR, "index.html"))

