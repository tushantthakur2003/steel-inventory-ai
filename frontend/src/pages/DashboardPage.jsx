import React from 'react';
import {
  Boxes,
  TrendingDown,
  AlertTriangle,
  Scale,
  ArrowRight,
  Info,
  Layers,
  CheckCircle2,
  Plus
} from 'lucide-react';

// Canonical category dictionary to prevent duplicate categories from casing or whitespace variants
const CANONICAL_CATEGORIES = {
  'general inventory': 'General Inventory',
  'rebars & rods': 'Rebars & Rods',
  'structural steel': 'Structural Steel',
  'flat products': 'Flat Products',
  'pipes & sections': 'Pipes & Sections',
  'coated sheets': 'Coated Sheets',
  'specialty & alloy': 'Specialty & Alloy',
};

const CATEGORY_DESCRIPTIONS = {
  'General Inventory': 'Enterprise operational supplies, raw materials, parts & consumables',
  'Rebars & Rods': 'TMT bars, wire rods, construction rebar coils',
  'Structural Steel': 'Universal I-Beams, channels, equal angles',
  'Flat Products': 'Hot rolled coils, cold rolled sheets, plates',
  'Pipes & Sections': 'Hollow structural sections, pipes & tubing',
  'Coated Sheets': 'Galvanized iron (GI), color coated coils',
  'Specialty & Alloy': 'Stainless steel 304/316, carbon steel rounds',
};

function normalizeCategoryName(raw) {
  if (!raw || typeof raw !== 'string') return 'General Inventory';
  const trimmed = raw.trim();
  if (!trimmed) return 'General Inventory';
  const lower = trimmed.toLowerCase();
  return CANONICAL_CATEGORIES[lower] || trimmed;
}

