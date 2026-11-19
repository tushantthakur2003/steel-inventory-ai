import React from 'react';
import { AlertTriangle, Bell, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function AlertsPage({ inventory, onNavigateToInventory }) {
  const lowStockItems = inventory.filter((item) => item.is_low_stock);

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <div>
          <h2 className="page-title">Inventory Alerts & Notifications</h2>
          <p className="page-subtitle">
            Active threshold triggers, safety stock violations, and procurement dispatch alerts
          </p>
        </div>
      </div>

      {/* Active Alerts List */}
      <div className="content-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={18} color="var(--amber-600)" />
              Active Low-Stock Alerts ({lowStockItems.length})
            </h3>
            <p className="content-card-desc">Items requiring immediate purchasing or rolling schedule adjustment</p>
          </div>
        </div>

        {lowStockItems.length === 0 ? (
          <div style={{
            padding: '32px',
            textAlign: 'center',
            backgroundColor: 'var(--grey-50)',
            borderRadius: '6px',
            color: 'var(--grey-500)'
          }}>
            <CheckCircle2 size={32} color="var(--emerald-600)" style={{ margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>Zero Active Stock Alerts</div>
            <div style={{ fontSize: '0.85rem', marginTop: '4px' }}>All steel reserves are maintaining adequate buffers above minimum thresholds.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '14px 18px',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderLeft: '4px solid var(--amber-600)',
                  borderRadius: '6px',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="font-mono" style={{ fontWeight: 700, color: 'var(--navy-900)' }}>
                      {item.item_code}
                    </span>
                    <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{item.item_name}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--amber-800)', marginTop: '4px' }}>
                    Current stock is <strong>{item.available_quantity} {item.unit_of_measurement}</strong> (Minimum safe threshold: {item.minimum_stock_level} {item.unit_of_measurement})
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span className="badge badge-low">
                    Deficit: {Number(item.minimum_stock_level - item.available_quantity).toFixed(1)} {item.unit_of_measurement}
                  </span>
                  <button className="btn btn-secondary btn-sm" onClick={onNavigateToInventory}>
                    Review SKU
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
