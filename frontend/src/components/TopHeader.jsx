import React from 'react';
import { RefreshCw, Plus, Building2 } from 'lucide-react';

export default function TopHeader({ activeTitle, onOpenAddModal, onRefresh, isRefreshing }) {
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  return (
    <header style={{
      height: '64px',
      backgroundColor: 'var(--white)',
      borderBottom: '1px solid var(--grey-200)',
      padding: '0 32px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      boxShadow: 'var(--shadow-sm)'
    }}>
      {/* Breadcrumb & Section Name */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--grey-500)', fontSize: '0.8125rem' }}>
          <span>Steel Inventory AI</span>
          <span>/</span>
        </div>
        <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-900)' }}>
          {activeTitle}
        </div>
      </div>

      {/* Facility & Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 12px',
          backgroundColor: 'var(--grey-100)',
          borderRadius: '6px',
          fontSize: '0.78rem',
          color: 'var(--grey-600)'
        }}>
          <Building2 size={14} color="var(--grey-500)" />
          <span>Yard 01 - Main Steel Works</span>
          <span style={{ color: 'var(--grey-400)' }}>|</span>
          <span>{currentDate}</span>
        </div>

        <button
          onClick={onRefresh}
          className="btn btn-secondary btn-sm"
          title="Refresh Data"
          disabled={isRefreshing}
          style={{ height: '34px' }}
        >
          <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
          <span>Sync</span>
        </button>

        <button
          onClick={onOpenAddModal}
          className="btn btn-primary btn-sm"
          style={{ height: '34px' }}
        >
          <Plus size={15} />
          <span>Add Item</span>
        </button>
      </div>
    </header>
  );
}
