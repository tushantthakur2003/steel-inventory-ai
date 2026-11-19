import React, { useState, useEffect } from 'react';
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
  Info
} from 'lucide-react';

export default function InventoryPage({
  inventory,
  categories,
  onOpenAddModal,
  onDeleteItem,
  searchTerm,
  setSearchTerm,
  selectedCategory,
  setSelectedCategory
}) {
  const [sortField, setSortField] = useState('id');
  const [sortDirection, setSortDirection] = useState('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  // Reset to first page when search query or category filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedCategory]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  // Dual-field client filter (by item name or item code)
  const filteredInventory = inventory.filter((item) => {
    if (!searchTerm.trim() && (!selectedCategory || selectedCategory === 'All')) return true;
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (item.item_name && item.item_name.toLowerCase().includes(q)) ||
      (item.item_code && item.item_code.toLowerCase().includes(q));
    const matchesCategory =
      !selectedCategory || selectedCategory === 'All' || item.item_category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const sortedInventory = [...filteredInventory].sort((a, b) => {
    let aVal = a[sortField];
    let bVal = b[sortField];

    if (typeof aVal === 'string') {
      aVal = aVal.toLowerCase();
      bVal = bVal.toLowerCase();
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

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="page-header">
        <div>
          <h2 className="page-title">Material & Inventory Master Registry</h2>
          <p className="page-subtitle">
            Central repository of company materials, grades, units, and inventory tracking
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-primary" onClick={onOpenAddModal}>
            <Plus size={16} />
            <span>Add New Material</span>
          </button>
        </div>
      </div>

      {/* Catalog Provenance Notice */}
      <div style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderLeft: '4px solid #3b82f6',
        borderRadius: '6px',
        padding: '12px 16px',
        marginBottom: '16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontSize: '0.825rem',
        color: '#334155'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Info size={18} color="#2563eb" />
          <span>
            <strong>Authentic Ledger Active:</strong> 1,112 items from company ERP are marked <em>Pending Audit</em> (consumption tracked, physical balance pending warehouse audit). 17 prototype items are explicitly tagged <em>Prototype Seed</em> and isolated from live valuation.
          </span>
        </div>
        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b' }}>
          1,129 Total SKUs
        </span>
      </div>

      {/* Table Container */}
      <div className="table-container">
        {/* Table Toolbar */}
        <div className="table-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {/* Search Box */}
            <div className="search-box">
              <Search size={16} color="var(--grey-400)" />
              <input
                type="text"
                placeholder="Search item code, name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            {/* Category Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={15} color="var(--grey-500)" />
              <select
                className="filter-select"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                <option value="All">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ fontSize: '0.825rem', color: 'var(--grey-500)' }}>
            Showing <strong>{totalItems.toLocaleString()}</strong> items in SQLite registry (50 per page)
          </div>
        </div>

        {/* The 7 Required Columns Table */}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '130px', cursor: 'pointer' }} onClick={() => handleSort('id')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Serial Number</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th style={{ width: '130px', cursor: 'pointer' }} onClick={() => handleSort('item_code')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Item Code</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th style={{ cursor: 'pointer' }} onClick={() => handleSort('item_name')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Item Name</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th style={{ width: '160px', cursor: 'pointer' }} onClick={() => handleSort('item_category')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Item Category</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th style={{ width: '80px', textAlign: 'center' }}>Unit</th>
                <th style={{ width: '150px', textAlign: 'right', cursor: 'pointer' }} onClick={() => handleSort('available_quantity')}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                    <span>Available Qty</span>
                    <ArrowUpDown size={12} />
                  </div>
                </th>
                <th style={{ width: '150px', textAlign: 'right' }}>Min Stock Level</th>
                <th style={{ width: '110px', textAlign: 'center' }}>Stock Status</th>
                <th style={{ width: '70px', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedInventory.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--grey-500)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Layers size={32} color="var(--grey-400)" />
                      <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>No inventory items found</div>
                      <div style={{ fontSize: '0.8rem' }}>Try clearing your search or category filter, or add a new material.</div>
                      <button className="btn btn-secondary btn-sm" style={{ marginTop: '8px' }} onClick={onOpenAddModal}>
                        <Plus size={14} />
                        <span>Add First Material</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedInventory.map((item) => {
                  const isPrototype = !/^JAG-\d{4}$/.test(item.item_code);
                  const hasStockTracking = Boolean(
                    (item.available_quantity && item.available_quantity > 0) ||
                    (item.minimum_stock_level && item.minimum_stock_level > 0)
                  );
                  const isLow = hasStockTracking && (item.minimum_stock_level || 0) > 0 && (item.available_quantity || 0) <= item.minimum_stock_level;

                  return (
                    <tr key={item.id} style={{ backgroundColor: isPrototype ? '#fffdfa' : undefined }}>
                      {/* Column 1: Serial Number */}
                      <td className="font-mono" style={{ fontWeight: 600, color: 'var(--navy-700)', fontSize: '0.8rem' }}>
                        {item.serial_number || `STL-${String(item.id).padStart(4, '0')}`}
                      </td>

                      {/* Column 2: Item Code */}
                      <td className="font-mono" style={{ fontWeight: 600, color: 'var(--navy-900)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>{item.item_code}</span>
                          {isPrototype && (
                            <span
                              className="badge"
                              style={{
                                backgroundColor: '#fef3c7',
                                color: '#92400e',
                                fontSize: '0.65rem',
                                padding: '1px 5px',
                                borderRadius: '4px',
                                fontWeight: 700
                              }}
                              title="Phase 1 Prototype Reference Record"
                            >
                              Prototype
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column 3: Item Name */}
                      <td style={{ fontWeight: 500 }}>
                        <div style={{ color: 'var(--navy-950)' }}>{item.item_name}</div>
                      </td>

                      {/* Column 4: Item Category */}
                      <td>
                        <span className="badge badge-category">{item.item_category}</span>
                      </td>

                      {/* Column 5: Unit of Measurement */}
                      <td style={{ textAlign: 'center' }}>
                        <span className="badge badge-unit">{item.unit_of_measurement}</span>
                      </td>

                      {/* Column 6: Available Quantity */}
                      <td className="font-mono" style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                        color: isLow ? 'var(--amber-800)' : 'var(--navy-950)'
                      }}>
                        {isPrototype && hasStockTracking ? (
                          <div>
                            <div>{Number(item.available_quantity).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}</div>
                            <div style={{ fontSize: '0.68rem', color: '#b45309', fontWeight: 500 }}>Seed Balance</div>
                          </div>
                        ) : hasStockTracking ? (
                          Number(item.available_quantity).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 })
                        ) : (
                          <span style={{ color: 'var(--grey-500)', fontSize: '0.78rem', fontStyle: 'italic', fontWeight: 500 }} title="Physical warehouse balance pending stock-take">
                            Pending Audit
                          </span>
                        )}
                      </td>

                      {/* Column 7: Minimum Stock Level */}
                      <td className="font-mono" style={{ textAlign: 'right', color: 'var(--grey-600)', fontSize: '0.85rem' }}>
                        {hasStockTracking && (item.minimum_stock_level || 0) > 0 ? (
                          Number(item.minimum_stock_level).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 })
                        ) : (
                          <span style={{ color: 'var(--grey-400)', fontSize: '0.8rem' }}>—</span>
                        )}
                      </td>

                      {/* Status indicator */}
                      <td style={{ textAlign: 'center' }}>
                        {isPrototype ? (
                          <span
                            className="badge"
                            style={{
                              backgroundColor: '#fef3c7',
                              color: '#92400e',
                              fontSize: '0.74rem',
                              gap: '4px',
                              border: '1px solid #fde68a'
                            }}
                            title="Phase 1 prototype reference model — not audited warehouse stock"
                          >
                            <Info size={11} color="#92400e" />
                            Prototype Seed
                          </span>
                        ) : !hasStockTracking ? (
                          <span className="badge" style={{ backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '0.74rem', gap: '4px' }} title="Historical consumption journal active; warehouse stock balance pending audit">
                            <Info size={11} color="#64748b" />
                            Pending Audit
                          </span>
                        ) : isLow ? (
                          <span className="badge badge-low" title="Below minimum stock threshold">
                            <AlertTriangle size={12} />
                            Low Stock
                          </span>
                        ) : (
                          <span className="badge badge-ok" title="Stock level healthy">
                            <CheckCircle2 size={12} />
                            Adequate
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          onClick={() => onDeleteItem(item.id, item.item_name)}
                          className="btn-danger-outline"
                          title="Delete Item"
                          style={{
                            borderRadius: '4px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '28px',
                            height: '28px',
                            padding: 0
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Client-Side Pagination Bar */}
        {totalPages > 1 && (
          <div style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--grey-200)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'var(--grey-50)',
            flexWrap: 'wrap',
            gap: '10px'
          }}>
            <div style={{ fontSize: '0.825rem', color: 'var(--grey-600)' }}>
              Showing <strong>{startIndex + 1}</strong> – <strong>{endIndex}</strong> of <strong>{totalItems.toLocaleString()}</strong> items (Page {safeCurrentPage} of {totalPages})
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage(1)}
                disabled={safeCurrentPage === 1}
                style={{ padding: '4px 8px' }}
                title="First Page"
              >
                <ChevronsLeft size={14} />
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safeCurrentPage === 1}
                style={{ padding: '4px 8px' }}
                title="Previous Page"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>

              <span style={{ fontSize: '0.825rem', padding: '0 8px', color: 'var(--navy-900)', fontWeight: 600 }}>
                Page {safeCurrentPage} / {totalPages}
              </span>

              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage === totalPages}
                style={{ padding: '4px 8px' }}
                title="Next Page"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safeCurrentPage === totalPages}
                style={{ padding: '4px 8px' }}
                title="Last Page"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
