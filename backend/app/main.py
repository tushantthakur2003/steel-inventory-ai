import os
import io
import shutil
import hashlib
from datetime import datetime
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import engine, Base, get_db, SessionLocal
from app.models import InventoryItem, UploadedFile, ConsumptionTransaction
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
)
from app import crud
from app.seed_data import seed_database_if_empty, SEED_ITEMS
from app import excel_service, analytics_service, forecasting_service

UPLOAD_DIR = excel_service.UPLOAD_DIR


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create DB tables
    Base.metadata.create_all(bind=engine)
    # Seed sample steel inventory data if empty
    db = SessionLocal()
    try:
        seed_database_if_empty(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Steel Inventory AI - API",
    description="Backend foundation and Phase 2 historical consumption analysis platform",
    version="2.0.0",
    lifespan=lifespan,
)

# Enable CORS for frontend Vite dev server & production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================================================
# Phase 1: Endpoints (Preserved 100%)
# =====================================================================

@app.get("/api/health")
def health_check():
    from app.database import DB_PATH
    return {
        "status": "healthy",
        "service": "Steel Inventory AI Backend",
        "version": "2.0.0",
        "database_file": os.path.basename(DB_PATH),
        "database_path": DB_PATH,
        "phase": "Phase 2: Historical Excel & Consumption Analysis Active"
    }


@app.get("/api/dashboard", response_model=DashboardStatsResponse)
def get_dashboard(db: Session = Depends(get_db)):
    """Returns top-level KPIs: Total Items, Total Stock, Monthly Consumption, Low Stock Items."""
    stats = crud.get_dashboard_stats(db)
    return stats


@app.get("/api/inventory", response_model=list[InventoryItemResponse])
def list_inventory(
    skip: int = Query(0, ge=0),
    limit: int = Query(2000, ge=1, le=5000),
    search: str = Query(None, description="Search term for name, code or category"),
    category: str = Query(None, description="Filter by category"),
    db: Session = Depends(get_db)
):
    """Returns list of steel inventory items with calculated fields."""
    return crud.get_items(db, skip=skip, limit=limit, search=search, category=category)


@app.post("/api/inventory", response_model=InventoryItemResponse, status_code=201)
def add_inventory_item(item: InventoryItemCreate, db: Session = Depends(get_db)):
    """Add a new steel inventory item into the SQLite database."""
    existing = crud.get_item_by_code(db, item.item_code.strip().upper())
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"An item with code '{item.item_code.strip().upper()}' already exists."
        )
    return crud.create_item(db, item)


@app.get("/api/inventory/{item_id}", response_model=InventoryItemResponse)
def get_inventory_item(item_id: int, db: Session = Depends(get_db)):
    item = crud.get_item_by_id(db, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    return item


@app.delete("/api/inventory/{item_id}")
def delete_inventory_item(item_id: int, db: Session = Depends(get_db)):
    success = crud.delete_item(db, item_id)
    if not success:
        raise HTTPException(status_code=404, detail="Item not found")
    return {"message": "Item deleted successfully", "id": item_id}


@app.get("/api/categories")
def get_categories(db: Session = Depends(get_db)):
    categories = crud.get_categories(db)
    return {"categories": categories}


@app.post("/api/reset-demo")
def reset_demo_data(db: Session = Depends(get_db)):
    """Utility endpoint to re-seed Phase 1 demo data."""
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
def list_uploaded_files(db: Session = Depends(get_db)):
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
def delete_uploaded_file(file_id: int, db: Session = Depends(get_db)):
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
def get_analytics_filter_options(db: Session = Depends(get_db)):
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
def seed_demo_historical_data(db: Session = Depends(get_db)):
    """Seed comprehensive sample historical company consumption data (clearly labeled as demo)."""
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
def refresh_all_forecasts(db: Session = Depends(get_db)):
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