export default function DashboardPage({ stats, inventory, onNavigateToInventory, onOpenAddModal }) {
  const isStockNotAvailable = stats.stock_balance_status === 'Stock Balance Not Available';
  const lowStockItemsList = isStockNotAvailable ? [] : inventory.filter((item) => item.is_low_stock && (item.minimum_stock_level || 0) > 0);

  // Dynamically compute category counts with strict normalization
  const dynamicCategories = React.useMemo(() => {
    const counts = {};
    (inventory || []).forEach((item) => {
      const cat = normalizeCategoryName(item.item_category);
      counts[cat] = (counts[cat] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, count]) => ({
        name,
        count,
        desc: CATEGORY_DESCRIPTIONS[name] || 'Enterprise catalog material group',
      }))
      .sort((a, b) => b.count - a.count);
  }, [inventory]);

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="page-header">
        <div>
          <h2 className="page-title">Executive Plant Dashboard</h2>
          <p className="page-subtitle">
            Real-time material consumption, audited enterprise logs, and inventory status
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-secondary btn-sm" onClick={onNavigateToInventory}>
            <span>View Full Inventory</span>
            <ArrowRight size={14} />
          </button>
          <button className="btn btn-primary btn-sm" onClick={onOpenAddModal}>
            <Plus size={15} />
            <span>Add New Material</span>
          </button>
        </div>
      </div>

      {/* Demo Notice Banner */}
      <div className="demo-banner" style={{
        backgroundColor: stats.has_historical_data ? '#f0fdf4' : '#fffbeb',
        borderColor: stats.has_historical_data ? '#bbf7d0' : '#fde68a',
        borderLeftColor: stats.has_historical_data ? 'var(--emerald-600)' : 'var(--amber-600)',
        color: stats.has_historical_data ? '#166534' : 'var(--amber-800)'
      }}>
        <div className="demo-banner-content">
          <span className="demo-badge" style={{
            backgroundColor: stats.has_historical_data ? '#16a34a' : 'var(--amber-600)'
          }}>
            {stats.has_historical_data ? 'Authentic Data Active' : 'Sample Demo Data'}
          </span>
          <span>
            {stats.demo_notice || 'All additions and edits persist in the local SQLite database.'}
          </span>
        </div>
        <div style={{ fontSize: '0.75rem', fontWeight: 600, color: stats.has_historical_data ? '#15803d' : 'var(--grey-500)' }}>
          {stats.has_historical_data ? 'Live Enterprise Ledger' : 'Phase 1 Foundation'}
        </div>
      </div>

      {/* 4 Required Metric Cards */}
      <div className="metrics-grid">
        {/* Metric 1: Total Items */}
        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Total Materials</span>
            <div className="metric-icon-box">
              <Boxes size={18} />
            </div>
          </div>
          <div className="metric-value">{stats.total_items}</div>
          <div className="metric-hint">
            <span style={{ fontWeight: 600, color: 'var(--navy-700)' }}>
              {stats.categories_count || 1} Categories
            </span>
            <span>across 23 operational plants</span>
          </div>
        </div>

        {/* Metric 2: Total Stock */}
        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Warehouse Stock Balance</span>
            <div className="metric-icon-box">
              <Scale size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ fontSize: stats.stock_balance_status === 'Stock Balance Not Available' || Number(stats.total_stock) === 0 ? '1.25rem' : '1.8rem', color: 'var(--navy-900)' }}>
            {stats.stock_balance_status === 'Stock Balance Not Available' || Number(stats.total_stock) === 0 ? (
              'Stock Balance Not Available'
            ) : (
              Number(stats.total_stock).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
            )}
          </div>
          <div className="metric-hint">
            <span>{stats.stock_balance_status === 'Stock Balance Not Available' || Number(stats.total_stock) === 0 ? 'Historical consumption active; physical stock balance pending audit' : 'Aggregated physical stock on hand across yards'}</span>
          </div>
        </div>

        {/* Metric 3: Monthly Consumption */}
        <div className="metric-card">
          <div className="metric-card-top">
            <span className="metric-label">Monthly Consumption</span>
            <div className="metric-icon-box">
              <TrendingDown size={18} />
            </div>
          </div>
          <div className="metric-value">
            {stats.monthly_consumption.toLocaleString()} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--grey-500)' }}>{stats.consumption_unit || 'KGS'}</span>
          </div>
          <div className="metric-hint">
            {stats.has_historical_data ? (
              <span style={{ color: 'var(--emerald-800)', fontWeight: 600 }}>[Audited Ledger]</span>
            ) : (
              <span style={{ color: 'var(--amber-800)', fontWeight: 600 }}>[Demo Metric]</span>
            )}
            <span>{stats.has_historical_data ? 'Audited monthly average for dominant unit' : 'Est. rolling mill monthly consumption'}</span>
          </div>
        </div>

        {/* Metric 4: Low Stock Items */}
        <div className={`metric-card ${stats.stock_balance_status === 'Active' && stats.low_stock_items > 0 ? 'warning' : ''}`}>
          <div className="metric-card-top">
            <span className="metric-label">Low Stock Alerts</span>
            <div className="metric-icon-box">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="metric-value" style={{ fontSize: stats.stock_balance_status === 'Stock Balance Not Available' ? '1.25rem' : '1.8rem', color: stats.stock_balance_status === 'Active' && stats.low_stock_items > 0 ? 'var(--amber-800)' : 'var(--navy-900)' }}>
            {stats.stock_balance_status === 'Stock Balance Not Available' ? 'Stock Balance Not Available' : stats.low_stock_items}
          </div>
          <div className="metric-hint">
            {stats.stock_balance_status === 'Stock Balance Not Available' ? (
              <span style={{ color: 'var(--grey-600)' }}>Consumption file contains issue logs only; no stockouts inferred</span>
            ) : stats.low_stock_items > 0 ? (
              <span style={{ color: 'var(--amber-800)', fontWeight: 600 }}>Requires replenishment reorder</span>
            ) : (
              <span style={{ color: 'var(--emerald-800)' }}>All items meet safety thresholds</span>
            )}
          </div>
        </div>
      </div>

      {/* Two Columns: Low Stock Alerts + Quick Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
        {/* Left: Low Stock Items Attention Box */}
        <div className="content-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div>
              <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={18} color="var(--amber-600)" />
                Low Stock Threshold Alerts
              </h3>
              <p className="content-card-desc">Material replenishment requirements based on safety threshold levels</p>
            </div>
            <span className="badge badge-category">
              {isStockNotAvailable ? 'Pending Audit' : `${lowStockItemsList.length} Items`}
            </span>
          </div>

          {isStockNotAvailable ? (
            <div style={{
              padding: '28px 20px',
              textAlign: 'center',
              backgroundColor: 'var(--grey-50)',
              borderRadius: '6px',
              border: '1px dashed var(--grey-300)',
              color: 'var(--grey-600)',
              fontSize: '0.85rem'
            }}>
              <Info size={28} color="var(--navy-700)" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 700, color: 'var(--navy-900)', marginBottom: '4px' }}>
                Stock Balance Tracking Pending Audit
              </div>
              <div style={{ maxWidth: '460px', margin: '0 auto', fontSize: '0.8rem', lineHeight: '1.4' }}>
                The authentic ERP workbook contains historical consumption logs (material issues), not physical stock balance snapshots or minimum reorder thresholds. Stock replenishment alerts require current warehouse inventory balances.
              </div>
            </div>
          ) : lowStockItemsList.length === 0 ? (
            <div style={{
              padding: '24px',
              textAlign: 'center',
              backgroundColor: 'var(--grey-50)',
              borderRadius: '6px',
              color: 'var(--grey-500)',
              fontSize: '0.85rem'
            }}>
              <CheckCircle2 size={24} color="var(--emerald-600)" style={{ margin: '0 auto 8px' }} />
              Items with defined safety thresholds currently meet minimum stock levels.
            </div>
          ) : (
            <table className="data-table" style={{ fontSize: '0.8125rem' }}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Item Name</th>
                  <th>Current</th>
                  <th>Min Level</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {lowStockItemsList.map((item) => (
                  <tr key={item.id}>
                    <td className="font-mono" style={{ fontWeight: 600 }}>{item.item_code}</td>
                    <td>{item.item_name}</td>
                    <td style={{ fontWeight: 700, color: 'var(--amber-800)' }}>
                      {item.available_quantity} {item.unit_of_measurement}
                    </td>
                    <td style={{ color: 'var(--grey-500)' }}>
                      {item.minimum_stock_level} {item.unit_of_measurement}
                    </td>
                    <td>
                      <span className="badge badge-low">Reorder</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Right: Steel Yard Distribution Overview */}
        <div className="content-card">
          <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={18} color="var(--navy-700)" />
            Plant Inventory Categories
          </h3>
          <p className="content-card-desc">Overview of material types managed in SQLite warehouse registry</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {dynamicCategories.map((cat) => (
              <div
                key={cat.name}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  backgroundColor: 'var(--grey-50)',
                  borderRadius: '6px',
                  border: '1px solid var(--grey-200)'
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--navy-900)' }}>{cat.name}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--grey-500)' }}>{cat.desc}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="badge badge-category">{cat.count} Items</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
