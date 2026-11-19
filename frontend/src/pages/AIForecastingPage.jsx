import React, { useState, useEffect, useCallback } from 'react';
import {
  BrainCircuit,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Download,
  Calendar,
  Layers,
  Search,
  Filter,
  BarChart3,
  Sliders,
  ChevronRight,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  X,
  Info,
  ShieldCheck,
  Zap,
  Activity
} from 'lucide-react';
import {
  fetchForecastingDashboard,
  fetchItemForecastDetails,
  triggerForecastRefresh,
  getForecastingExcelExportUrl,
} from '../api';

export default function AIForecastingPage() {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Filters
  const [selectedUnit, setSelectedUnit] = useState('All');
  const [selectedPlant, setSelectedPlant] = useState('All');
  const [horizon, setHorizon] = useState(3); // 1, 3, or 6 months
  const [searchQuery, setSearchQuery] = useState('');

  // View Scope & Pagination
  const [viewScope, setViewScope] = useState('all'); // 'all' (1,113 tracks) | 'top20' (Top 20 items)
  const [modelTypeFilter, setModelTypeFilter] = useState('all'); // 'all' | 'trained' | 'fallback'
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  // Item Inspector Modal state
  const [selectedItemName, setSelectedItemName] = useState(null);
  const [itemDetail, setItemDetail] = useState(null);
  const [isLoadingItem, setIsLoadingItem] = useState(false);

  // Load dashboard data
  const loadDashboard = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetchForecastingDashboard({
        unit: selectedUnit,
        plant: selectedPlant,
        horizon: horizon,
      });
      setData(res);
      // Auto-set initial active unit if 'All'
      if (selectedUnit === 'All' && res.filters?.available_units?.length > 0) {
        // keep 'All' or user can select specific unit
      }
    } catch (err) {
      console.error('Failed to load forecasting dashboard:', err);
      setError(err.message || 'Error loading forecasting engine results');
    } finally {
      setIsLoading(false);
    }
  }, [selectedUnit, selectedPlant, horizon]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Handle manual model retrain/refresh
  const handleRefreshForecasts = async () => {
    try {
      setIsRefreshing(true);
      await triggerForecastRefresh();
      await loadDashboard();
    } catch (err) {
      alert('Forecast retraining failed: ' + err.message);
    } finally {
      setIsRefreshing(false);
    }
  };

  // Open Item Detail Modal
  const handleOpenItemDetail = async (itemName) => {
    setSelectedItemName(itemName);
    setIsLoadingItem(true);
    try {
      const res = await fetchItemForecastDetails(itemName, {
        unit: selectedUnit !== 'All' ? selectedUnit : undefined,
        plant: selectedPlant !== 'All' ? selectedPlant : undefined,
      });
      setItemDetail(res);
    } catch (err) {
      alert('Failed to load item forecast details: ' + err.message);
      setSelectedItemName(null);
    } finally {
      setIsLoadingItem(false);
    }
  };

  const handleCloseItemDetail = () => {
    setSelectedItemName(null);
    setItemDetail(null);
  };

  // Reset pagination when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, viewScope, modelTypeFilter, selectedUnit, selectedPlant, horizon]);

  // Base list: all 1,113 tracks or top 20
  const rawItems = viewScope === 'top20'
    ? (data?.top_items || [])
    : (data?.all_items || data?.top_items || []);

  // Filter items based on search and model type
  const filteredItems = rawItems.filter((item) => {
    const isFallback =
      item.status === 'insufficient_data' ||
      (item.selected_model &&
        (item.selected_model.includes('Fallback') || item.selected_model.includes('Insufficient')));

    if (modelTypeFilter === 'trained' && isFallback) return false;
    if (modelTypeFilter === 'fallback' && !isFallback) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (item.item_name && item.item_name.toLowerCase().includes(q)) ||
      (item.item_code && item.item_code.toLowerCase().includes(q)) ||
      (item.selected_model && item.selected_model.toLowerCase().includes(q)) ||
      (item.plant_name && item.plant_name.toLowerCase().includes(q)) ||
      (item.unit_of_measurement && item.unit_of_measurement.toLowerCase().includes(q))
    );
  });

  const totalForecastItems = filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(totalForecastItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalForecastItems);
  const paginatedItems = filteredItems.slice(startIndex, endIndex);

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span className="badge badge-category" style={{ backgroundColor: 'var(--navy-800)', color: 'var(--white)' }}>
              Phase 3 Live
            </span>
            {data?.run_info?.generated_at && (
              <span style={{ fontSize: '0.75rem', color: 'var(--grey-500)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Activity size={13} color="var(--emerald-600)" />
                Last Model Run: {data.run_info.generated_at}
              </span>
            )}
          </div>
          <h2 className="page-title">AI Consumption Forecasting & Demand Intelligence</h2>
          <p className="page-subtitle">
            Statistical & machine-learning projections, hold-out backtesting validation, and prediction uncertainty bands
          </p>
        </div>

        {/* Global Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            className="btn btn-secondary"
            onClick={handleRefreshForecasts}
            disabled={isRefreshing}
            title="Retrain all candidate statistical models on SQLite historical records"
          >
            <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
            <span>{isRefreshing ? 'Retraining Models...' : 'Retrain Forecasts'}</span>
          </button>

          <a
            className="btn btn-primary"
            href={getForecastingExcelExportUrl({
              unit: selectedUnit,
              plant: selectedPlant,
              horizon: horizon,
            })}
            download
            style={{ textDecoration: 'none' }}
          >
            <Download size={15} />
            <span>Export Forecast (.xlsx)</span>
          </a>
        </div>
      </div>

      {/* Control Bar: Horizon Selector & Unit Pill Filters */}
      <div style={{
        backgroundColor: 'var(--white)',
        border: '1px solid var(--grey-200)',
        borderRadius: '8px',
        padding: '16px 20px',
        marginBottom: '24px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px'
      }}>
        {/* Horizon Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy-900)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={15} color="var(--navy-700)" />
            Forecast Horizon:
          </span>
          <div style={{ display: 'flex', backgroundColor: 'var(--grey-100)', padding: '3px', borderRadius: '6px' }}>
            {[
              { val: 1, label: 'Next 1 Month (M+1)' },
              { val: 3, label: 'Next 3 Months (M+1 ~ M+3)' },
              { val: 6, label: 'Next 6 Months (M+1 ~ M+6)' },
            ].map((h) => (
              <button
                key={h.val}
                onClick={() => setHorizon(h.val)}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '5px',
                  border: 'none',
                  backgroundColor: horizon === h.val ? 'var(--navy-800)' : 'transparent',
                  color: horizon === h.val ? 'var(--white)' : 'var(--navy-900)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        {/* Unit Selector (Separation of Units) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy-900)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Layers size={15} color="var(--navy-700)" />
            Active Unit:
          </span>
          <div style={{ display: 'flex', gap: '4px' }}>
            {['All', ...(data?.filters?.available_units || ['MT', 'KG', 'PCS'])].map((u) => (
              <button
                key={u}
                onClick={() => setSelectedUnit(u)}
                style={{
                  padding: '5px 12px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  borderRadius: '4px',
                  border: '1px solid',
                  borderColor: selectedUnit === u ? 'var(--navy-800)' : 'var(--grey-300)',
                  backgroundColor: selectedUnit === u ? 'var(--navy-800)' : 'var(--white)',
                  color: selectedUnit === u ? 'var(--white)' : 'var(--navy-900)',
                  cursor: 'pointer'
                }}
              >
                {u === 'All' ? 'All Units' : u}
              </button>
            ))}
          </div>
        </div>

        {/* Plant Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Filter size={14} color="var(--grey-500)" />
          <select
            className="filter-select"
            value={selectedPlant}
            onChange={(e) => setSelectedPlant(e.target.value)}
            style={{ fontSize: '0.8rem' }}
          >
            <option value="All">All Plants / Locations</option>
            {(data?.filters?.available_plants || []).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="metrics-grid" style={{ marginBottom: '24px' }}>
        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Total Items Analysed</span>
            <div className="metric-icon-box">
              <BrainCircuit size={18} />
            </div>
          </div>
          <div className="metric-value">{data?.kpis?.total_items_analysed ?? 0}</div>
          <div className="metric-hint">
            <span>Distinct Materials</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Reliable Forecasts</span>
            <div className="metric-icon-box" style={{ backgroundColor: 'var(--emerald-50)', color: 'var(--emerald-600)' }}>
              <ShieldCheck size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ color: 'var(--emerald-700)' }}>
            {data?.kpis?.reliable_forecasts ?? 0}
          </div>
          <div className="metric-hint">
            <span>Validated with WAPE &lt; 35% on holdout</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Increasing Trend Items</span>
            <div className="metric-icon-box" style={{ backgroundColor: '#eff6ff', color: '#2563eb' }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ color: '#1d4ed8' }}>
            {data?.kpis?.increasing_consumption_items ?? 0}
          </div>
          <div className="metric-hint">
            <span>Positive consumption velocity</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Decreasing Trend Items</span>
            <div className="metric-icon-box" style={{ backgroundColor: 'var(--amber-50)', color: 'var(--amber-600)' }}>
              <TrendingDown size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ color: 'var(--amber-700)' }}>
            {data?.kpis?.decreasing_consumption_items ?? 0}
          </div>
          <div className="metric-hint">
            <span>Contracting demand pattern</span>
          </div>
        </div>

        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Intermittent / Insufficient</span>
            <div className="metric-icon-box" style={{ backgroundColor: 'var(--grey-100)', color: 'var(--grey-600)' }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ color: 'var(--grey-700)' }}>
            {(data?.kpis?.intermittent_consumption_items ?? 0) + (data?.kpis?.insufficient_data_items ?? 0)}
          </div>
          <div className="metric-hint">
            <span>Croston models or data suppressed</span>
          </div>
        </div>
      </div>

      {/* Main Charts: Aggregate Historical Actuals vs Forecast with Uncertainty Bands */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '24px', marginBottom: '24px' }}>
        {/* Historical vs Forecast Timeline Chart */}
        <div className="content-card" style={{ padding: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Zap size={18} color="var(--navy-700)" />
                Historical Actuals vs. Predicted Forecast Timeline {selectedUnit !== 'All' ? `(${selectedUnit})` : ''}
              </h3>
              <p className="content-card-desc">
                {selectedUnit !== 'All'
                  ? `Aggregate monthly consumption (Unit: ${selectedUnit}) with 80% prediction uncertainty bands`
                  : 'Select an active unit of measurement to view segregated timeline actuals and projections'}
              </p>
            </div>

            {/* Visual Legend */}
            {selectedUnit !== 'All' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.75rem', fontWeight: 600 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '14px', height: '3px', backgroundColor: 'var(--navy-900)' }} />
                  Historical Actual
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '14px', height: '3px', borderTop: '2px dashed #0284c7' }} />
                  AI Forecast
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ display: 'inline-block', width: '12px', height: '10px', backgroundColor: 'rgba(2, 132, 199, 0.15)', border: '1px solid rgba(2, 132, 199, 0.4)', borderRadius: '2px' }} />
                  80% Uncertainty Band
                </span>
              </div>
            )}
          </div>

          {/* SVG Visual Timeline or Unit Selection Requirement */}
          {selectedUnit === 'All' ? (
            <div style={{
              padding: '36px 20px',
              textAlign: 'center',
              backgroundColor: 'var(--grey-50)',
              borderRadius: '6px',
              border: '1px dashed var(--grey-300)',
              margin: '8px 0'
            }}>
              <Layers size={30} color="var(--navy-700)" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 700, fontSize: '0.925rem', color: 'var(--navy-900)', marginBottom: '4px' }}>
                Unit of Measurement Required for Aggregate Timeline
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--grey-600)', maxWidth: '460px', margin: '0 auto 16px', lineHeight: '1.45' }}>
                To preserve measurement integrity and avoid summing incompatible physical units (e.g. KGS, PCS, MT, CFT), the aggregate projection chart renders one unit at a time. Select an active unit below:
              </p>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                {(data?.filters?.available_units || ['KGS', 'PCS', 'MT', 'CFT']).map((u) => (
                  <button
                    key={u}
                    className="btn btn-secondary btn-sm"
                    onClick={() => setSelectedUnit(u)}
                    style={{ fontWeight: 700, padding: '5px 12px' }}
                  >
                    View {u} Timeline
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ForecastTimelineSVG
              historical={data?.timeline_chart?.historical || []}
              forecast={data?.timeline_chart?.forecast || []}
              unit={selectedUnit}
            />
          )}
        </div>

        {/* Model Tournament Distribution Card */}
        <div className="content-card" style={{ padding: '22px' }}>
          <div style={{ marginBottom: '16px' }}>
            <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BarChart3 size={18} color="var(--navy-700)" />
              Champion Forecasting Models Tournament
            </h3>
            <p className="content-card-desc">
              Models selected automatically per item based on lowest hold-out backtest WAPE
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {(data?.model_distribution || []).map((m) => {
              const totalItems = data?.kpis?.total_items_analysed || 1;
              const pct = Math.round((m.count / totalItems) * 100);
              return (
                <div key={m.model}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>
                    <span style={{ color: 'var(--navy-900)' }}>{m.model}</span>
                    <span className="font-mono" style={{ color: 'var(--grey-600)' }}>
                      {m.count} items ({pct}%)
                    </span>
                  </div>
                  <div style={{ backgroundColor: 'var(--grey-100)', height: '10px', borderRadius: '5px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        backgroundColor: m.model.includes('Holt') ? '#2563eb' :
                                         m.model.includes('WMA') ? 'var(--navy-800)' :
                                         m.model.includes('SMA') ? '#0891b2' :
                                         m.model.includes('Croston') ? '#d97706' :
                                         m.model.includes('Seasonal') ? '#7c3aed' : 'var(--grey-400)',
                        height: '100%',
                        borderRadius: '5px',
                        transition: 'width 0.4s ease'
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Theoretical Notice */}
          <div style={{
            marginTop: '20px',
            padding: '12px 14px',
            backgroundColor: 'var(--navy-50)',
            borderRadius: '6px',
            border: '1px solid var(--navy-100)',
            fontSize: '0.78rem',
            color: 'var(--navy-900)',
            lineHeight: '1.5'
          }}>
            <div style={{ fontWeight: 700, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Info size={14} color="var(--navy-700)" />
              <span>Model Tournament Guarantee:</span>
            </div>
            Each steel grade is tested across 6 distinct statistical & machine learning models on a blind hold-out period. No single algorithm is forced; the winner is objectively chosen by empirical backtest accuracy.
          </div>
        </div>
      </div>

      {/* Forecast Tracks Table */}
      <div className="content-card">
        {/* Table Toolbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 className="content-card-title">
              {viewScope === 'all'
                ? `All Company Materials Forecast Registry (${(data?.all_items?.length || 1113).toLocaleString()} Tracks)`
                : 'Top 20 Consumed Materials'}
            </h3>
            <p className="content-card-desc">
              Champion algorithms selected via backtesting validation vs conservative historical-average fallback controls
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* View Scope Toggle */}
            <div style={{ display: 'flex', backgroundColor: 'var(--grey-100)', borderRadius: '6px', padding: '2px' }}>
              <button
                type="button"
                onClick={() => setViewScope('all')}
                style={{
                  padding: '5px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: viewScope === 'all' ? 'var(--white)' : 'transparent',
                  color: viewScope === 'all' ? 'var(--navy-900)' : 'var(--grey-600)',
                  boxShadow: viewScope === 'all' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                }}
              >
                All Tracks ({data?.all_items?.length || 1113})
              </button>
              <button
                type="button"
                onClick={() => setViewScope('top20')}
                style={{
                  padding: '5px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: viewScope === 'top20' ? 'var(--white)' : 'transparent',
                  color: viewScope === 'top20' ? 'var(--navy-900)' : 'var(--grey-600)',
                  boxShadow: viewScope === 'top20' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
                }}
              >
                Top 20 by Volume
              </button>
            </div>

            {/* Model Type Filter */}
            <select
              className="filter-select"
              value={modelTypeFilter}
              onChange={(e) => setModelTypeFilter(e.target.value)}
              style={{ fontSize: '0.78rem', padding: '5px 10px' }}
            >
              <option value="all">All Models & Fallbacks</option>
              <option value="trained">Trained ML / Statistical Models Only</option>
              <option value="fallback">Fallback Average (&lt;3 Mo History) Only</option>
            </select>

            {/* Search Box */}
            <div className="search-box" style={{ width: '240px' }}>
              <Search size={14} color="var(--grey-400)" />
              <input
                type="text"
                placeholder="Search code, name, model..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Counter Info Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', fontSize: '0.8rem', color: 'var(--grey-600)' }}>
          <div>
            Showing <strong>{totalForecastItems === 0 ? 0 : startIndex + 1}</strong> – <strong>{endIndex}</strong> of <strong>{totalForecastItems.toLocaleString()}</strong> forecast tracks
            {searchQuery && <span> matching "<strong>{searchQuery}</strong>"</span>}
          </div>
          <div style={{ display: 'flex', gap: '12px', fontSize: '0.75rem' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: 'var(--navy-700)' }} />
              Trained Champion Model
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#d97706' }} />
              Historical Fallback Mean
            </span>
          </div>
        </div>

        {/* Table */}
        <div className="table-wrapper" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ minWidth: '1280px' }}>
            <thead>
              <tr>
                <th style={{ width: '50px', textAlign: 'center' }}>#</th>
                <th style={{ width: '120px' }}>Item Code</th>
                <th style={{ minWidth: '220px' }}>Item Description</th>
                <th style={{ width: '70px', textAlign: 'center' }}>Unit</th>
                <th style={{ width: '230px' }}>Champion Model / Method</th>
                <th style={{ width: '120px', textAlign: 'right' }}>Hist. Avg/Mo</th>
                <th style={{ width: '150px', textAlign: 'right' }}>Predicted (M+{horizon})</th>
                <th style={{ width: '160px', textAlign: 'right' }}>80% Uncertainty Band</th>
                <th style={{ width: '110px', textAlign: 'center' }}>Backtest WAPE</th>
                <th style={{ width: '100px', textAlign: 'center' }}>Trend</th>
                <th style={{ width: '130px', textAlign: 'center' }}>Status</th>
                <th style={{ width: '80px', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan="12" style={{ textAlign: 'center', padding: '36px', color: 'var(--grey-500)' }}>
                    No materials match the current filter or search criteria.
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, idx) => {
                  const forecastVal = horizon === 1 ? item.forecast_m1 :
                                      horizon === 3 ? item.forecast_m3 : item.forecast_m6;
                  const uncertainty = horizon === 1 ? item.uncertainty_m1 :
                                      horizon === 3 ? item.uncertainty_m3 : item.uncertainty_m6;
                  const isFallback =
                    item.status === 'insufficient_data' ||
                    (item.selected_model &&
                      (item.selected_model.includes('Fallback') || item.selected_model.includes('Insufficient')));
                  const rowNum = startIndex + idx + 1;

                  return (
                    <tr key={item.id || `${item.item_name}-${item.unit_of_measurement}`} style={{ cursor: 'pointer' }} onClick={() => handleOpenItemDetail(item.item_name)}>
                      <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--grey-400)' }}>
                        {rowNum}
                      </td>
                      <td className="font-mono" style={{ fontWeight: 600 }}>
                        {item.item_code || '—'}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{item.item_name}</div>
                        {item.warning_notes && item.status !== 'reliable' && (
                          <div style={{ fontSize: '0.72rem', color: isFallback ? '#b45309' : 'var(--amber-700)', marginTop: '2px' }}>
                            {item.warning_notes.split('|')[0]}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className="badge badge-uom">{item.unit_of_measurement}</span>
                      </td>
                      <td>
                        {isFallback ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span
                              className="badge"
                              style={{
                                backgroundColor: '#fffbeb',
                                color: '#92400e',
                                border: '1px solid #fde68a',
                                fontSize: '0.73rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px'
                              }}
                              title="Conservative historical average applied because active transaction history is under 3 months"
                            >
                              <HelpCircle size={11} color="#d97706" />
                              Historical Mean Fallback
                            </span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--grey-500)', paddingLeft: '2px' }}>
                              Insufficient History (&lt;3 Mo)
                            </span>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span
                              className="badge"
                              style={{
                                backgroundColor: 'var(--navy-50)',
                                color: 'var(--navy-800)',
                                border: '1px solid var(--navy-200)',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px'
                              }}
                              title="Validated statistical algorithm chosen through blind hold-out backtest"
                            >
                              <BrainCircuit size={11} color="var(--navy-700)" />
                              {item.selected_model || 'Trained Model'}
                            </span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--emerald-700)', fontWeight: 600, paddingLeft: '2px' }}>
                              Champion Algorithm
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {item.historical_avg_monthly.toLocaleString()}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, color: isFallback ? '#475569' : '#0284c7', fontSize: '0.92rem' }}>
                        {item.status === 'insufficient_data' ? (
                          <span style={{ color: 'var(--grey-500)', fontSize: '0.8rem' }}>
                            {forecastVal ? `${forecastVal.toLocaleString()} ${item.unit_of_measurement}` : 'Fallback Mean'}
                          </span>
                        ) : (
                          `${forecastVal.toLocaleString()} ${item.unit_of_measurement}`
                        )}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--grey-600)' }}>
                        {item.status === 'insufficient_data' ? '—' : `[${uncertainty?.lower} ~ ${uncertainty?.upper}]`}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        {item.validation_wape !== null && item.validation_wape !== undefined ? (
                          <span
                            className="font-mono"
                            style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor: item.validation_wape < 20 ? 'var(--emerald-50)' :
                                               item.validation_wape < 35 ? 'var(--navy-50)' : 'var(--amber-50)',
                              color: item.validation_wape < 20 ? 'var(--emerald-700)' :
                                     item.validation_wape < 35 ? 'var(--navy-800)' : 'var(--amber-700)',
                            }}
                          >
                            {item.validation_wape}%
                          </span>
                        ) : (
                          <span style={{ color: 'var(--grey-400)', fontSize: '0.75rem' }}>N/A (Fallback)</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <TrendBadge trend={item.trend_direction} />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <StatusBadge status={item.status} />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="btn-icon"
                          style={{ padding: '5px 8px', fontSize: '0.75rem', gap: '4px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenItemDetail(item.item_name);
                          }}
                        >
                          <span>Inspect</span>
                          <ChevronRight size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Client-Side Pagination Bar */}
        {totalPages > 1 && (
          <div style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--grey-200)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--grey-50)',
            flexWrap: 'wrap',
            gap: '10px'
          }}>
            <div style={{ fontSize: '0.825rem', color: 'var(--grey-600)' }}>
              Showing <strong>{startIndex + 1}</strong> – <strong>{endIndex}</strong> of <strong>{totalForecastItems.toLocaleString()}</strong> forecast tracks (Page {safeCurrentPage} of {totalPages})
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage(1)}
                disabled={safeCurrentPage === 1}
                style={{ padding: '4px 8px' }}
                title="First Page"
              >
                <ChevronsLeft size={14} />
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safeCurrentPage === 1}
                style={{ padding: '4px 8px' }}
                title="Previous Page"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>

              <span style={{ fontSize: '0.825rem', padding: '0 8px', color: 'var(--navy-900)', fontWeight: 600 }}>
                Page {safeCurrentPage} / {totalPages}
              </span>

              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage === totalPages}
                style={{ padding: '4px 8px' }}
                title="Next Page"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safeCurrentPage === totalPages}
                style={{ padding: '4px 8px' }}
                title="Last Page"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Individual Item Forecast Inspector Modal / Drawer */}
      {selectedItemName && (
        <ItemForecastModal
          itemName={selectedItemName}
          itemDetail={itemDetail}
          isLoading={isLoadingItem}
          onClose={handleCloseItemDetail}
          activeHorizon={horizon}
        />
      )}
    </div>
  );
}


