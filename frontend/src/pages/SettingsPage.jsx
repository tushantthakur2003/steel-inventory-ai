import React, { useState } from 'react';
import { Settings, Database, RefreshCcw, Server, ShieldCheck, Check } from 'lucide-react';
import { resetDemoData } from '../api';

export default function SettingsPage({ onResetSuccess }) {
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState('');

  const handleReset = async () => {
    if (!window.confirm('Reset database back to standard sample demo items?')) return;
    try {
      setResetting(true);
      await resetDemoData();
      setMessage('Database successfully reset to demo data!');
      if (onResetSuccess) onResetSuccess();
      setTimeout(() => setMessage(''), 4000);
    } catch (err) {
      setMessage('Failed to reset demo data: ' + err.message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <div>
          <h2 className="page-title">System & Warehouse Settings</h2>
          <p className="page-subtitle">
            Database parameters, API connections, and environment configuration
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px' }}>
        {/* Environment & Backend Card */}
        <div className="content-card">
          <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Server size={18} color="var(--navy-700)" />
            Architecture & Database
          </h3>
          <p className="content-card-desc">Current execution runtime specifications</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Backend Engine</span>
              <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>Python FastAPI (Uvicorn)</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Database Engine</span>
              <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>SQLite (Local Disk Storage)</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Frontend Framework</span>
              <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>React 19 + Vite 6</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Application Phase</span>
              <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>Phase 1 (Working Foundation)</span>
            </div>
          </div>
        </div>

        {/* Demo Data Management Card */}
        <div className="content-card">
          <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Database size={18} color="var(--navy-700)" />
            Demo Data Controls
          </h3>
          <p className="content-card-desc">Restore or reset the initial sample inventory records</p>

          {message && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '6px',
              color: '#065f46',
              fontSize: '0.825rem',
              marginBottom: '16px'
            }}>
              <Check size={16} />
              <span>{message}</span>
            </div>
          )}

          <div style={{
            padding: '14px',
            backgroundColor: 'var(--grey-50)',
            borderRadius: '6px',
            border: '1px solid var(--grey-200)',
            marginBottom: '16px',
            fontSize: '0.825rem',
            color: 'var(--grey-600)',
            lineHeight: 1.5
          }}>
            Click below to restore the baseline sample records (Rebars, HRC Coils, I-Beams, CRC Sheets, Channels, Stainless Bars, etc.) in your SQLite database.
          </div>

          <button
            onClick={handleReset}
            className="btn btn-secondary"
            disabled={resetting}
          >
            <RefreshCcw size={15} className={resetting ? 'animate-spin' : ''} />
            <span>{resetting ? 'Resetting Database...' : 'Restore Sample Demo Data'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
