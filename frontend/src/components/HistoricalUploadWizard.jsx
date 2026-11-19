import React, { useState } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  ArrowLeft,
  X,
  RefreshCw,
  Sliders,
  ShieldCheck,
  Info,
  Database
} from 'lucide-react';
import { uploadHistoricalFile, previewColumnMapping, confirmHistoricalImport } from '../api';

const TARGET_FIELDS = [
  { key: 'item_name', label: 'Item Name / Description', required: true, desc: 'Full description of steel material' },
  { key: 'transaction_date', label: 'Issue / Transaction Date', required: true, desc: 'Date of consumption or issue' },
  { key: 'quantity', label: 'Issued / Consumed Quantity', required: true, desc: 'Physical consumption volume' },
  { key: 'unit_of_measurement', label: 'Unit of Measurement', required: true, desc: 'MT, KG, PCS, etc.' },
  { key: 'item_code', label: 'Item / Material Code', required: false, desc: 'SKU or internal item code' },
  { key: 'plant_name', label: 'Plant / Location', required: false, desc: 'Manufacturing plant, mill, or yard' },
  { key: 'cost_centre', label: 'Cost Centre / Dept', required: false, desc: 'Allocated department or line' },
  { key: 'stock_type', label: 'Stock Type / Grade', required: false, desc: 'Steel grade or category' },
  { key: 'rate', label: 'Unit Rate / Price', required: false, desc: 'Rate per unit' },
  { key: 'value', label: 'Total Value / Amount', required: false, desc: 'Total monetary transaction value' },
];

