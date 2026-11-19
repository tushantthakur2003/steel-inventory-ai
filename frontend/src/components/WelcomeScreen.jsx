import React from 'react';
import { ArrowRight, Layers, ShieldCheck, Database, CheckCircle2 } from 'lucide-react';

export default function WelcomeScreen({ onStart }) {
  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: 'var(--beige-100)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '32px 24px',
      color: 'var(--navy-900)'
    }}>
      {/* Top Header Bar */}
      <header style={{
        maxWidth: '1200px',
        width: '100%',
        margin: '0 auto',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: '20px',
        borderBottom: '1px solid var(--grey-200)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            backgroundColor: 'var(--navy-900)',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--white)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <Layers size={22} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--navy-900)', letterSpacing: '-0.02em' }}>
              Steel Inventory AI
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--grey-500)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Industrial Grade Systems
            </div>
          </div>
        </div>

        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 14px',
          backgroundColor: 'var(--white)',
          border: '1px solid var(--grey-300)',
          borderRadius: '20px',
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--navy-700)'
        }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10b981' }}></span>
          Phase 1: Working System Active
        </div>
      </header>

      {/* Main Hero Container */}
      <main style={{
        maxWidth: '1100px',
        width: '100%',
        margin: '40px auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
      }}>
        {/* Steel Badge */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 16px',
          backgroundColor: 'var(--navy-50)',
          border: '1px solid var(--navy-100)',
          borderRadius: '6px',
          color: 'var(--navy-700)',
          fontSize: '0.825rem',
          fontWeight: 600,
          marginBottom: '20px'
        }}>
          <ShieldCheck size={16} />
          Enterprise Steel Supply Chain & Stock Management
        </div>

        {/* Title */}
        <h1 style={{
          fontSize: '3rem',
          fontWeight: 800,
          color: 'var(--navy-950)',
          letterSpacing: '-0.03em',
          lineHeight: 1.15,
          marginBottom: '18px',
          maxWidth: '850px'
        }}>
          Steel Inventory AI
        </h1>

        {/* Welcome Message */}
        <p style={{
          fontSize: '1.125rem',
          color: 'var(--grey-600)',
          maxWidth: '720px',
          lineHeight: 1.6,
          marginBottom: '36px'
        }}>
          Welcome to the Steel Inventory AI management platform. Built specifically for industrial
          stock control, this system provides real-time tracking for rebars, coils, structural beams,
          and specialty alloys with automated serial numbering and minimum threshold monitoring.
        </p>

        {/* Start Button */}
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <button
            onClick={onStart}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: 'var(--navy-900)',
              color: 'var(--white)',
              padding: '16px 36px',
              fontSize: '1.05rem',
              fontWeight: 700,
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 8px 20px -4px rgba(15, 31, 56, 0.25)',
              transition: 'transform 0.15s ease, background-color 0.15s ease',
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--navy-800)';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.backgroundColor = 'var(--navy-900)';
              e.currentTarget.style.transform = 'translateY(0)';
            }}
          >
            <span>Start Application</span>
            <ArrowRight size={20} />
          </button>
        </div>

        {/* 3 Pillar Highlights */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '24px',
          width: '100%',
          marginTop: '60px',
          textAlign: 'left'
        }}>
          <div style={{
            backgroundColor: 'var(--white)',
            border: '1px solid var(--grey-200)',
            borderRadius: '10px',
            padding: '24px',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '6px',
              backgroundColor: 'var(--navy-50)',
              color: 'var(--navy-700)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '14px'
            }}>
              <Database size={18} />
            </div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '8px' }}>
              Live SQLite Database
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--grey-500)', lineHeight: 1.5 }}>
              Powered by Python FastAPI and SQLite for instant, persistent storage of stock levels, minimum reorder thresholds, and serial numbers.
            </p>
          </div>

          <div style={{
            backgroundColor: 'var(--white)',
            border: '1px solid var(--grey-200)',
            borderRadius: '10px',
            padding: '24px',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '6px',
              backgroundColor: 'var(--navy-50)',
              color: 'var(--navy-700)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '14px'
            }}>
              <CheckCircle2 size={18} />
            </div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '8px' }}>
              Automated Reorder Alerts
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--grey-500)', lineHeight: 1.5 }}>
              Real-time threshold alerts highlight low stock items automatically to prevent plant downtime and material stockouts.
            </p>
          </div>

          <div style={{
            backgroundColor: 'var(--white)',
            border: '1px solid var(--grey-200)',
            borderRadius: '10px',
            padding: '24px',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '6px',
              backgroundColor: 'var(--navy-50)',
              color: 'var(--navy-700)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '14px'
            }}>
              <Layers size={18} />
            </div>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '8px' }}>
              Clean Industrial Workflow
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--grey-500)', lineHeight: 1.5 }}>
              Engineered with a minimalist navy and soft beige color scheme, tailored specifically for warehouse operators and plant managers.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer style={{
        maxWidth: '1200px',
        width: '100%',
        margin: '0 auto',
        paddingTop: '20px',
        borderTop: '1px solid var(--grey-200)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        fontSize: '0.8rem',
        color: 'var(--grey-500)',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div>Steel Inventory AI © 2026 • Enterprise Stock Foundation</div>
        <div>FastAPI & SQLite • React & Vite Architecture</div>
      </footer>
    </div>
  );
}
