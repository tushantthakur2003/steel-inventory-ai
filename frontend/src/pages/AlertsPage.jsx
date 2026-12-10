import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Zap,
  CheckCircle2,
  ShieldAlert,
  Search,
  Package,
} from 'lucide-react';
import { fetchForecastingDashboard } from '../api';

export default function AlertsPage({ inventory = [], onNavigateToInventory }) {
  const [forecastData, setForecastData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('physical'); // 'physical' | 'surging' | 'spikes' | 'declining'
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let mounted = true;
    async function loadAlerts() {
      try {
        setIsLoading(true);
        const res = await fetchForecastingDashboard({ unit: 'All', plant: 'All', horizon: 1 });
        if (mounted) setForecastData(res);
      } catch (err) {
        console.error('Failed to load consumption alerts:', err);
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    loadAlerts();
    return () => { mounted = false; };
  }, []);

  // Physical stock alerts (only when user has entered actual on-hand quantities > 0)
  const hasPhysicalStock = useMemo(
    () => inventory.some((item) => Number(item.available_quantity || 0) > 0),
    [inventory]
  );

  const physicalLowStockItems = useMemo(() => {
    if (!hasPhysicalStock) return [];
    return inventory
      .filter((item) => item.is_low_stock && (item.minimum_stock_level || 0) > 0)
      .sort((a, b) => {
        const ao = a.stock_status === 'out_of_stock' ? 0 : 1;
        const bo = b.stock_status === 'out_of_stock' ? 0 : 1;
        if (ao !== bo) return ao - bo;
        return (b.avg_monthly_consumption || 0) - (a.avg_monthly_consumption || 0);
      });
  }, [inventory, hasPhysicalStock]);

  // Inventory lookup by stock-sheet item code (and name as fallback)
  const invMap = useMemo(() => {
    const map = {};
    inventory.forEach((item) => {
      if (item.item_code) map[`code:${item.item_code}`] = item;
      if (item.item_name) map[`name:${item.item_name.toLowerCase()}`] = item;
    });
    return map;
  }, [inventory]);
  const lookupInv = (fi) => invMap[`code:${fi.item_code}`] || invMap[`name:${(fi.item_name || '').toLowerCase()}`];

  const allForecastItems = useMemo(
    () => (forecastData?.all_items || []).filter((i) => i.status !== 'insufficient_data'),
    [forecastData]
  );

  const surgingItems = useMemo(
    () =>
      allForecastItems
        .filter((i) => i.trend_direction === 'increasing')
        .sort((a, b) => (b.forecast_m1 || 0) - (a.forecast_m1 || 0)),
    [allForecastItems]
  );

  const spikeItems = useMemo(
    () =>
      allForecastItems
        .filter((i) => Array.isArray(i.outlier_months) && i.outlier_months.length > 0)
        .sort((a, b) => (b.outlier_months?.length || 0) - (a.outlier_months?.length || 0) || (b.historical_total_quantity || 0) - (a.historical_total_quantity || 0)),
    [allForecastItems]
  );

  const decliningItems = useMemo(
    () =>
      allForecastItems
        .filter((i) => i.trend_direction === 'decreasing')
        .sort((a, b) => (b.historical_avg_monthly || 0) - (a.historical_avg_monthly || 0)),
    [allForecastItems]
  );

  const filterBySearch = (list) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (i) =>
        (i.item_name || '').toLowerCase().includes(q) ||
        (i.item_code || '').toLowerCase().includes(q) ||
        (i.unit_of_measurement || '').toLowerCase().includes(q)
    );
  };

  const filteredSurging = filterBySearch(surgingItems);
  const filteredSpikes = filterBySearch(spikeItems);
  const filteredDeclining = filterBySearch(decliningItems);
  const filteredPhysical = filterBySearch(physicalLowStockItems);

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <div>
          <h2 className="page-title">Stock & Procurement Alerts</h2>
          <p className="page-subtitle">
            Real-time demand surge warnings, outlier spike detections, declining consumption risks, and warehouse safety stock triggers
          </p>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="metrics-grid" style={{ marginBottom: '20px' }}>
        <div
          className={`metric-card ${surgingItems.length > 0 ? 'warning' : ''}`}
          style={{ cursor: 'pointer', outline: activeTab === 'surging' ? '2px solid var(--amber-600)' : 'none' }}
          onClick={() => setActiveTab('surging')}
        >
          <div className="metric-card-top">
            <span className="metric-label">Surging Demand Alerts</span>
            <div className="metric-icon-box"><TrendingUp size={18} /></div>
          </div>
          <div className="metric-value" style={{ color: 'var(--amber-800)' }}>{surgingItems.length}</div>
          <div className="metric-hint"><span>Items with increasing consumption trend</span></div>
        </div>

        <div
          className="metric-card"
          style={{ cursor: 'pointer', outline: activeTab === 'spikes' ? '2px solid var(--navy-700)' : 'none' }}
          onClick={() => setActiveTab('spikes')}
        >
          <div className="metric-card-top">
            <span className="metric-label">Demand Spike Outliers</span>
            <div className="metric-icon-box"><Zap size={18} /></div>
          </div>
          <div className="metric-value">{spikeItems.length}</div>
          <div className="metric-hint"><span>Items with abnormal monthly spikes</span></div>
        </div>

        <div
          className="metric-card"
          style={{ cursor: 'pointer', outline: activeTab === 'declining' ? '2px solid var(--navy-700)' : 'none' }}
          onClick={() => setActiveTab('declining')}
        >
          <div className="metric-card-top">
            <span className="metric-label">Declining / Overstock Risk</span>
            <div className="metric-icon-box"><TrendingDown size={18} /></div>
          </div>
          <div className="metric-value">{decliningItems.length}</div>
          <div className="metric-hint"><span>Reduce purchasing to prevent dead stock</span></div>
        </div>

        <div
          className="metric-card"
          style={{ cursor: 'pointer', outline: activeTab === 'physical' ? '2px solid var(--navy-700)' : 'none' }}
          onClick={() => setActiveTab('physical')}
        >
          <div className="metric-card-top">
            <span className="metric-label">Physical Low-Stock</span>
            <div className="metric-icon-box"><Package size={18} /></div>
          </div>
          <div className="metric-value" style={{ fontSize: hasPhysicalStock ? '1.8rem' : '1.15rem' }}>
            {hasPhysicalStock ? physicalLowStockItems.length : 'Awaiting Stock'}
          </div>
          <div className="metric-hint">
            <span>{hasPhysicalStock ? 'At/below 15-day safety level' : 'Upload stock sheet in Inventory'}</span>
          </div>
        </div>
      </div>

      {/* Main Alerts Card */}
      <div className="content-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${activeTab === 'surging' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('surging')}
            >
              <TrendingUp size={14} /> Surging Demand ({surgingItems.length})
            </button>
            <button
              className={`btn btn-sm ${activeTab === 'spikes' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('spikes')}
            >
              <Zap size={14} /> Demand Spikes ({spikeItems.length})
            </button>
            <button
              className={`btn btn-sm ${activeTab === 'declining' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('declining')}
            >
              <TrendingDown size={14} /> Declining / Overstock ({decliningItems.length})
            </button>
            <button
              className={`btn btn-sm ${activeTab === 'physical' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('physical')}
            >
              <ShieldAlert size={14} /> Physical Stock ({physicalLowStockItems.length})
            </button>
          </div>

          <div style={{ position: 'relative', minWidth: '240px' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--grey-400)' }} />
            <input
              type="text"
              className="form-input"
              placeholder="Filter alerts by material or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '32px', height: '34px', fontSize: '0.82rem' }}
            />
          </div>
        </div>

        {isLoading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--grey-500)' }}>
            Loading live consumption & procurement alerts...
          </div>
        ) : activeTab === 'physical' ? (
          !hasPhysicalStock ? (
            <div style={{ padding: '32px', textAlign: 'center', backgroundColor: 'var(--grey-50)', borderRadius: '6px', color: 'var(--grey-600)' }}>
              <Package size={32} color="var(--navy-700)" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>Physical Warehouse Balances Not Yet Entered</div>
              <div style={{ fontSize: '0.85rem', marginTop: '6px', maxWidth: '520px', margin: '6px auto 14px' }}>
                Your consumption report has already calibrated 15-day minimum reorder thresholds for all {inventory.length} materials. Update on-hand stock quantities in Inventory (or upload a closing stock sheet) to activate physical low-stock triggers.
              </div>
              <button className="btn btn-primary btn-sm" onClick={onNavigateToInventory}>
                Open Inventory Master
              </button>
            </div>
          ) : filteredPhysical.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', backgroundColor: 'var(--grey-50)', borderRadius: '6px', color: 'var(--grey-500)' }}>
              <CheckCircle2 size={32} color="var(--emerald-600)" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>Zero Physical Low-Stock Alerts</div>
              <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>All stocked items are above their safety thresholds.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredPhysical.slice(0, 300).map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '12px 16px', backgroundColor: '#fffbeb', border: '1px solid #fde68a',
                    borderLeft: '4px solid var(--amber-600)', borderRadius: '6px', flexWrap: 'wrap', gap: '12px',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="font-mono" style={{ fontWeight: 700, color: 'var(--navy-900)' }}>{item.item_code}</span>
                      <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{item.item_name}</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--amber-800)', marginTop: '4px' }}>
                      On hand: <strong>{Number(item.available_quantity).toLocaleString()} {item.unit_of_measurement}</strong> · Min safety level: {Number(item.minimum_stock_level).toLocaleString()} {item.unit_of_measurement} · Avg use: {Number(item.avg_monthly_consumption || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} {item.unit_of_measurement}/month
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span className="badge badge-low" style={item.stock_status === 'out_of_stock' ? { backgroundColor: '#fee2e2', color: '#991b1b' } : undefined}>
                      {item.stock_status === 'out_of_stock' ? 'OUT OF STOCK · ' : ''}Shortfall: {Number(Math.max(0, item.minimum_stock_level - item.available_quantity)).toLocaleString(undefined, { maximumFractionDigits: 2 })} {item.unit_of_measurement}
                    </span>
                    <button className="btn btn-secondary btn-sm" onClick={onNavigateToInventory}>Review SKU</button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          (() => {
            const rows =
              activeTab === 'surging'
                ? filteredSurging
                : activeTab === 'spikes'
                ? filteredSpikes
                : filteredDeclining;

            if (rows.length === 0) {
              return (
                <div style={{ padding: '32px', textAlign: 'center', backgroundColor: 'var(--grey-50)', borderRadius: '6px', color: 'var(--grey-500)' }}>
                  <CheckCircle2 size={32} color="var(--emerald-600)" style={{ margin: '0 auto 10px' }} />
                  <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>No matching alerts in this category</div>
                </div>
              );
            }

            return (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" style={{ fontSize: '0.82rem' }}>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Material Name</th>
                      <th>Unit</th>
                      <th style={{ textAlign: 'right' }}>Hist. Avg / Mo</th>
                      <th style={{ textAlign: 'right' }}>Next Month Forecast</th>
                      <th style={{ textAlign: 'right' }}>Store Stock</th>
                      <th style={{ textAlign: 'right' }}>15-Day Safety Buffer</th>
                      <th>AI Pattern & Signal</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 100).map((item, idx) => {
                      const inv = lookupInv(item);
                      const safety = inv ? inv.minimum_stock_level : Math.round((item.historical_avg_monthly || 0) * 0.5 * 100) / 100;
                      return (
                        <tr key={`${item.item_name}-${item.unit_of_measurement}-${idx}`}>
                          <td className="font-mono" style={{ fontWeight: 600 }}>{item.item_code || inv?.item_code || '—'}</td>
                          <td style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{item.item_name}</td>
                          <td><span className="badge badge-category">{item.unit_of_measurement}</span></td>
                          <td style={{ textAlign: 'right' }}>{Number(item.historical_avg_monthly || 0).toLocaleString()}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: activeTab === 'surging' ? 'var(--amber-800)' : 'var(--navy-900)' }}>
                            {Number(item.forecast_m1 || 0).toLocaleString()}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600, color: inv && inv.is_low_stock ? '#b91c1c' : 'var(--navy-900)' }}>
                            {inv ? `${Number(inv.available_quantity || 0).toLocaleString()}` : '—'}
                          </td>
                          <td style={{ textAlign: 'right' }}>{Number(safety || 0).toLocaleString()}</td>
                          <td>
                            {activeTab === 'surging' && (
                              <span className="badge badge-low">Increasing Demand · Reorder Priority</span>
                            )}
                            {activeTab === 'spikes' && (
                              <span className="badge badge-low">
                                {item.outlier_months?.length || 0} Surge Month(s): {(item.outlier_months || []).map((o) => o.month).join(', ')}
                              </span>
                            )}
                            {activeTab === 'declining' && (
                              <span className="badge badge-category">Decreasing Trend · Trim Order Qty</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button className="btn btn-secondary btn-sm" onClick={onNavigateToInventory}>
                              Review SKU
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {rows.length > 100 && (
                  <div style={{ padding: '10px 0 0', fontSize: '0.78rem', color: 'var(--grey-500)', textAlign: 'center' }}>
                    Showing top 100 of {rows.length} alerts. Use search above to filter specific items.
                  </div>
                )}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
}
