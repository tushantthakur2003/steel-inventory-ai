import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  Filter,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Layers,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  Info,
  Upload,
  XCircle,
  MinusCircle,
} from 'lucide-react';
import { uploadStockSheet } from '../api';

const fmtQty = (v) =>
  Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 3 });
const fmtNpr = (v) =>
  Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function StatusBadge({ status }) {
  if (status === 'out_of_stock') {
    return (
      <span className="badge badge-low" title="Zero stock for an item with consumption demand" style={{ backgroundColor: '#fee2e2', color: '#991b1b', borderColor: '#fecaca' }}>
        <XCircle size={12} /> Out of Stock
      </span>
    );
  }
  if (status === 'low') {
    return (
      <span className="badge badge-low" title="At or below the 15-day safety stock level">
        <AlertTriangle size={12} /> Low Stock
      </span>
    );
  }
  if (status === 'adequate') {
    return (
      <span className="badge badge-ok" title="Stock above safety level">
        <CheckCircle2 size={12} /> In Stock
      </span>
    );
  }
  return (
    <span className="badge" style={{ backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '0.74rem', gap: '4px' }} title="Zero stock and no consumption in the history period">
      <MinusCircle size={11} /> Nil Stock
    </span>
  );
}

export default function InventoryPage({
  inventory,
  categories,
  onOpenAddModal,
  onDeleteItem,
  onStockSheetImported,
  searchTerm,
  setSearchTerm,
  selectedCategory,
  setSelectedCategory
}) {
  const [sortField, setSortField] = useState('item_code');
  const [sortDirection, setSortDirection] = useState('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [uploadError, setUploadError] = useState(null);
  const fileInputRef = useRef(null);
  const pageSize = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory, statusFilter]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection(field === 'available_quantity' || field === 'closing_value' ? 'desc' : 'asc');
    }
    setCurrentPage(1);
  };

  const handleFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(`Import "${file.name}" as the new Store Stock Sheet?\n\nThis replaces all inventory balances with the closing quantities in this file.`)) return;
    try {
      setIsUploading(true);
      setUploadError(null);
      setUploadResult(null);
      const res = await uploadStockSheet(file);
      setUploadResult(res);
      if (onStockSheetImported) await onStockSheetImported();
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setIsUploading(false);
    }
  };

  const summary = useMemo(() => {
    const s = { total: inventory.length, inStock: 0, low: 0, out: 0, value: 0, asOf: null };
    inventory.forEach((i) => {
      if ((i.available_quantity || 0) > 0) s.inStock += 1;
      if (i.stock_status === 'low') s.low += 1;
      if (i.stock_status === 'out_of_stock') s.out += 1;
      s.value += Number(i.closing_value || 0);
      if (!s.asOf && i.stock_as_of) s.asOf = i.stock_as_of;
    });
    return s;
  }, [inventory]);

  const filteredInventory = inventory.filter((item) => {
    const q = (searchTerm || '').toLowerCase().trim();
    const matchesSearch =
      !q ||
      (item.item_name && item.item_name.toLowerCase().includes(q)) ||
      (item.item_code && item.item_code.toLowerCase().includes(q));
    const matchesCategory =
      !selectedCategory || selectedCategory === 'All' || item.item_category === selectedCategory;
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'in_stock' && (item.available_quantity || 0) > 0) ||
      (statusFilter === 'alerts' && (item.stock_status === 'low' || item.stock_status === 'out_of_stock')) ||
      item.stock_status === statusFilter;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const sortedInventory = [...filteredInventory].sort((a, b) => {
    let aVal = a[sortField] ?? '';
    let bVal = b[sortField] ?? '';
    if (typeof aVal === 'string') {
      aVal = aVal.toLowerCase();
      bVal = String(bVal).toLowerCase();
    }
    if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
    if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
    return 0;
  });

  const totalItems = sortedInventory.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedInventory = sortedInventory.slice(startIndex, endIndex);

  const SortHeader = ({ field, label, align = 'left', width }) => (
    <th style={{ width, textAlign: align, cursor: 'pointer' }} onClick={() => handleSort(field)}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: align === 'right' ? 'flex-end' : 'flex-start' }}>
        <span>{label}</span>
        <ArrowUpDown size={12} />
      </div>
    </th>
  );

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <div>
          <h2 className="page-title">Material & Inventory Master Registry</h2>
          <p className="page-subtitle">
            Store stock sheet balances by item code, godown, unit, and value — with consumption-based safety stock levels
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          {onStockSheetImported && (
            <>
              <input ref={fileInputRef} type="file" accept=".xlsx,.xlsm,.xls" style={{ display: 'none' }} onChange={handleFileChosen} />
              <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
                <Upload size={16} />
                <span>{isUploading ? 'Importing Stock Sheet…' : 'Upload Stock Sheet'}</span>
              </button>
            </>
          )}
          {onOpenAddModal && (
            <button className="btn btn-primary" onClick={onOpenAddModal}>
              <Plus size={16} />
              <span>Add New Material</span>
            </button>
          )}
        </div>
      </div>

      {uploadError && (
        <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderLeft: '4px solid #dc2626', borderRadius: '6px', padding: '12px 16px', marginBottom: '16px', fontSize: '0.85rem', color: '#991b1b' }}>
          <strong>Stock sheet import failed:</strong> {uploadError}
        </div>
      )}
      {uploadResult && (
        <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderLeft: '4px solid #16a34a', borderRadius: '6px', padding: '12px 16px', marginBottom: '16px', fontSize: '0.85rem', color: '#166534' }}>
          <strong>Stock sheet imported:</strong> {uploadResult.items_imported.toLocaleString()} items from {uploadResult.rows_read.toLocaleString()} godown rows
          (stock as of {uploadResult.stock_as_of}) · Closing value NPR {fmtNpr(uploadResult.total_closing_value)} ·
          {' '}{uploadResult.consumption_transactions_linked.toLocaleString()} consumption records linked.
        </div>
      )}

      {/* Stock sheet provenance */}
      <div style={{
        backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderLeft: '4px solid #3b82f6',
        borderRadius: '6px', padding: '12px 16px', marginBottom: '16px', display: 'flex',
        alignItems: 'center', justifyContent: 'space-between', fontSize: '0.825rem', color: '#334155', flexWrap: 'wrap', gap: '10px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Info size={18} color="#2563eb" />
          <span>
            <strong>Store Stock Sheet{summary.asOf ? ` as of ${summary.asOf}` : ''}:</strong>{' '}
            {summary.total.toLocaleString()} items · {summary.inStock.toLocaleString()} in stock ·{' '}
            <span style={{ color: '#b45309', fontWeight: 600 }}>{summary.low} low</span> ·{' '}
            <span style={{ color: '#b91c1c', fontWeight: 600 }}>{summary.out} out of stock</span> · Closing value NPR {fmtNpr(summary.value)}
          </span>
        </div>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          Min Stock Level = 15 days of average monthly consumption
        </span>
      </div>

      <div className="table-container">
        <div className="table-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div className="search-box">
              <Search size={16} color="var(--grey-400)" />
              <input
                type="text"
                placeholder="Search item code, name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={15} color="var(--grey-500)" />
              <select className="filter-select" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}>
                <option value="All">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <select className="filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Stock Status</option>
              <option value="in_stock">In Stock (qty &gt; 0)</option>
              <option value="alerts">Low + Out of Stock</option>
              <option value="low">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="zero_no_demand">Nil Stock (no demand)</option>
            </select>
          </div>

          <div style={{ fontSize: '0.825rem', color: 'var(--grey-500)' }}>
            Showing <strong>{totalItems.toLocaleString()}</strong> items (50 per page)
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <SortHeader field="item_code" label="Item Code" width="120px" />
                <SortHeader field="item_name" label="Item Name" />
                <SortHeader field="item_category" label="Item Sch-L2 Name" width="170px" />
                <th style={{ width: '70px', textAlign: 'center' }}>Um</th>
                <SortHeader field="opening_quantity" label="Opening Qty" align="right" width="115px" />
                <SortHeader field="available_quantity" label="Closing Qty" align="right" width="115px" />
                <SortHeader field="closing_value" label="Closing Value" align="right" width="135px" />
                <SortHeader field="minimum_stock_level" label="Min Stock" align="right" width="100px" />
                <th style={{ width: '120px', textAlign: 'center' }}>Status</th>
                {onDeleteItem && <th style={{ width: '60px', textAlign: 'center' }}>Action</th>}
              </tr>
            </thead>
            <tbody>
              {paginatedInventory.length === 0 ? (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--grey-500)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Layers size={32} color="var(--grey-400)" />
                      <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>No inventory items found</div>
                      <div style={{ fontSize: '0.8rem' }}>Try clearing your search, category or status filter.</div>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedInventory.map((item) => {
                  const isAlert = item.stock_status === 'low' || item.stock_status === 'out_of_stock';
                  const godowns = (item.godown_breakdown || []).filter(
                    (g) => Number(g.closing_qty) !== 0 || Number(g.opening_qty) !== 0 || Number(g.closing_value) !== 0
                  );
                  const isExpanded = expandedId === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <tr>
                        <td className="font-mono" style={{ fontWeight: 600, color: 'var(--navy-900)', fontSize: '0.8rem' }}>
                          {item.item_code}
                        </td>
                        <td style={{ fontWeight: 500 }}>
                          <div style={{ color: 'var(--navy-950)' }}>{item.item_name}</div>
                          {(item.godown_breakdown || []).length > 0 && (
                            <button
                              onClick={() => setExpandedId(isExpanded ? null : item.id)}
                              style={{ background: 'none', border: 'none', padding: 0, marginTop: '2px', cursor: 'pointer', color: '#2563eb', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                            >
                              <ChevronDown size={12} style={{ transform: isExpanded ? 'rotate(180deg)' : 'none' }} />
                              {godowns.length} godown{godowns.length === 1 ? '' : 's'} with stock
                              {item.avg_monthly_consumption > 0 && ` · Avg use ${fmtQty(item.avg_monthly_consumption)} ${item.unit_of_measurement}/mo`}
                            </button>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-category">{item.item_category}</span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="badge badge-unit">{item.unit_of_measurement}</span>
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)', fontSize: '0.85rem' }}>
                          {item.opening_quantity == null ? '—' : fmtQty(item.opening_quantity)}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.9rem', color: isAlert ? 'var(--amber-800)' : 'var(--navy-950)' }}>
                          {fmtQty(item.available_quantity)}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: '0.85rem' }}>
                          {item.closing_value == null ? '—' : fmtNpr(item.closing_value)}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)', fontSize: '0.85rem' }}>
                          {(item.minimum_stock_level || 0) > 0 ? fmtQty(item.minimum_stock_level) : <span style={{ color: 'var(--grey-400)' }}>—</span>}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <StatusBadge status={item.stock_status} />
                        </td>
                        {onDeleteItem && (
                          <td style={{ textAlign: 'center' }}>
                            <button
                              onClick={() => onDeleteItem(item.id, item.item_name)}
                              className="btn-danger-outline"
                              title="Delete Item"
                              style={{ borderRadius: '4px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', padding: 0 }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan="10" style={{ backgroundColor: '#f8fafc', padding: '8px 16px 12px 136px' }}>
                            <table style={{ fontSize: '0.78rem', borderCollapse: 'collapse', minWidth: '520px' }}>
                              <thead>
                                <tr style={{ color: '#64748b', textAlign: 'left' }}>
                                  <th style={{ padding: '4px 12px 4px 0' }}>Godown Name</th>
                                  <th style={{ padding: '4px 12px', textAlign: 'right' }}>Opening Qty</th>
                                  <th style={{ padding: '4px 12px', textAlign: 'right' }}>Closing Qty</th>
                                  <th style={{ padding: '4px 0 4px 12px', textAlign: 'right' }}>Closing Value</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(item.godown_breakdown || []).map((g, idx) => (
                                  <tr key={idx} style={{ color: Number(g.closing_qty) > 0 ? '#0f172a' : '#94a3b8' }}>
                                    <td style={{ padding: '3px 12px 3px 0' }}>{g.godown}</td>
                                    <td className="font-mono" style={{ padding: '3px 12px', textAlign: 'right' }}>{fmtQty(g.opening_qty)}</td>
                                    <td className="font-mono" style={{ padding: '3px 12px', textAlign: 'right', fontWeight: 600 }}>{fmtQty(g.closing_qty)}</td>
                                    <td className="font-mono" style={{ padding: '3px 0 3px 12px', textAlign: 'right' }}>{fmtNpr(g.closing_value)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div style={{
            padding: '12px 18px', borderTop: '1px solid var(--grey-200)', display: 'flex', alignItems: 'center',
            justifyContent: 'space-between', backgroundColor: 'var(--grey-50)', flexWrap: 'wrap', gap: '10px'
          }}>
            <div style={{ fontSize: '0.825rem', color: 'var(--grey-600)' }}>
              Showing <strong>{startIndex + 1}</strong> – <strong>{endIndex}</strong> of <strong>{totalItems.toLocaleString()}</strong> items (Page {safeCurrentPage} of {totalPages})
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setCurrentPage(1)} disabled={safeCurrentPage === 1} style={{ padding: '4px 8px' }} title="First Page">
                <ChevronsLeft size={14} />
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={safeCurrentPage === 1} style={{ padding: '4px 8px' }} title="Previous Page">
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>
              <span style={{ fontSize: '0.825rem', padding: '0 8px', color: 'var(--navy-900)', fontWeight: 600 }}>
                Page {safeCurrentPage} / {totalPages}
              </span>
              <button className="btn btn-secondary btn-sm" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={safeCurrentPage === totalPages} style={{ padding: '4px 8px' }} title="Next Page">
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setCurrentPage(totalPages)} disabled={safeCurrentPage === totalPages} style={{ padding: '4px 8px' }} title="Last Page">
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
