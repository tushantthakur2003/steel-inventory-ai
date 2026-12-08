import React from 'react';
import { RefreshCw, Plus, Building2, LogOut, Shield } from 'lucide-react';

export default function TopHeader({
  activeTitle,
  onOpenAddModal,
  onRefresh,
  isRefreshing,
  currentUser,
  onLogout,
  canWrite = true,
}) {
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });

  const roleColors = {
    admin: { bg: '#dbeafe', text: '#1e40af' },
    manager: { bg: '#fef3c7', text: '#92400e' },
    viewer: { bg: '#f1f5f9', text: '#475569' },
  };
  const badge = roleColors[currentUser?.role] || roleColors.viewer;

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

      {/* Facility, User & Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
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

        {canWrite && (
          <button
            onClick={onOpenAddModal}
            className="btn btn-primary btn-sm"
            style={{ height: '34px' }}
          >
            <Plus size={15} />
            <span>Add Item</span>
          </button>
        )}

        {currentUser && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            paddingLeft: '12px',
            borderLeft: '1px solid var(--grey-200)',
          }}>
            <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--navy-900)' }}>
                {currentUser.full_name}
              </div>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '0.65rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                padding: '1px 6px',
                borderRadius: '4px',
                backgroundColor: badge.bg,
                color: badge.text,
              }}>
                <Shield size={10} />
                {currentUser.role}
              </span>
            </div>

            <button
              onClick={onLogout}
              className="btn btn-secondary btn-sm"
              title="Sign Out"
              style={{ height: '34px', padding: '0 10px' }}
            >
              <LogOut size={14} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
