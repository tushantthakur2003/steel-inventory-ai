# Steel Inventory AI (Phase 1)

**Steel Inventory AI** is a professional industrial steel stock and raw materials inventory management platform built with **React (Vite)**, **Python FastAPI**, and **SQLite**.

---

## 🏗️ Architecture & Technology Stack

- **Frontend**: React 19, Vite 6, Lucide React icons, IBM Plex Sans typography.
- **Backend**: Python 3.12+, FastAPI, Uvicorn (ASGI server), Pydantic v2.
- **Database**: SQLite with SQLAlchemy ORM (`steel_inventory.db`).
- **Color Palette**: Industrial Navy Blue (`#0F1F38`), Soft Beige (`#F7F4EE`), White (`#FFFFFF`), and Subtle Grey (`#E2E8F0`).

---

## 📁 Project Structure

```
steel-inventory-ai/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── database.py       # SQLAlchemy engine & SQLite configuration
│   │   ├── models.py         # InventoryItem table model & serial numbering
│   │   ├── schemas.py        # Pydantic validation schemas
│   │   ├── crud.py           # Database operations & dynamic KPIs
│   │   ├── seed_data.py      # Pre-seeded demo steel items
│   │   └── main.py           # FastAPI endpoints & CORS
│   ├── requirements.txt      # Python dependencies
│   └── steel_inventory.db    # SQLite database file
├── frontend/
│   ├── index.html            # App shell with typography
│   ├── package.json          # Node dependencies
│   ├── vite.config.js        # Vite config with backend API proxy
│   └── src/
│       ├── main.jsx          # React DOM entrypoint
│       ├── App.jsx           # Root orchestrator & screen management
│       ├── index.css         # Industrial design system & variables
│       ├── api.js            # API client with fallback caching
│       ├── components/
│       │   ├── WelcomeScreen.jsx  # Welcome screen with "Start" button
│       │   ├── Sidebar.jsx        # 8-section navigation sidebar
│       │   ├── TopHeader.jsx      # Top bar with facility & action shortcuts
│       │   └── AddItemModal.jsx   # Form modal to add new items
│       └── pages/
│           ├── DashboardPage.jsx      # 4 KPI cards & demo notice
│           ├── InventoryPage.jsx      # 7-column inventory table + search/sort
│           ├── ConsumptionPage.jsx    # Consumption placeholder
│           ├── AnalyticsPage.jsx      # Analytics placeholder
│           ├── AIForecastingPage.jsx  # AI Forecasting placeholder
│           ├── AlertsPage.jsx         # Low-stock alerts
│           ├── ReportsPage.jsx        # Reports placeholder
│           └── SettingsPage.jsx       # Database settings & demo reset
├── run_backend.bat           # Quick launcher for FastAPI
├── run_frontend.bat          # Quick launcher for Vite
├── start_all.bat             # 1-click launcher for full stack
└── README.md
```

---

## 🚀 Running the Application

### Option 1: One-Click Startup (Windows)
Double-click `start_all.bat` or run:
```powershell
.\start_all.bat
```

### Option 2: Manual Startup

#### 1. Start the FastAPI Backend:
```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
* Backend API: `http://127.0.0.1:8000`
* Interactive API Documentation (Swagger): `http://127.0.0.1:8000/docs`

#### 2. Start the React Frontend:
```powershell
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```
* Web Application: `http://127.0.0.1:5173`

---

## 📋 Features Delivered in Phase 1

1. **Welcome Screen**:
   - Modern industrial branding with "Steel Inventory AI".
   - Professional welcome message tailored to steel warehouse and mill operators.
   - Prominent **Start Application** button.
   - Navy blue, soft beige, white, and subtle grey palette.

2. **Executive Dashboard**:
   - Four primary KPI cards:
     - **Total Items**
     - **Total Stock**
     - **Monthly Consumption** (248.5 MT demo baseline)
     - **Low Stock Items** (with threshold warning pill)
   - Prominent banner clearly identifying baseline records as **Demo Data**.
   - Quick list of active low-stock alerts.

3. **8-Section Industrial Navigation**:
   - Dashboard
   - Inventory
   - Consumption
   - Analytics
   - AI Forecasting
   - Alerts
   - Reports
   - Settings

4. **Inventory Table**:
   - 7 designated columns:
     1. Serial Number (automatically generated format: `STL-0001`, `STL-0002`...)
     2. Item Code (e.g. `STL-RB-012`, `STL-UB-200`)
     3. Item Name (e.g. `TMT Rebar 12mm Fe500D`)
     4. Item Category (e.g. `Rebars & Rods`, `Structural Steel`)
     5. Unit of Measurement (`MT`, `KG`, `PCS`, `MTR`)
     6. Available Quantity
     7. Minimum Stock Level
   - **Add Item** button with full validation modal.
   - Items are stored directly in SQLite and immediately reflect in dashboard stats.
   - Real-time search by code, name, and category filter.
   - Delete item capability with confirmation dialog.

5. **Settings & Demo Data Controls**:
   - Inspect database status.
   - One-click restore button to reset baseline demo records anytime.
