import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingDown,
  Calendar,
  Building2,
  Search,
  Filter,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  Database,
  Layers,
  FileSpreadsheet
} from 'lucide-react';
import {
  fetchConsumptionTransactions,
  fetchAnalyticsFilters,
  seedDemoHistoricalData,
} from '../api';
import HistoricalUploadWizard from '../components/HistoricalUploadWizard';

export default function ConsumptionPage() {
  const [transactions, setTransactions] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [skip, setSkip] = useState(0);
  const limit = 25;

  const [filterOptions, setFilterOptions] = useState({
    units: [],
    plants: [],
    cost_centres: [],
    date_min: '',
    date_max: '',
  });

  // Filters
  const [search, setSearch] = useState('');
  const [plant, setPlant] = useState('All');
  const [costCentre, setCostCentre] = useState('All');
  const [unit, setUnit] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const loadFilters = useCallback(async () => {
    try {
      const opts = await fetchAnalyticsFilters();
      if (opts.has_data) {
        setFilterOptions(opts);
      }
    } catch (err) {
      console.warn('Failed to load filter options:', err);
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetchConsumptionTransactions({
        skip,
        limit,
        plant,
        cost_centre: costCentre,
        unit,
        search,
        date_from: dateFrom,
        date_to: dateTo,
      });
      setTransactions(res.records || []);
      setTotalCount(res.total || 0);
    } catch (err) {
      console.error('Failed to load consumption records:', err);
    } finally {
      setIsLoading(false);
    }
  }, [skip, limit, plant, costCentre, unit, search, dateFrom, dateTo]);

  useEffect(() => {
    loadFilters();
  }, [loadFilters]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const handleSeedDemo = async () => {
    try {
      setIsLoading(true);
      await seedDemoHistoricalData();
      await loadFilters();
      await loadTransactions();
    } catch (err) {
      alert('Failed to load demo data: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setPlant('All');
    setCostCentre('All');
    setUnit('All');
    setDateFrom('');
    setDateTo('');
    setSkip(0);
  };

  const totalPages = Math.ceil(totalCount / limit) || 1;
  const currentPage = Math.floor(skip / limit) + 1;

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="page-header">
        <div>
          <h2 className="page-title">Steel Consumption & Dispatch Tracking</h2>
          <p className="page-subtitle">
            Historical transaction ledger of materials issued to rolling mills, fabrication bays, and project sites
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-primary btn-sm" onClick={() => setIsUploadOpen(true)}>
            <UploadCloud size={15} />
            <span>Upload Consumption File</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip (If records exist) */}
      {totalCount > 0 && (
        <div className="metrics-grid" style={{ marginBottom: '20px' }}>
          <div className="metric-card">
            <div className="metric-card-top">
              <span className="metric-label">Total Issue Events</span>
              <div className="metric-icon-box">
                <TrendingDown size={18} />
              </div>
            </div>
            <div className="metric-value">{totalCount.toLocaleString()}</div>
            <div className="metric-hint">
              <span>Audited transactions in database</span>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-card-top">
              <span className="metric-label">Operating Plants</span>
              <div className="metric-icon-box">
                <Building2 size={18} />
              </div>
            </div>
            <div className="metric-value">{filterOptions.plants.length || 1}</div>
            <div className="metric-hint">
              <span>Active mills, yards & fabrication bays</span>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-card-top">
              <span className="metric-label">Cost Centres</span>
              <div className="metric-icon-box">
                <Layers size={18} />
              </div>
            </div>
            <div className="metric-value">{filterOptions.cost_centres.length || 1}</div>
            <div className="metric-hint">
              <span>Allocated production & maintenance departments</span>
            </div>
          </div>

          <div className="metric-card">
            <div className="metric-card-top">
              <span className="metric-label">Historical Span</span>
              <div className="metric-icon-box">
                <Calendar size={18} />
              </div>
            </div>
            <div className="metric-value" style={{ fontSize: '1.15rem', paddingTop: '6px' }}>
              {filterOptions.date_min ? `${filterOptions.date_min} ~ ${filterOptions.date_max}` : 'Active'}
            </div>
            <div className="metric-hint">
              <span>From historical company journals</span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="table-container" style={{ marginBottom: '24px' }}>
        <div className="table-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Search */}
            <div className="search-box" style={{ width: '220px' }}>
              <Search size={14} color="var(--grey-400)" />
              <input
                type="text"
                placeholder="Search material description..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setSkip(0);
                }}
              />
            </div>

            {/* Plant */}
            <select
              className="filter-select"
              value={plant}
              onChange={(e) => {
                setPlant(e.target.value);
                setSkip(0);
              }}
            >
              <option value="All">All Plants / Locations</option>
              {filterOptions.plants.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            {/* Cost Centre */}
            <select
              className="filter-select"
              value={costCentre}
              onChange={(e) => {
                setCostCentre(e.target.value);
                setSkip(0);
              }}
            >
              <option value="All">All Cost Centres</option>
              {filterOptions.cost_centres.map((cc) => (
                <option key={cc} value={cc}>{cc}</option>
              ))}
            </select>

            {/* Unit */}
            <select
              className="filter-select"
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value);
                setSkip(0);
              }}
            >
              <option value="All">All Units</option>
              {filterOptions.units.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>

            {/* Reset */}
            <button className="btn btn-secondary btn-sm" onClick={handleResetFilters}>
              Reset
            </button>
          </div>

          <div style={{ fontSize: '0.8rem', color: 'var(--grey-500)' }}>
            Showing <strong>{transactions.length}</strong> of <strong>{totalCount}</strong> transactions
          </div>
        </div>

        {/* Transactions Table */}
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="data-table" style={{ minWidth: '1380px' }}>
            <thead>
              <tr>
                <th style={{ width: '130px' }}>Voucher No.</th>
                <th style={{ width: '110px' }}>Issue Date</th>
                <th style={{ width: '120px' }}>Item Code</th>
                <th style={{ minWidth: '220px' }}>Material Description / Grade</th>
                <th style={{ width: '130px', textAlign: 'right' }}>Quantity Consumed</th>
                <th style={{ width: '70px', textAlign: 'center' }}>Unit</th>
                <th style={{ width: '160px' }}>Plant / Yard</th>
                <th style={{ width: '150px' }}>Godown / Store</th>
                <th style={{ width: '220px' }}>Cost Centre & Department</th>
                <th style={{ width: '110px', textAlign: 'right' }}>Unit Rate (NPR)</th>
                <th style={{ width: '130px', textAlign: 'right' }}>Total Value (NPR)</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="11" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--grey-500)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <TrendingDown size={36} color="var(--grey-400)" />
                      <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>No consumption records found</div>
                      <div style={{ fontSize: '0.8rem', maxWidth: '420px' }}>
                        Upload your company's historical Excel reports (.xlsx, .xls) or CSV files to populate real material issue logs.
                      </div>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                        <button className="btn btn-primary btn-sm" onClick={() => setIsUploadOpen(true)}>
                          <UploadCloud size={14} />
                          <span>Upload File</span>
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={handleSeedDemo}>
                          <Database size={14} />
                          <span>Load Sample Historical Records</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="font-mono" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--navy-800)' }}>
                      {tx.voucher_number || '—'}
                    </td>
                    <td className="font-mono" style={{ fontSize: '0.8rem', color: 'var(--grey-700)' }}>
                      {tx.transaction_date}
                    </td>
                    <td className="font-mono" style={{ fontWeight: 600, color: 'var(--navy-900)' }}>
                      {tx.item_code || '—'}
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--navy-950)' }}>
                      {tx.item_name}
                    </td>
                    <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--navy-950)' }}>
                      {Number(tx.quantity).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <span className="badge badge-unit">{tx.unit_of_measurement}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.8rem', color: 'var(--grey-700)' }}>{tx.plant_name || '—'}</span>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.8rem', color: 'var(--grey-700)' }}>{tx.godown || '—'}</span>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--navy-900)' }}>
                        {tx.cost_centre || '—'}
                      </div>
                      {tx.cost_centre_name && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--grey-500)', marginTop: '2px', lineHeight: '1.2' }}>
                          {tx.cost_centre_name}
                        </div>
                      )}
                    </td>
                    <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)' }}>
                      {tx.rate ? `NPR ${Number(tx.rate).toFixed(2)}` : '—'}
                    </td>
                    <td className="font-mono" style={{ textAlign: 'right', fontWeight: 600, color: 'var(--grey-800)' }}>
                      {tx.value ? `NPR ${Number(tx.value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalCount > limit && (
          <div style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--grey-200)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: 'var(--grey-50)',
            fontSize: '0.8rem'
          }}>
            <span style={{ color: 'var(--grey-600)' }}>
              Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
            </span>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setSkip(Math.max(0, skip - limit))}
                disabled={skip === 0}
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setSkip(skip + limit)}
                disabled={skip + limit >= totalCount}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Historical Upload Wizard Modal */}
      <HistoricalUploadWizard
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onImportComplete={() => {
          loadFilters();
          loadTransactions();
        }}
      />
    </div>
  );
}
