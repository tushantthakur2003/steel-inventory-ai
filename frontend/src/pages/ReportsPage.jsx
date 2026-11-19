import React, { useState, useEffect } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Download,
  Calendar,
  Building2,
  Filter,
  CheckCircle2,
  Layers,
  Printer
} from 'lucide-react';
import {
  fetchAnalyticsFilters,
  getExcelExportUrl,
  getCsvExportUrl,
  getPdfExportUrl,
} from '../api';

export default function ReportsPage() {
  const [filterOptions, setFilterOptions] = useState({
    units: [],
    plants: [],
    cost_centres: [],
    date_min: '',
    date_max: '',
    total_transactions: 0,
  });

  const [selectedUnit, setSelectedUnit] = useState('All');
  const [selectedPlant, setSelectedPlant] = useState('All');
  const [selectedCostCentre, setSelectedCostCentre] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const opts = await fetchAnalyticsFilters();
        if (opts.has_data) {
          setFilterOptions(opts);
          if (opts.units.length > 0 && selectedUnit === 'All') {
            setSelectedUnit(opts.units[0]);
          }
        }
      } catch (err) {
        console.warn('Failed to load filter options:', err);
      }
    }
    load();
  }, [selectedUnit]);

  const filterParams = {
    unit: selectedUnit,
    plant: selectedPlant,
    cost_centre: selectedCostCentre,
    date_from: dateFrom,
    date_to: dateTo,
  };

  const reports = [
    {
      id: 'audit-pdf',
      title: 'Executive Steel Consumption Audit Report',
      format: 'PDF Document',
      badge: 'Official PDF',
      badgeColor: '#dc2626',
      desc: 'Formal corporate consumption audit with plant breakdown, Top 20 items velocity, and monthly consumption ledger. Designed for operations reviews and executive sign-off.',
      icon: Printer,
      actions: [
        {
          label: 'Download PDF Report',
          url: getPdfExportUrl(filterParams),
          type: 'pdf',
          btnClass: 'btn-primary',
        },
      ],
    },
    {
      id: 'excel-master',
      title: 'Complete Historical Consumption Analysis Workbook',
      format: 'Excel Spreadsheet (.xlsx)',
      badge: 'Multi-Tab Excel',
      badgeColor: '#059669',
      desc: 'Comprehensive multi-tab Excel workbook containing: (1) Top Consumed Items Summary with trends, (2) Monthly Consumption Matrix, (3) Plant Allocations, and (4) Filtered Raw Transaction Journal.',
      icon: FileSpreadsheet,
      actions: [
        {
          label: 'Download Excel Workbook',
          url: getExcelExportUrl(filterParams),
          type: 'excel',
          btnClass: 'btn-primary',
        },
      ],
    },
    {
      id: 'monthly-csv',
      title: 'Monthly Consumption & Burn Rate Ledger',
      format: 'CSV File (.csv)',
      badge: 'Monthly CSV',
      badgeColor: '#0284c7',
      desc: 'Aggregated monthly consumption volume, transaction count, and total monetary value for the active unit of measurement. Suitable for external financial models.',
      icon: Download,
      actions: [
        {
          label: 'Download Monthly CSV',
          url: getCsvExportUrl('monthly', filterParams),
          type: 'csv',
          btnClass: 'btn-secondary',
        },
      ],
    },
    {
      id: 'plants-csv',
      title: 'Plant & Cost Centre Allocation Summary',
      format: 'CSV File (.csv)',
      badge: 'Departmental CSV',
      badgeColor: '#d97706',
      desc: 'Volume distribution grouped by manufacturing plant, rolling mill yard, and departmental cost centre code.',
      icon: Building2,
      actions: [
        {
          label: 'Download Plant CSV',
          url: getCsvExportUrl('plants', filterParams),
          type: 'csv',
          btnClass: 'btn-secondary',
        },
      ],
    },
    {
      id: 'raw-csv',
      title: 'Raw Transaction Journal Export',
      format: 'CSV File (.csv)',
      badge: 'Raw Data CSV',
      badgeColor: '#475569',
      desc: 'Line-by-line export of all verified historical issue transactions with posting dates, item codes, descriptions, quantities, plants, and values.',
      icon: FileText,
      actions: [
        {
          label: 'Download Raw Transactions CSV',
          url: getCsvExportUrl('transactions', filterParams),
          type: 'csv',
          btnClass: 'btn-secondary',
        },
      ],
    },
  ];

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="page-header">
        <div>
          <h2 className="page-title">Compliance, Audit & Consumption Reports</h2>
          <p className="page-subtitle">
            Export verified consumption analysis into production-ready Excel workbooks, CSV journals, and PDF audit dossiers
          </p>
        </div>

        {filterOptions.total_transactions > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 14px',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            borderRadius: '6px',
            fontSize: '0.8rem',
            color: '#065f46',
            fontWeight: 600
          }}>
            <CheckCircle2 size={16} />
            <span>Database Status: {filterOptions.total_transactions} verified transactions ready</span>
          </div>
        )}
      </div>

      {/* Filter Parameters Widget */}
      <div className="content-card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Filter size={16} color="var(--navy-700)" />
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--navy-900)' }}>
            Report Export Parameters & Scope
          </h3>
        </div>

        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Unit selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--grey-600)' }}>Unit of Measure:</span>
            <select
              className="filter-select"
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
            >
              {filterOptions.units.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
          </div>

          {/* Plant selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--grey-600)' }}>Plant / Location:</span>
            <select
              className="filter-select"
              value={selectedPlant}
              onChange={(e) => setSelectedPlant(e.target.value)}
            >
              <option value="All">All Plants & Yards</option>
              {filterOptions.plants.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          {/* Cost Centre selector */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--grey-600)' }}>Cost Centre:</span>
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

          {/* Date range */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--grey-600)' }}>From Date:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: '4px', border: '1px solid var(--grey-300)', fontSize: '0.8rem' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--grey-600)' }}>To Date:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: '4px', border: '1px solid var(--grey-300)', fontSize: '0.8rem' }}
            />
          </div>
        </div>
      </div>

      {/* Reports Cards Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {reports.map((rep) => {
          const Icon = rep.icon;
          return (
            <div
              key={rep.id}
              style={{
                backgroundColor: 'var(--white)',
                border: '1px solid var(--grey-200)',
                borderRadius: '8px',
                padding: '20px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '16px',
                boxShadow: 'var(--shadow-sm)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', maxWidth: '750px' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--navy-50)',
                  color: 'var(--navy-700)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: '2px'
                }}>
                  <Icon size={20} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-900)' }}>
                      {rep.title}
                    </h4>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: `${rep.badgeColor}15`,
                        color: rep.badgeColor,
                        border: `1px solid ${rep.badgeColor}35`,
                      }}
                    >
                      {rep.badge}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.825rem', color: 'var(--grey-500)', lineHeight: 1.5 }}>
                    {rep.desc}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', gap: '8px' }}>
                {rep.actions.map((act) => (
                  <a
                    key={act.label}
                    href={act.url}
                    className={`btn ${act.btnClass} btn-sm`}
                    download={act.type !== 'pdf'}
                    target={act.type === 'pdf' ? '_blank' : undefined}
                    rel="noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={14} />
                    <span>{act.label}</span>
                  </a>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
