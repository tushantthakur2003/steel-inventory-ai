import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Calendar,
  Building2,
  Layers,
  Download,
  UploadCloud,
  Search,
  Filter,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Minus,
  FileSpreadsheet,
  Trash2,
  Database,
  CheckCircle2,
  AlertCircle,
  FileText
} from 'lucide-react';
import {
  fetchAnalyticsDashboard,
  fetchAnalyticsFilters,
  fetchUploadedFiles,
  deleteUploadedFile,
  seedDemoHistoricalData,
  getExcelExportUrl,
  getCsvExportUrl,
  getPdfExportUrl,
} from '../api';
import HistoricalUploadWizard from '../components/HistoricalUploadWizard';

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'top-items' | 'files'
  const [analytics, setAnalytics] = useState(null);
  const [filterOptions, setFilterOptions] = useState({
    units: [],
    plants: [],
    cost_centres: [],
    date_min: '',
    date_max: '',
  });

  // Filter state
  const [selectedUnit, setSelectedUnit] = useState('KGS');
  const [selectedPlant, setSelectedPlant] = useState('All');
  const [selectedCostCentre, setSelectedCostCentre] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Uploaded files list
  const [uploadedFiles, setUploadedFiles] = useState([]);

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [notification, setNotification] = useState('');

  // Load filter options
  const loadFilterOptions = useCallback(async () => {
    try {
      const opts = await fetchAnalyticsFilters();
      if (opts.has_data) {
        setFilterOptions(opts);
        if (opts.units.length > 0) {
          // Default to KGS if available, otherwise fallback to first available UOM
          if (!opts.units.includes(selectedUnit) || selectedUnit === 'All') {
            const defaultUnit = opts.units.includes('KGS') ? 'KGS' : opts.units[0];
            setSelectedUnit(defaultUnit);
          }
        }
      }
    } catch (err) {
      console.warn('Failed to load filter options:', err);
    }
  }, [selectedUnit]);

  // Load analytics data
  const loadAnalytics = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await fetchAnalyticsDashboard({
        unit: selectedUnit,
        plant: selectedPlant,
        cost_centre: selectedCostCentre,
        date_from: dateFrom,
        date_to: dateTo,
        search: searchQuery,
      });
      setAnalytics(data);
    } catch (err) {
      console.error('Failed to load analytics dashboard:', err);
    } finally {
      setIsLoading(false);
    }
  }, [selectedUnit, selectedPlant, selectedCostCentre, dateFrom, dateTo, searchQuery]);

  // Load file history
  const loadUploadedFiles = useCallback(async () => {
    try {
      const files = await fetchUploadedFiles();
      setUploadedFiles(files);
    } catch (err) {
      console.warn('Failed to load uploaded files:', err);
    }
  }, []);

  useEffect(() => {
    loadFilterOptions();
    loadAnalytics();
    loadUploadedFiles();
  }, [loadFilterOptions, loadAnalytics, loadUploadedFiles]);

  const handleSeedDemoData = async () => {
    try {
      setIsLoading(true);
      const res = await seedDemoHistoricalData();
      setNotification(res.message);
      await loadFilterOptions();
      await loadAnalytics();
      await loadUploadedFiles();
      setTimeout(() => setNotification(''), 5000);
    } catch (err) {
      alert('Failed to seed demo data: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteFile = async (fileId, fileName) => {
    if (!window.confirm(`Delete "${fileName}" and remove its imported transactions?`)) return;
    try {
      setIsLoading(true);
      await deleteUploadedFile(fileId);
      setNotification(`File "${fileName}" and its transactions removed.`);
      await loadFilterOptions();
      await loadAnalytics();
      await loadUploadedFiles();
      setTimeout(() => setNotification(''), 4000);
    } catch (err) {
      alert('Failed to delete file: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSelectedPlant('All');
    setSelectedCostCentre('All');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  };

  const activeUnit = analytics?.active_unit || selectedUnit || 'MT';

  // Helper for trend badge
  const renderTrendBadge = (trend) => {
    if (trend === 'Increasing') {
      return (
        <span className="badge badge-low" style={{ gap: '3px' }}>
          <TrendingUp size={12} />
          <span>Increasing</span>
        </span>
      );
    }
    if (trend === 'Decreasing') {
      return (
        <span className="badge badge-ok" style={{ gap: '3px' }}>
          <TrendingDown size={12} />
          <span>Decreasing</span>
        </span>
      );
    }
    return (
      <span className="badge badge-category" style={{ gap: '3px' }}>
        <Minus size={12} />
        <span>Stable</span>
      </span>
    );
  };

  return (
    <div className="page-wrapper">
      {/* Top Header */}
      <div className="page-header">
        <div>
          <h2 className="page-title">Historical Consumption Analytics</h2>
          <p className="page-subtitle">
            Long-term steel consumption trends, SKU consumption frequency, and plant-wise allocations
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {/* Export Dropdown Group */}
          {analytics?.has_data && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <a
                href={getExcelExportUrl({
                  unit: selectedUnit,
                  plant: selectedPlant,
                  cost_centre: selectedCostCentre,
                  date_from: dateFrom,
                  date_to: dateTo,
                  search: searchQuery,
                })}
                className="btn btn-secondary btn-sm"
                download
                title="Export complete analysis into Excel workbook"
              >
                <FileSpreadsheet size={15} color="#059669" />
                <span>Export Excel</span>
              </a>

              <a
                href={getCsvExportUrl('summary', {
                  unit: selectedUnit,
                  plant: selectedPlant,
                  cost_centre: selectedCostCentre,
                  date_from: dateFrom,
                  date_to: dateTo,
                  search: searchQuery,
                })}
                className="btn btn-secondary btn-sm"
                download
                title="Export consumption summary as CSV"
              >
                <Download size={14} />
                <span>Export CSV</span>
              </a>

              <a
                href={getPdfExportUrl({
                  unit: selectedUnit,
                  plant: selectedPlant,
                  cost_centre: selectedCostCentre,
                  date_from: dateFrom,
                  date_to: dateTo,
                  search: searchQuery,
                })}
                className="btn btn-secondary btn-sm"
                target="_blank"
                rel="noreferrer"
                title="Generate PDF Audit Report"
              >
                <FileText size={14} color="#dc2626" />
                <span>Export PDF</span>
              </a>
            </div>
          )}

          <button
            className="btn btn-primary btn-sm"
            onClick={() => setIsUploadModalOpen(true)}
          >
            <UploadCloud size={16} />
            <span>Upload Historical Data</span>
          </button>
        </div>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div style={{
          padding: '12px 18px',
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '6px',
          color: '#065f46',
          fontSize: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          marginBottom: '20px'
        }}>
          <CheckCircle2 size={16} />
          <span>{notification}</span>
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div style={{
        display: 'flex',
        borderBottom: '1px solid var(--grey-300)',
        marginBottom: '20px',
        gap: '4px'
      }}>
        {[
          { id: 'overview', label: 'Analytics & Visual Trends' },
          { id: 'top-items', label: `Top 20 Consumed Items (${activeUnit})` },
          { id: 'files', label: `Import History & Files (${uploadedFiles.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '10px 18px',
              fontSize: '0.85rem',
              fontWeight: 600,
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: activeTab === tab.id ? 'var(--navy-900)' : 'var(--grey-500)',
              borderBottom: activeTab === tab.id ? '2px solid var(--navy-800)' : '2px solid transparent',
              transition: 'all 0.15s'
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter Toolbar (Visible when data exists) */}
      {analytics?.has_data && (
        <div style={{
          backgroundColor: 'var(--white)',
          border: '1px solid var(--grey-200)',
          borderRadius: '8px',
          padding: '14px 18px',
          marginBottom: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy-900)' }}>
              <Filter size={15} color="var(--navy-700)" />
              <span>Consumption Filters</span>
            </div>

            {/* Crucial Unit Selector: Never combine different units! */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--navy-900)' }}>
                Active Unit of Measurement:
              </span>
              <div style={{ display: 'flex', gap: '4px' }}>
                {filterOptions.units.map((u) => (
                  <button
                    key={u}
                    onClick={() => setSelectedUnit(u)}
                    style={{
                      padding: '4px 10px',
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
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {/* Search Box */}
            <div className="search-box" style={{ width: '220px' }}>
              <Search size={14} color="var(--grey-400)" />
              <input
                type="text"
                placeholder="Search item code/name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Plant Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <select
                className="filter-select"
                value={selectedPlant}
                onChange={(e) => setSelectedPlant(e.target.value)}
              >
                <option value="All">All Plants / Yards</option>
                {filterOptions.plants.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            {/* Cost Centre Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <select
                className="filter-select"
                value={selectedCostCentre}
                onChange={(e) => setSelectedCostCentre(e.target.value)}
              >
                <option value="All">All Cost Centres</option>
                {filterOptions.cost_centres.map((cc) => (
                  <option key={cc} value={cc}>{cc}</option>
                ))}
              </select>
            </div>

            {/* Date Range: From / To */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--grey-600)' }}>
              <span>From:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '4px',
                  border: '1px solid var(--grey-300)',
                  fontSize: '0.8rem'
                }}
              />
              <span>To:</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '4px',
                  border: '1px solid var(--grey-300)',
                  fontSize: '0.8rem'
                }}
              />
            </div>

            <button
              onClick={handleResetFilters}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.78rem' }}
            >
              Reset Filters
            </button>
          </div>
        </div>
      )}

      {/* Empty State when no historical records imported */}
      {!analytics?.has_data && (
        <div className="placeholder-container" style={{ padding: '60px 20px', maxWidth: '720px', margin: '0 auto' }}>
          <div className="placeholder-icon">
            <UploadCloud size={32} />
          </div>
          <h3 className="placeholder-title">No Historical Consumption Records Found</h3>
          <p className="placeholder-text">
            Upload your company's historical Excel reports (.xlsx, .xls) or CSV logs to generate automated consumption analytics, SKU velocity rankings, and monthly/yearly trends.
          </p>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-primary" onClick={() => setIsUploadModalOpen(true)}>
              <UploadCloud size={16} />
              <span>Upload Company Excel / CSV Report</span>
            </button>

            <button
              className="btn btn-secondary"
              onClick={handleSeedDemoData}
              disabled={isLoading}
            >
              <Database size={15} />
              <span>{isLoading ? 'Loading Dataset...' : 'Load Demo Company Dataset (504 records)'}</span>
            </button>
          </div>
        </div>
      )}

      {/* ANALYTICS CONTENT (When data exists) */}
      {analytics?.has_data && (
        <>
          {/* TAB 1: OVERVIEW & CHARTS */}
          {activeTab === 'overview' && (
            <div>
              {/* 4 Required Analytics KPIs */}
              <div className="metrics-grid">
                <div className="metric-card">
                  <div className="metric-card-top">
                    <span className="metric-label">Total Transactions</span>
                    <div className="metric-icon-box">
                      <Layers size={18} />
                    </div>
                  </div>
                  <div className="metric-value">{analytics.total_transactions}</div>
                  <div className="metric-hint">
                    <span>{analytics.active_unit_transactions} in active unit ({activeUnit})</span>
                  </div>
                </div>

                <div className="metric-card">
                  <div className="metric-card-top">
                    <span className="metric-label">Unique Items</span>
                    <div className="metric-icon-box">
                      <Building2 size={18} />
                    </div>
                  </div>
                  <div className="metric-value">{analytics.unique_items}</div>
                  <div className="metric-hint">
                    <span>Distinct Materials</span>
                  </div>
                </div>

                <div className="metric-card">
                  <div className="metric-card-top">
                    <span className="metric-label">Date Range</span>
                    <div className="metric-icon-box">
                      <Calendar size={18} />
                    </div>
                  </div>
                  <div className="metric-value" style={{ fontSize: '1.25rem', paddingTop: '6px' }}>
                    {analytics.date_range.min ? `${analytics.date_range.min} ~ ${analytics.date_range.max}` : 'N/A'}
                  </div>
                  <div className="metric-hint">
                    <span>Continuous audit timeline span</span>
                  </div>
                </div>

                <div className="metric-card">
                  <div className="metric-card-top">
                    <span className="metric-label">Unit Breakdown</span>
                    <div className="metric-icon-box">
                      <BarChart3 size={18} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '4px' }}>
                    {analytics.unit_breakdown.map((ub) => (
                      <div key={ub.unit} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                        <span style={{ fontWeight: 600 }}>{ub.unit}:</span>
                        <span className="font-mono">{ub.total_quantity.toLocaleString()} {ub.unit}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Charts Section: Monthly Consumption + Yearly Comparison */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '24px', marginBottom: '24px' }}>
                {/* Monthly Chart */}
                <div className="content-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                    <div>
                      <h3 className="content-card-title">Monthly Consumption Trend</h3>
                      <p className="content-card-desc">Volume consumed by month across 1-year historical ledger (05-Nov-2025 ~ 04-Nov-2026, Unit: {activeUnit})</p>
                    </div>
                    <span className="badge badge-category" title="Historical journal spans 05-Nov-2025 to 04-Nov-2026 across 13 monthly periods">
                      {analytics.monthly_chart.length} Calendar Months
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '360px', overflowY: 'auto' }}>
                    {analytics.monthly_chart.map((m) => {
                      const maxQty = Math.max(...analytics.monthly_chart.map((x) => x.quantity), 1);
                      const pct = Math.min(100, Math.round((m.quantity / maxQty) * 100));

                      return (
                        <div key={m.month} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.8rem' }}>
                          <span className="font-mono" style={{ width: '70px', fontWeight: 600, color: 'var(--grey-700)' }}>
                            {m.month}
                          </span>
                          <div style={{ flex: 1, backgroundColor: 'var(--grey-100)', height: '22px', borderRadius: '4px', overflow: 'hidden', position: 'relative' }}>
                            <div
                              style={{
                                width: `${pct}%`,
                                backgroundColor: 'var(--navy-700)',
                                height: '100%',
                                borderRadius: '4px',
                                transition: 'width 0.4s ease',
                              }}
                            />
                            <span style={{
                              position: 'absolute',
                              right: '8px',
                              top: '2px',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              color: pct > 80 ? 'var(--white)' : 'var(--navy-900)'
                            }}>
                              {m.quantity.toLocaleString()} {m.unit}
                            </span>
                          </div>
                          <span style={{ width: '60px', textAlign: 'right', fontSize: '0.75rem', color: 'var(--grey-500)' }}>
                            {m.count} txns
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Yearly + Plant Comparison */}
                <div className="content-card">
                  <div style={{ marginBottom: '14px' }}>
                    <h3 className="content-card-title">Operating Plants & Production Lines Allocation</h3>
                    <p className="content-card-desc">Distribution of company material consumption across operating mills, production lines, and processing centers ({activeUnit})</p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {analytics.plant_chart.map((p) => {
                      const maxPlant = Math.max(...analytics.plant_chart.map((x) => x.quantity), 1);
                      const pct = Math.min(100, Math.round((p.quantity / maxPlant) * 100));

                      return (
                        <div key={p.plant} style={{ padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '6px', border: '1px solid var(--grey-200)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.825rem', marginBottom: '6px' }}>
                            <span style={{ fontWeight: 700, color: 'var(--navy-900)' }}>{p.plant}</span>
                            <span className="font-mono" style={{ fontWeight: 700 }}>
                              {p.quantity.toLocaleString()} {p.unit}
                            </span>
                          </div>
                          <div style={{ backgroundColor: 'var(--grey-200)', height: '8px', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#0284c7', borderRadius: '4px' }} />
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--grey-500)', marginTop: '4px' }}>
                            {p.count} distinct issue transactions
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Yearly Comparison Box */}
                  <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--grey-200)' }}>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '10px' }}>
                      Yearly Consumption Totals ({activeUnit})
                    </h4>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      {analytics.yearly_chart.map((y) => (
                        <div key={y.year} style={{ flex: 1, minWidth: '120px', padding: '10px 14px', backgroundColor: 'var(--navy-50)', borderRadius: '6px', border: '1px solid var(--navy-100)' }}>
                          <div style={{ fontSize: '0.75rem', color: 'var(--grey-500)', textTransform: 'uppercase' }}>{y.year}</div>
                          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--navy-900)' }}>
                            {y.quantity.toLocaleString()} {y.unit}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--navy-700)', marginTop: '2px' }}>
                            {y.count} transactions
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: TOP 20 CONSUMED ITEMS TABLE */}
          {activeTab === 'top-items' && (
            <div className="content-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <h3 className="content-card-title">Top 20 Consumed Materials</h3>
                  <p className="content-card-desc">Ranked by total historical consumption volume for active unit ({activeUnit})</p>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--grey-500)' }}>
                  Showing top materials measured in <strong>{activeUnit}</strong>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px', textAlign: 'center' }}>#</th>
                      <th style={{ width: '120px' }}>Item Code</th>
                      <th>Material Description / Specification</th>
                      <th style={{ width: '60px', textAlign: 'center' }}>Unit</th>
                      <th style={{ width: '140px', textAlign: 'right' }}>Total Consumed</th>
                      <th style={{ width: '120px', textAlign: 'right' }}>Avg Monthly</th>
                      <th style={{ width: '90px', textAlign: 'center' }}>Frequency</th>
                      <th style={{ width: '140px', textAlign: 'right' }}>Total Value (NPR)</th>
                      <th style={{ width: '110px', textAlign: 'center' }}>Consumption Trend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.top_20_items.length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', padding: '36px', color: 'var(--grey-500)' }}>
                          No consumption items found matching the current filter criteria.
                        </td>
                      </tr>
                    ) : (
                      analytics.top_20_items.map((item, idx) => (
                        <tr key={item.item_name}>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--grey-500)' }}>
                            {idx + 1}
                          </td>
                          <td className="font-mono" style={{ fontWeight: 600, color: 'var(--navy-900)' }}>
                            {item.item_code || '-'}
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--navy-950)' }}>
                            {item.item_name}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="badge badge-unit">{item.unit}</span>
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--navy-950)' }}>
                            {item.total_quantity.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)' }}>
                            {item.average_monthly.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                          </td>
                          <td style={{ textAlign: 'center', color: 'var(--grey-600)' }}>
                            {item.transaction_count} txns
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-700)' }}>
                            {item.total_value ? `NPR ${item.total_value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {renderTrendBadge(item.trend)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: UPLOADED FILES HISTORY */}
          {activeTab === 'files' && (
            <div className="content-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <div>
                  <h3 className="content-card-title">Historical Import History</h3>
                  <p className="content-card-desc">Uploaded files preserved in local disk storage and their SQLite ingestion audits</p>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => setIsUploadModalOpen(true)}>
                  <UploadCloud size={14} />
                  <span>Upload New File</span>
                </button>
              </div>

              {uploadedFiles.length === 0 ? (
                <div style={{ padding: '36px', textAlign: 'center', color: 'var(--grey-500)' }}>
                  No uploaded files logged yet. Click "Upload New File" to import an Excel or CSV file.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Original Filename</th>
                        <th>Upload Timestamp</th>
                        <th style={{ textAlign: 'right' }}>Total Rows</th>
                        <th style={{ textAlign: 'right' }}>Imported</th>
                        <th style={{ textAlign: 'right' }}>Subtotals Excluded</th>
                        <th style={{ textAlign: 'right' }}>Duplicates Blocked</th>
                        <th style={{ textAlign: 'center' }}>Status</th>
                        <th style={{ textAlign: 'center' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {uploadedFiles.map((file) => (
                        <tr key={file.id}>
                          <td style={{ fontWeight: 600, color: 'var(--navy-900)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <FileSpreadsheet size={16} color="var(--navy-700)" />
                              <span>{file.original_filename}</span>
                            </div>
                          </td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--grey-600)' }}>
                            {file.uploaded_at}
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right' }}>
                            {file.total_rows}
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--emerald-800)' }}>
                            {file.imported_rows}
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right', color: 'var(--amber-800)' }}>
                            {file.subtotal_rows}
                          </td>
                          <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)' }}>
                            {file.duplicate_rows}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="badge badge-ok">{file.status}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              onClick={() => handleDeleteFile(file.id, file.original_filename)}
                              className="btn-danger-outline"
                              title="Delete file batch and roll back its transactions"
                              style={{ width: '28px', height: '28px', padding: 0 }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Upload Wizard Modal */}
      <HistoricalUploadWizard
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onImportComplete={() => {
          loadFilterOptions();
          loadAnalytics();
          loadUploadedFiles();
        }}
      />
    </div>
  );
}
