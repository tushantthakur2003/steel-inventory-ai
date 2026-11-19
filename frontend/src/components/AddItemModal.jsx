import React, { useState } from 'react';
import { X, Plus, AlertCircle } from 'lucide-react';

const CATEGORIES = [
  'Rebars & Rods',
  'Flat Products',
  'Structural Steel',
  'Coated Sheets',
  'Specialty & Alloy',
  'Pipes & Sections',
  'Wire & Fasteners'
];

const UNITS = ['MT', 'KG', 'PCS', 'MTR', 'TON'];

export default function AddItemModal({ isOpen, onClose, onSave }) {
  const [formData, setFormData] = useState({
    item_code: '',
    item_name: '',
    item_category: 'Structural Steel',
    unit_of_measurement: 'MT',
    available_quantity: '',
    minimum_stock_level: '',
  });

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.item_code.trim()) {
      setError('Item code is required.');
      return;
    }
    if (!formData.item_name.trim()) {
      setError('Item name is required.');
      return;
    }
    if (formData.available_quantity === '' || isNaN(formData.available_quantity)) {
      setError('Please provide a valid available quantity.');
      return;
    }
    if (formData.minimum_stock_level === '' || isNaN(formData.minimum_stock_level)) {
      setError('Please provide a valid minimum stock level.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSave({
        item_code: formData.item_code.trim().toUpperCase(),
        item_name: formData.item_name.trim(),
        item_category: formData.item_category,
        unit_of_measurement: formData.unit_of_measurement,
        available_quantity: parseFloat(formData.available_quantity),
        minimum_stock_level: parseFloat(formData.minimum_stock_level),
      });
      // Reset form
      setFormData({
        item_code: '',
        item_name: '',
        item_category: 'Structural Steel',
        unit_of_measurement: 'MT',
        available_quantity: '',
        minimum_stock_level: '',
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save item. Make sure item code is unique.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div>
            <h3>Add New Steel Inventory Item</h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--grey-300)', marginTop: '2px' }}>
              Serial number will be automatically generated upon entry.
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '6px',
                color: '#b91c1c',
                fontSize: '0.825rem',
                marginBottom: '18px'
              }}>
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-grid">
              {/* Item Code */}
              <div className="form-group">
                <label className="form-label" htmlFor="item_code">
                  Item Code *
                </label>
                <input
                  id="item_code"
                  type="text"
                  name="item_code"
                  value={formData.item_code}
                  onChange={handleChange}
                  placeholder="e.g. STL-PL-020"
                  className="form-input font-mono"
                  required
                />
              </div>

              {/* Category */}
              <div className="form-group">
                <label className="form-label" htmlFor="item_category">
                  Item Category *
                </label>
                <select
                  id="item_category"
                  name="item_category"
                  value={formData.item_category}
                  onChange={handleChange}
                  className="form-input"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Item Name */}
              <div className="form-group full-width">
                <label className="form-label" htmlFor="item_name">
                  Item Name / Specification *
                </label>
                <input
                  id="item_name"
                  type="text"
                  name="item_name"
                  value={formData.item_name}
                  onChange={handleChange}
                  placeholder="e.g. Structural Steel Plate 20mm Mild Steel IS2062"
                  className="form-input"
                  required
                />
              </div>

              {/* Unit of Measurement */}
              <div className="form-group">
                <label className="form-label" htmlFor="unit_of_measurement">
                  Unit of Measurement *
                </label>
                <select
                  id="unit_of_measurement"
                  name="unit_of_measurement"
                  value={formData.unit_of_measurement}
                  onChange={handleChange}
                  className="form-input"
                >
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
              </div>

              {/* Available Quantity */}
              <div className="form-group">
                <label className="form-label" htmlFor="available_quantity">
                  Available Quantity *
                </label>
                <input
                  id="available_quantity"
                  type="number"
                  step="any"
                  min="0"
                  name="available_quantity"
                  value={formData.available_quantity}
                  onChange={handleChange}
                  placeholder="0.00"
                  className="form-input font-mono"
                  required
                />
              </div>

              {/* Minimum Stock Level */}
              <div className="form-group full-width">
                <label className="form-label" htmlFor="minimum_stock_level">
                  Minimum Stock Level (Alert Threshold) *
                </label>
                <input
                  id="minimum_stock_level"
                  type="number"
                  step="any"
                  min="0"
                  name="minimum_stock_level"
                  value={formData.minimum_stock_level}
                  onChange={handleChange}
                  placeholder="0.00"
                  className="form-input font-mono"
                  required
                />
                <span style={{ fontSize: '0.725rem', color: 'var(--grey-500)', marginTop: '2px' }}>
                  A low-stock alert will trigger whenever available stock drops below or matches this value.
                </span>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              <Plus size={16} />
              <span>{isSubmitting ? 'Saving to Database...' : 'Add Item'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
