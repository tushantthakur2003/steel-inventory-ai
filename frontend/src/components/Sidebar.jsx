import React from 'react';
import {
  LayoutDashboard,
  Boxes,
  TrendingDown,
  BarChart3,
  Cpu,
  AlertTriangle,
  FileText,
  Settings,
  Layers,
  ChevronRight,
  Home
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'consumption', label: 'Consumption', icon: TrendingDown },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'ai-forecasting', label: 'AI Forecasting', icon: Cpu, badge: 'Phase 3' },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ activeSection, onSelectSection, onReturnWelcome, lowStockCount = 0, dbEngine = 'sqlite' }) {
  return (
    <aside style={{
      width: '260px',
      backgroundColor: 'var(--navy-950)',
      color: 'var(--white)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      borderRight: '1px solid var(--navy-800)',
      flexShrink: 0,
      minHeight: '100vh',
    }}>
      {/* Brand Header */}
      <div>
        <div style={{
          padding: '24px 20px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '36px',
            height: '36px',
            backgroundColor: 'var(--navy-700)',
            borderRadius: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--white)',
            flexShrink: 0
          }}>
            <Layers size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1rem', letterSpacing: '-0.01em', color: 'var(--white)' }}>
              Steel Inventory AI
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--grey-400)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Plant Operations
            </div>
          </div>
        </div>

        {/* Navigation List */}
        <nav style={{ padding: '16px 12px' }}>
          <div style={{
            fontSize: '0.68rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            color: 'var(--grey-400)',
            padding: '4px 12px 10px',
          }}>
            Main Menu
          </div>

          <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              const showAlertBadge = item.id === 'alerts' && lowStockCount > 0;

              return (
                <li key={item.id}>
                  <button
                    onClick={() => onSelectSection(item.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: isActive ? 'var(--navy-800)' : 'transparent',
                      color: isActive ? 'var(--white)' : 'var(--grey-300)',
                      fontWeight: isActive ? 600 : 400,
                      fontSize: '0.875rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'all 0.15s ease',
                      borderLeft: isActive ? '3px solid #38bdf8' : '3px solid transparent',
                    }}
                    onMouseOver={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                        e.currentTarget.style.color = 'var(--white)';
                      }
                    }}
                    onMouseOut={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = 'var(--grey-300)';
                      }
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Icon size={18} color={isActive ? '#38bdf8' : 'var(--grey-400)'} />
                      <span>{item.label}</span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {showAlertBadge && (
                        <span style={{
                          backgroundColor: 'var(--amber-600)',
                          color: 'var(--white)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: '10px',
                        }}>
                          {lowStockCount}
                        </span>
                      )}
                      {item.badge && (
                        <span style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.1)',
                          color: 'var(--grey-300)',
                          fontSize: '0.65rem',
                          padding: '2px 6px',
                          borderRadius: '4px',
                        }}>
                          {item.badge}
                        </span>
                      )}
                      {isActive && <ChevronRight size={14} color="#38bdf8" />}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Footer / System Status */}
      <div style={{
        padding: '16px',
        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
        backgroundColor: 'rgba(0, 0, 0, 0.15)'
      }}>
        {/* Return to Welcome Screen Button */}
        <button
          onClick={onReturnWelcome}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 12px',
            marginBottom: '12px',
            backgroundColor: 'rgba(255, 255, 255, 0.06)',
            color: 'var(--grey-300)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '6px',
            fontSize: '0.78rem',
            cursor: 'pointer',
            transition: 'background 0.15s ease'
          }}
          onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.12)'}
          onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.06)'}
        >
          <Home size={14} />
          <span>Welcome Screen</span>
        </button>

        {/* Database Status indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem', color: 'var(--grey-400)' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }}></span>
          <span>FastAPI + {dbEngine === 'postgresql' ? 'PostgreSQL' : 'SQLite'} Active</span>
        </div>
      </div>
    </aside>
  );
}