// =====================================================================
// Subcomponent: Forecast Timeline SVG Chart
// =====================================================================
function ForecastTimelineSVG({ historical, forecast, unit }) {
  if (!historical.length && !forecast.length) {
    return (
      <div style={{ height: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--grey-400)' }}>
        No timeline data available for active filter.
      </div>
    );
  }

  // Combine timeline points
  const histPoints = historical.map((h) => ({
    month: h.month,
    val: typeof h.actual === 'number' ? h.actual : (typeof h.quantity === 'number' ? h.quantity : 0),
    type: 'actual'
  }));
  const forecastPoints = forecast.map((f) => ({
    month: f.month,
    val: typeof f.forecast === 'number' ? f.forecast : (typeof f.forecast_quantity === 'number' ? f.forecast_quantity : 0),
    lower: typeof f.lower_bound === 'number' ? f.lower_bound : 0,
    upper: typeof f.upper_bound === 'number' ? f.upper_bound : 0,
    type: 'forecast'
  }));

  const allMonths = [...histPoints.map(p => p.month), ...forecastPoints.map(p => p.month)];
  const allVals = [
    ...histPoints.map(p => p.val),
    ...forecastPoints.map(p => p.val),
    ...forecastPoints.map(p => p.upper),
  ].filter(v => typeof v === 'number' && !isNaN(v));

  const maxVal = Math.max(...allVals, 100) * 1.15;
  const minVal = 0;

  const width = 640;
  const height = 240;
  const padLeft = 55;
  const padRight = 30;
  const padTop = 20;
  const padBottom = 35;

  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const getX = (idx) => padLeft + (idx / Math.max(1, allMonths.length - 1)) * chartW;
  const getY = (val) => padTop + chartH - ((val - minVal) / (maxVal - minVal)) * chartH;

  // Build SVG Path for Historical Actuals
  const histCoords = histPoints.map((p, idx) => ({ x: getX(idx), y: getY(p.val) }));
  const histPath = histCoords.reduce((acc, c, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '');

  // Connect last historical point to first forecast point for seamless continuity
  const lastHistCoord = histCoords[histCoords.length - 1];
  const offset = histPoints.length;

  const forecastCoords = forecastPoints.map((p, idx) => ({
    x: getX(offset + idx),
    y: getY(p.val),
    lowerY: getY(p.lower),
    upperY: getY(p.upper),
  }));

  const fullForecastCoords = lastHistCoord ? [lastHistCoord, ...forecastCoords] : forecastCoords;
  const forecastPath = fullForecastCoords.reduce((acc, c, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '');

  // Build Uncertainty Band Polygon
  let bandPath = '';
  if (forecastCoords.length > 0 && lastHistCoord) {
    const topPoints = [lastHistCoord, ...forecastCoords.map(c => ({ x: c.x, y: c.upperY }))];
    const bottomPoints = [...forecastCoords.map(c => ({ x: c.x, y: c.lowerY })).reverse(), lastHistCoord];
    const combined = [...topPoints, ...bottomPoints];
    bandPath = combined.reduce((acc, c, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '') + ' Z';
  }

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {/* Horizontal gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
          const val = minVal + pct * (maxVal - minVal);
          const y = getY(val);
          return (
            <g key={i}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="var(--grey-200)" strokeDasharray="3 3" />
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--grey-500)">
                {Math.round(val)}
              </text>
            </g>
          );
        })}

        {/* Shaded Uncertainty Band */}
        {bandPath && (
          <path d={bandPath} fill="rgba(2, 132, 199, 0.16)" stroke="rgba(2, 132, 199, 0.35)" strokeDasharray="2 2" />
        )}

        {/* Historical Line */}
        {histPath && (
          <path d={histPath} fill="none" stroke="var(--navy-900)" strokeWidth="2.5" />
        )}

        {/* Forecast Line */}
        {forecastPath && (
          <path d={forecastPath} fill="none" stroke="#0284c7" strokeWidth="2.5" strokeDasharray="5 4" />
        )}

        {/* Historical Data Markers */}
        {histCoords.map((c, i) => (
          <circle key={`hist-${i}`} cx={c.x} cy={c.y} r="3.5" fill="var(--navy-900)" stroke="var(--white)" strokeWidth="1.5" />
        ))}

        {/* Forecast Data Markers */}
        {forecastCoords.map((c, i) => (
          <circle key={`fore-${i}`} cx={c.x} cy={c.y} r="4.5" fill="#0284c7" stroke="var(--white)" strokeWidth="2" />
        ))}

        {/* X-Axis Month Labels */}
        {allMonths.map((m, idx) => {
          // Render every 2nd or 3rd label if too crowded
          if (allMonths.length > 12 && idx % 2 !== 0 && idx !== allMonths.length - 1) return null;
          const x = getX(idx);
          const isForecastMonth = idx >= histPoints.length;
          return (
            <text
              key={m}
              x={x}
              y={height - 10}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight={isForecastMonth ? '700' : '500'}
              fill={isForecastMonth ? '#0284c7' : 'var(--grey-600)'}
            >
              {m.slice(2)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}


// =====================================================================
// Subcomponent: Individual Item Forecast Inspector Modal
// =====================================================================
function ItemForecastModal({ itemName, itemDetail, isLoading, onClose, activeHorizon }) {
  if (isLoading || !itemDetail) {
    return (
      <div className="modal-overlay">
        <div className="modal-card" style={{ maxWidth: '600px', textAlign: 'center', padding: '40px' }}>
          <RefreshCw size={32} className="spin" color="var(--navy-700)" style={{ margin: '0 auto 16px' }} />
          <h3>Computing Item Machine Learning Forecast...</h3>
          <p style={{ color: 'var(--grey-500)', fontSize: '0.85rem' }}>
            Evaluating historical backtesting tournament for {itemName}
          </p>
        </div>
      </div>
    );
  }

  const d = itemDetail;
  const isInsufficient = d.status === 'insufficient_data';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '920px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="modal-header" style={{ alignItems: 'flex-start' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <span className="font-mono badge badge-category" style={{ backgroundColor: 'var(--navy-800)', color: 'var(--white)' }}>
                {d.item_code || 'CODE-PENDING'}
              </span>
              <span className="badge badge-uom">{d.unit_of_measurement}</span>
              <StatusBadge status={d.status} />
              <TrendBadge trend={d.trend_direction} />
            </div>
            <h3 style={{ fontSize: '1.25rem', color: 'var(--navy-900)' }}>{d.item_name}</h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--grey-500)', marginTop: '2px' }}>
              Plant Context: {d.plant_name} | Demand Characterization: {d.demand_pattern.toUpperCase()}
            </p>
          </div>

          <button className="modal-close-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Data Quality & Warnings Alert Box */}
        {d.warning_notes && (
          <div style={{
            margin: '0 0 20px',
            padding: '12px 16px',
            borderRadius: '6px',
            backgroundColor: isInsufficient ? 'var(--grey-100)' : d.status === 'caution' ? 'var(--amber-50)' : 'var(--navy-50)',
            border: `1px solid ${isInsufficient ? 'var(--grey-300)' : d.status === 'caution' ? 'var(--amber-200)' : 'var(--navy-100)'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            {isInsufficient ? (
              <HelpCircle size={18} color="var(--grey-600)" />
            ) : d.status === 'caution' ? (
              <AlertTriangle size={18} color="var(--amber-600)" />
            ) : (
              <ShieldCheck size={18} color="var(--navy-700)" />
            )}
            <div style={{ fontSize: '0.82rem', color: isInsufficient ? 'var(--grey-700)' : d.status === 'caution' ? 'var(--amber-800)' : 'var(--navy-900)' }}>
              <strong>Forecast Integrity Note:</strong> {d.warning_notes}
            </div>
          </div>
        )}

        {/* Core Metric Highlights Strip */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}>
          <div style={{ padding: '12px 16px', backgroundColor: 'var(--grey-50)', borderRadius: '6px', border: '1px solid var(--grey-200)' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--grey-500)', fontWeight: 600 }}>HISTORICAL AVG / MO</span>
            <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-900)', marginTop: '4px' }}>
              {d.historical_avg_monthly.toLocaleString()} {d.unit_of_measurement}
            </div>
          </div>

          <div style={{ padding: '12px 16px', backgroundColor: 'var(--navy-50)', borderRadius: '6px', border: '1px solid var(--navy-100)' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--navy-700)', fontWeight: 600 }}>CHAMPION MODEL</span>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-900)', marginTop: '4px' }}>
              {d.selected_model || 'None'}
            </div>
          </div>

          <div style={{ padding: '12px 16px', backgroundColor: '#f0f9ff', borderRadius: '6px', border: '1px solid #bae6fd' }}>
            <span style={{ fontSize: '0.72rem', color: '#0369a1', fontWeight: 600 }}>NEXT 1 MO FORECAST</span>
            <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0284c7', marginTop: '4px' }}>
              {isInsufficient ? '—' : `${d.forecast_m1.toLocaleString()} ${d.unit_of_measurement}`}
            </div>
          </div>

          <div style={{ padding: '12px 16px', backgroundColor: '#f0fdf4', borderRadius: '6px', border: '1px solid #bbf7d0' }}>
            <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 600 }}>BACKTEST WAPE (%)</span>
            <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, color: '#166534', marginTop: '4px' }}>
              {d.validation_wape !== null ? `${d.validation_wape}%` : 'N/A'}
            </div>
          </div>
        </div>

        {/* Validation Period Rationale */}
        <div style={{ fontSize: '0.78rem', color: 'var(--grey-600)', marginBottom: '18px', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
          <strong>Backtesting Protocol:</strong> {d.validation_period_desc} | MAE: {d.validation_mae ?? 'N/A'}, RMSE: {d.validation_rmse ?? 'N/A'}
        </div>

        {/* Item Specific Timeline SVG Chart */}
        {!isInsufficient && (
          <div style={{ marginBottom: '24px', border: '1px solid var(--grey-200)', borderRadius: '6px', padding: '16px' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '8px' }}>
              Historical Demand vs Future 6-Month Projected Horizon
            </div>
            <ForecastTimelineSVG
              historical={d.monthly_history || []}
              forecast={d.forecast_timeline || []}
              unit={d.unit_of_measurement}
            />
          </div>
        )}

        {/* Model Tournament Table */}
        {d.candidate_models && d.candidate_models.length > 0 && (
          <div style={{ marginBottom: '24px' }}>
            <h4 style={{ fontSize: '0.9rem', color: 'var(--navy-900)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Sliders size={15} color="var(--navy-700)" />
              Candidate Models Tournament Comparison (Hold-out Validation)
            </h4>
            <table className="data-table" style={{ fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Model Algorithm</th>
                  <th>Parameters</th>
                  <th style={{ textAlign: 'right' }}>Backtest WAPE</th>
                  <th style={{ textAlign: 'right' }}>MAE</th>
                  <th style={{ textAlign: 'right' }}>RMSE</th>
                  <th style={{ textAlign: 'center' }}>Outcome</th>
                </tr>
              </thead>
              <tbody>
                {d.candidate_models.map((c, i) => {
                  const isWinner = c.model_name === d.selected_model;
                  return (
                    <tr key={c.model_name} style={{ backgroundColor: isWinner ? 'var(--emerald-50)' : 'transparent' }}>
                      <td style={{ fontWeight: 700, color: isWinner ? 'var(--emerald-700)' : 'var(--grey-500)' }}>
                        {i === 0 ? '🏆 1' : i + 1}
                      </td>
                      <td style={{ fontWeight: isWinner ? 700 : 500, color: isWinner ? 'var(--navy-900)' : 'var(--grey-700)' }}>
                        {c.model_name}
                      </td>
                      <td style={{ color: 'var(--grey-500)', fontSize: '0.75rem' }}>{c.parameters}</td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: isWinner ? 700 : 500 }}>
                        {c.metrics.wape}%
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right' }}>{c.metrics.mae}</td>
                      <td className="font-mono" style={{ textAlign: 'right' }}>{c.metrics.rmse}</td>
                      <td style={{ textAlign: 'center' }}>
                        {isWinner ? (
                          <span className="badge" style={{ backgroundColor: 'var(--emerald-600)', color: 'var(--white)', fontSize: '0.7rem' }}>
                            Champion Selected
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--grey-400)' }}>Evaluated</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Future Schedule Breakdown Table */}
        {d.forecast_timeline && d.forecast_timeline.length > 0 && (
          <div>
            <h4 style={{ fontSize: '0.9rem', color: 'var(--navy-900)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Calendar size={15} color="var(--navy-700)" />
              Monthly Forward Schedule (Next 6 Months with 80% Uncertainty Range)
            </h4>
            <table className="data-table" style={{ fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Month</th>
                  <th style={{ textAlign: 'right' }}>Projected Demand</th>
                  <th style={{ textAlign: 'right' }}>Lower Bound (80%)</th>
                  <th style={{ textAlign: 'right' }}>Upper Bound (80%)</th>
                  <th style={{ textAlign: 'right' }}>Uncertainty Spread</th>
                </tr>
              </thead>
              <tbody>
                {d.forecast_timeline.map((f) => {
                  const spread = f.upper_bound - f.lower_bound;
                  return (
                    <tr key={f.month}>
                      <td style={{ fontWeight: 700, color: '#0284c7' }}>{f.period}</td>
                      <td className="font-mono">{f.month}</td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                        {f.forecast_quantity.toLocaleString()} {f.unit}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)' }}>
                        {f.lower_bound.toLocaleString()} {f.unit}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)' }}>
                        {f.upper_bound.toLocaleString()} {f.unit}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-500)', fontSize: '0.75rem' }}>
                        ±{round(spread / 2, 1)} {f.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer */}
        <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
}

function round(val, dec = 1) {
  return Math.round(val * Math.pow(10, dec)) / Math.pow(10, dec);
}

function TrendBadge({ trend }) {
  if (trend === 'increasing') {
    return (
      <span className="badge" style={{ backgroundColor: '#eff6ff', color: '#2563eb', gap: '3px' }}>
        <TrendingUp size={11} />
        Increasing
      </span>
    );
  }
  if (trend === 'decreasing') {
    return (
      <span className="badge" style={{ backgroundColor: 'var(--amber-50)', color: 'var(--amber-700)', gap: '3px' }}>
        <TrendingDown size={11} />
        Decreasing
      </span>
    );
  }
  return (
    <span className="badge" style={{ backgroundColor: 'var(--grey-100)', color: 'var(--grey-700)', gap: '3px' }}>
      <Minus size={11} />
      Stable
    </span>
  );
}

function StatusBadge({ status }) {
  if (status === 'reliable') {
    return (
      <span className="badge badge-stock-ok" style={{ gap: '3px' }} title="Trained model validated with WAPE < 20%">
        <CheckCircle2 size={11} />
        Reliable
      </span>
    );
  }
  if (status === 'caution') {
    return (
      <span className="badge badge-low-stock" style={{ gap: '3px' }} title="Trained model validated with WAPE 20–50%">
        <AlertTriangle size={11} />
        Caution
      </span>
    );
  }
  return (
    <span
      className="badge"
      style={{
        backgroundColor: '#fffbeb',
        color: '#92400e',
        border: '1px solid #fde68a',
        gap: '3px',
        fontWeight: 600
      }}
      title="Insufficient historical records (<3 months) - conservative mean fallback applied"
    >
      <HelpCircle size={11} color="#d97706" />
      Fallback Mean
    </span>
  );
}