export default function HistoricalUploadWizard({ isOpen, onClose, onImportComplete }) {
  // Steps: 'upload' -> 'mapping' -> 'validation' -> 'success'
  const [step, setStep] = useState('upload');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Upload response state
  const [uploadData, setUploadData] = useState(null);
  // Column mapping: { target_field: source_column }
  const [columnMapping, setColumnMapping] = useState({});
  // Validation preview state
  const [previewData, setPreviewData] = useState(null);
  // Import result state
  const [importResult, setImportResult] = useState(null);
  // Toggle error log view
  const [showErrorLog, setShowErrorLog] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
      if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
        setErrorMessage('Please select a valid Excel (.xlsx, .xls) or CSV (.csv) file.');
        return;
      }
      setSelectedFile(file);
      setErrorMessage('');
    }
  };

  const handleUploadFile = async () => {
    if (!selectedFile) {
      setErrorMessage('Please choose a file to upload.');
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage('');
      const data = await uploadHistoricalFile(selectedFile);
      setUploadData(data);
      // Initialize column mapping with auto-detected suggestions
      setColumnMapping(data.suggested_mapping || {});
      setStep('mapping');
    } catch (err) {
      setErrorMessage(err.message || 'Failed to process uploaded file.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMappingChange = (targetKey, sourceCol) => {
    setColumnMapping((prev) => ({
      ...prev,
      [targetKey]: sourceCol === '__UNMAPPED__' ? null : sourceCol,
    }));
  };

  const handleProceedToValidation = async () => {
    // Validate required fields are mapped
    const missingRequired = TARGET_FIELDS.filter(
      (f) => f.required && !columnMapping[f.key]
    );

    if (missingRequired.length > 0) {
      setErrorMessage(
        `Please map all required columns: ${missingRequired.map((f) => f.label).join(', ')}`
      );
      return;
    }

    try {
      setIsLoading(true);
      setErrorMessage('');
      const preview = await previewColumnMapping(uploadData.file_id, columnMapping);
      setPreviewData(preview);
      setStep('validation');
    } catch (err) {
      setErrorMessage(err.message || 'Error running data validation.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    try {
      setIsLoading(true);
      setErrorMessage('');
      const result = await confirmHistoricalImport(uploadData.file_id, columnMapping);
      setImportResult(result);
      setStep('success');
      if (onImportComplete) onImportComplete();
    } catch (err) {
      setErrorMessage(err.message || 'Failed to complete import.');
    } finally {
      setIsLoading(false);
    }
  };

  const resetWizard = () => {
    setStep('upload');
    setSelectedFile(null);
    setUploadData(null);
    setColumnMapping({});
    setPreviewData(null);
    setImportResult(null);
    setErrorMessage('');
    setShowErrorLog(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '840px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileSpreadsheet size={22} color="#38bdf8" />
            <div>
              <h3>Historical Consumption Data Import</h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--grey-300)', marginTop: '2px' }}>
                Phase 2: Excel (.xlsx, .xls) and CSV (.csv) Ingestion Engine
              </div>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Step Progress Bar */}
        <div style={{
          backgroundColor: 'var(--grey-100)',
          padding: '12px 24px',
          borderBottom: '1px solid var(--grey-200)',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.8rem',
          fontWeight: 600
        }}>
          {[
            { id: 'upload', label: '1. Select File' },
            { id: 'mapping', label: '2. Column Mapping' },
            { id: 'validation', label: '3. Data Cleaning Review' },
            { id: 'success', label: '4. Imported to SQLite' },
          ].map((s, idx) => {
            const isActive = step === s.id;
            const isDone =
              (step === 'mapping' && idx === 0) ||
              (step === 'validation' && idx <= 1) ||
              (step === 'success' && idx <= 2);

            return (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  color: isActive ? 'var(--navy-900)' : isDone ? 'var(--emerald-800)' : 'var(--grey-400)',
                }}
              >
                <span
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.7rem',
                    backgroundColor: isActive ? 'var(--navy-800)' : isDone ? 'var(--emerald-100)' : 'var(--grey-200)',
                    color: isActive ? 'var(--white)' : isDone ? 'var(--emerald-800)' : 'var(--grey-500)',
                  }}
                >
                  {isDone ? '✓' : idx + 1}
                </span>
                <span>{s.label}</span>
              </div>
            );
          })}
        </div>

        {/* Error Banner */}
        {errorMessage && (
          <div style={{
            margin: '16px 24px 0',
            padding: '10px 14px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '6px',
            color: '#b91c1c',
            fontSize: '0.825rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertTriangle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Modal Body */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
          {/* STEP 1: Upload */}
          {step === 'upload' && (
            <div>
              <div style={{
                border: '2px dashed var(--grey-300)',
                borderRadius: '8px',
                padding: '36px 20px',
                textAlign: 'center',
                backgroundColor: 'var(--grey-50)',
                cursor: 'pointer',
                transition: 'border-color 0.2s',
              }}
              onClick={() => document.getElementById('historical-file-input').click()}
              >
                <input
                  id="historical-file-input"
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                <UploadCloud size={44} color="var(--navy-700)" style={{ margin: '0 auto 12px' }} />
                <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '4px' }}>
                  {selectedFile ? selectedFile.name : 'Click to browse company Excel or CSV report'}
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--grey-500)', maxWidth: '420px', margin: '0 auto' }}>
                  Supports <strong>.xlsx, .xls, and .csv</strong> files. Handles large multi-year ERP exports, mill transaction journals, and stock reports.
                </p>
                {selectedFile && (
                  <div style={{
                    marginTop: '12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 12px',
                    backgroundColor: 'var(--navy-50)',
                    color: 'var(--navy-800)',
                    borderRadius: '4px',
                    fontSize: '0.8rem',
                    fontWeight: 600
                  }}>
                    <span>Selected: {selectedFile.name}</span>
                    <span style={{ color: 'var(--grey-400)' }}>({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                  </div>
                )}
              </div>

              <div style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.8rem', color: 'var(--grey-600)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ShieldCheck size={14} color="var(--emerald-600)" />
                  <span>Original files are preserved securely on the server without alteration.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={14} color="var(--emerald-600)" />
                  <span>Subtotal, plant-total, and grand-total rows will be detected and excluded to prevent double counting.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={14} color="var(--emerald-600)" />
                  <span>Cryptographic hash verification ensures duplicates are safely identified.</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Column Mapping */}
          {step === 'mapping' && uploadData && (
            <div>
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-900)' }}>
                  Map Report Columns to System Fields
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--grey-500)' }}>
                  Detected <strong>{uploadData.file_columns.length} columns</strong> from <em>{uploadData.original_filename}</em>. Review and adjust mappings below.
                </p>
              </div>

              {/* Column Mapping Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                marginBottom: '20px'
              }}>
                {TARGET_FIELDS.map((field) => {
                  const currentMapped = columnMapping[field.key] || '';
                  const isAutoMatched = Boolean(uploadData.suggested_mapping[field.key]);

                  return (
                    <div
                      key={field.key}
                      style={{
                        padding: '10px 14px',
                        backgroundColor: 'var(--grey-50)',
                        border: '1px solid var(--grey-200)',
                        borderRadius: '6px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy-900)' }}>
                          {field.label} {field.required && <span style={{ color: '#b91c1c' }}>*</span>}
                        </label>
                        {currentMapped && (
                          <span style={{ fontSize: '0.68rem', color: isAutoMatched ? 'var(--emerald-800)' : 'var(--navy-700)', fontWeight: 600 }}>
                            {isAutoMatched ? 'Auto-detected' : 'Manual'}
                          </span>
                        )}
                      </div>

                      <select
                        value={currentMapped || '__UNMAPPED__'}
                        onChange={(e) => handleMappingChange(field.key, e.target.value)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: '4px',
                          border: currentMapped ? '1px solid var(--navy-600)' : '1px solid var(--grey-300)',
                          fontSize: '0.825rem',
                          backgroundColor: 'var(--white)',
                          color: 'var(--navy-900)',
                          outline: 'none'
                        }}
                      >
                        <option value="__UNMAPPED__">
                          {field.required ? '-- Select matching column * --' : '-- Not in file (Optional) --'}
                        </option>
                        {uploadData.file_columns.map((col) => (
                          <option key={col} value={col}>
                            {col}
                          </option>
                        ))}
                      </select>
                      <span style={{ fontSize: '0.7rem', color: 'var(--grey-500)' }}>{field.desc}</span>
                    </div>
                  );
                })}
              </div>

              {/* Raw Preview Table */}
              {uploadData.sample_preview_rows && uploadData.sample_preview_rows.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy-900)', marginBottom: '6px' }}>
                    File Sample Rows (First 5 records):
                  </div>
                  <div style={{ overflowX: 'auto', border: '1px solid var(--grey-200)', borderRadius: '6px', maxHeight: '160px' }}>
                    <table className="data-table" style={{ fontSize: '0.75rem' }}>
                      <thead>
                        <tr>
                          {uploadData.file_columns.slice(0, 8).map((col) => (
                            <th key={col}>{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {uploadData.sample_preview_rows.slice(0, 5).map((row, rIdx) => (
                          <tr key={rIdx}>
                            {uploadData.file_columns.slice(0, 8).map((col) => (
                              <td key={col} style={{ whiteSpace: 'nowrap' }}>
                                {String(row[col] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: Data Cleaning & Validation Review */}
          {step === 'validation' && previewData && (
            <div>
              <div style={{ marginBottom: '16px' }}>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-900)' }}>
                  Data Validation & Cleaning Summary
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--grey-500)' }}>
                  Review parsed records, detected summary rows, and potential duplicates before confirming database import.
                </p>
              </div>

              {/* 5 Validation Stat Badges */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: '12px',
                marginBottom: '20px'
              }}>
                <div style={{ padding: '12px', backgroundColor: 'var(--grey-50)', borderRadius: '6px', border: '1px solid var(--grey-200)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--grey-500)', textTransform: 'uppercase' }}>Total Rows</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy-950)' }}>
                    {previewData.stats.total_rows}
                  </div>
                </div>

                <div style={{ padding: '12px', backgroundColor: '#ecfdf5', borderRadius: '6px', border: '1px solid #a7f3d0' }}>
                  <div style={{ fontSize: '0.7rem', color: '#065f46', textTransform: 'uppercase', fontWeight: 600 }}>Valid To Import</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#065f46' }}>
                    {previewData.stats.valid_rows}
                  </div>
                </div>

                <div style={{ padding: '12px', backgroundColor: '#fffbeb', borderRadius: '6px', border: '1px solid #fde68a' }}>
                  <div style={{ fontSize: '0.7rem', color: '#92400e', textTransform: 'uppercase', fontWeight: 600 }}>Subtotals Excluded</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#92400e' }}>
                    {previewData.stats.subtotal_rows}
                  </div>
                </div>

                <div style={{ padding: '12px', backgroundColor: '#eff6ff', borderRadius: '6px', border: '1px solid #bfdbfe' }}>
                  <div style={{ fontSize: '0.7rem', color: '#1e40af', textTransform: 'uppercase', fontWeight: 600 }}>Duplicates Blocked</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#1e40af' }}>
                    {previewData.stats.duplicate_in_file_rows + previewData.stats.duplicate_in_db_rows}
                  </div>
                </div>

                <div style={{ padding: '12px', backgroundColor: '#fef2f2', borderRadius: '6px', border: '1px solid #fecaca' }}>
                  <div style={{ fontSize: '0.7rem', color: '#991b1b', textTransform: 'uppercase', fontWeight: 600 }}>Invalid Rejected</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#991b1b' }}>
                    {previewData.stats.invalid_rows}
                  </div>
                </div>
              </div>

              {/* Informative Explanation Box */}
              <div style={{
                padding: '12px 16px',
                backgroundColor: 'var(--navy-50)',
                border: '1px solid var(--navy-100)',
                borderRadius: '6px',
                fontSize: '0.8rem',
                color: 'var(--navy-800)',
                marginBottom: '16px',
                lineHeight: 1.5
              }}>
                <div style={{ fontWeight: 700, marginBottom: '4px' }}>🛡️ Automatic Integrity Rules Applied:</div>
                <ul style={{ listStyle: 'disc', paddingLeft: '18px' }}>
                  <li><strong>Double-Counting Prevention</strong>: All detected subtotal, department-total, and grand-total rows have been excluded from import.</li>
                  <li><strong>Duplicate Prevention</strong>: Records matching existing transactions in the database or duplicated within the file are identified.</li>
                  <li><strong>Safety Guarantee</strong>: Original file remains preserved in disk storage. Only clean, verified transactions will be inserted.</li>
                </ul>
              </div>

              {/* Error Log Section */}
              {previewData.sample_errors && previewData.sample_errors.length > 0 && (
                <div style={{ marginTop: '12px' }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowErrorLog(!showErrorLog)}
                    style={{ fontSize: '0.78rem' }}
                  >
                    <span>{showErrorLog ? 'Hide Exclusion Log' : `View Exclusion & Error Details (${previewData.sample_errors.length})`}</span>
                  </button>

                  {showErrorLog && (
                    <div style={{
                      marginTop: '8px',
                      padding: '12px',
                      backgroundColor: 'var(--grey-50)',
                      border: '1px solid var(--grey-300)',
                      borderRadius: '6px',
                      maxHeight: '150px',
                      overflowY: 'auto',
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-mono)'
                    }}>
                      {previewData.sample_errors.map((msg, idx) => (
                        <div key={idx} style={{ padding: '2px 0', color: msg.includes('excluded') ? 'var(--amber-800)' : 'var(--grey-700)' }}>
                          • {msg}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 4: Success */}
          {step === 'success' && importResult && (
            <div style={{ textAlign: 'center', padding: '32px 16px' }}>
              <div style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                backgroundColor: '#ecfdf5',
                color: '#059669',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px'
              }}>
                <CheckCircle2 size={36} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-900)', marginBottom: '8px' }}>
                Import Completed Successfully!
              </h3>
              <p style={{ fontSize: '0.9rem', color: 'var(--grey-600)', maxWidth: '480px', margin: '0 auto 24px', lineHeight: 1.6 }}>
                <strong>{importResult.imported_rows} consumption records</strong> have been verified and securely written into the SQLite database. Double counting has been prevented and original files remain intact.
              </p>

              <div style={{
                display: 'inline-flex',
                gap: '12px',
                backgroundColor: 'var(--grey-50)',
                padding: '12px 20px',
                borderRadius: '8px',
                border: '1px solid var(--grey-200)',
                fontSize: '0.8rem',
                color: 'var(--grey-700)'
              }}>
                <span>Imported: <strong>{importResult.imported_rows}</strong></span>
                <span>•</span>
                <span>Subtotals Excluded: <strong>{importResult.stats.subtotal_rows}</strong></span>
                <span>•</span>
                <span>Duplicates Filtered: <strong>{importResult.stats.duplicate_in_file_rows + importResult.stats.duplicate_in_db_rows}</strong></span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation Buttons */}
        <div className="modal-footer">
          {step === 'upload' && (
            <>
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isLoading}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleUploadFile}
                disabled={!selectedFile || isLoading}
              >
                {isLoading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Analyzing File...</span>
                  </>
                ) : (
                  <>
                    <span>Next: Column Mapping</span>
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </>
          )}

          {step === 'mapping' && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setStep('upload')} disabled={isLoading}>
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleProceedToValidation}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Validating & Cleaning...</span>
                  </>
                ) : (
                  <>
                    <span>Next: Validate & Clean</span>
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </>
          )}

          {step === 'validation' && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setStep('mapping')} disabled={isLoading}>
                <ArrowLeft size={14} />
                <span>Back to Mapping</span>
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmImport}
                disabled={!previewData?.can_import || isLoading}
                style={{ backgroundColor: '#059669', borderColor: '#059669' }}
              >
                {isLoading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Writing to SQLite...</span>
                  </>
                ) : (
                  <>
                    <Database size={15} />
                    <span>Confirm & Import ({previewData?.stats?.valid_rows} Records)</span>
                  </>
                )}
              </button>
            </>
          )}

          {step === 'success' && (
            <>
              <button type="button" className="btn btn-secondary" onClick={resetWizard}>
                Upload Another File
              </button>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Done & View Analytics
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
