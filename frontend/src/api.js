// API client for Steel Inventory AI (Production Auth + Phases 1-3)

const BASE_URL = '/api';
const TOKEN_STORAGE_KEY = 'steel_inventory_auth_token';

let unauthorizedHandler = null;

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearAuthToken() {
  setAuthToken('');
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function apiFetch(url, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });

  if (res.status === 401) {
    clearAuthToken();
    if (unauthorizedHandler) {
      unauthorizedHandler();
    }
  }

  return res;
}

function appendAuthToken(query) {
  const token = getAuthToken();
  if (token) {
    query.set('token', token);
  }
  return query;
}

// ==========================================
// Production Authentication & User Management
// ==========================================

export async function fetchAuthStatus() {
  const res = await fetch(`${BASE_URL}/auth/status`);
  if (!res.ok) throw new Error(`Unable to reach backend (${res.status})`);
  return await res.json();
}

export async function setupInitialAdmin({ email, full_name, password }) {
  const res = await fetch(`${BASE_URL}/auth/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, full_name, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Initial setup failed (${res.status})`);
  }
  setAuthToken(data.access_token);
  return data;
}

export async function loginUser({ email, password }) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Sign in failed (${res.status})`);
  }
  setAuthToken(data.access_token);
  return data;
}

export async function fetchCurrentUser() {
  const res = await apiFetch(`${BASE_URL}/auth/me`);
  if (!res.ok) throw new Error('Session expired');
  return await res.json();
}

export async function changePassword({ current_password, new_password }) {
  const res = await apiFetch(`${BASE_URL}/auth/change-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password, new_password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Password update failed (${res.status})`);
  return data;
}

export async function fetchUsers() {
  const res = await apiFetch(`${BASE_URL}/auth/users`);
  const data = await res.json().catch(() => ([]));
  if (!res.ok) throw new Error(data.detail || `Failed to load users (${res.status})`);
  return data;
}

export async function createUser(payload) {
  const res = await apiFetch(`${BASE_URL}/auth/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Failed to create user (${res.status})`);
  return data;
}

export async function updateUser(userId, payload) {
  const res = await apiFetch(`${BASE_URL}/auth/users/${userId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Failed to update user (${res.status})`);
  return data;
}

export async function deleteUser(userId) {
  const res = await apiFetch(`${BASE_URL}/auth/users/${userId}`, {
    method: 'DELETE',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Failed to delete user (${res.status})`);
  return data;
}

// ==========================================
// Phase 1 API Functions
// ==========================================

export async function fetchDashboard() {
  try {
    const res = await apiFetch(`${BASE_URL}/dashboard`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.error('API error fetching dashboard:', err);
    return {
      total_items: 0,
      total_stock: 0.0,
      monthly_consumption: 0.0,
      low_stock_items: 0,
      demo_notice: "Backend Service Offline: Unable to reach the server. Please verify the FastAPI backend is running.",
      categories_count: 0,
      last_updated: new Date().toISOString(),
      has_historical_data: false,
      is_offline: true,
      stock_balance_status: "Connection Error"
    };
  }
}

export async function fetchInventory(search = '', category = '', skip = 0, limit = 20000) {
  try {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (category && category !== 'All') params.append('category', category);
    if (skip) params.append('skip', skip);
    if (limit) params.append('limit', limit);

    const url = `${BASE_URL}/inventory${params.toString() ? '?' + params.toString() : ''}`;
    const res = await apiFetch(url);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('API error, using cached inventory:', err);
    return [];
  }
}

export async function addInventoryItem(itemData) {
  const res = await apiFetch(`${BASE_URL}/inventory`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(itemData),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to add item (${res.status})`);
  }
  return await res.json();
}

export async function deleteInventoryItem(id) {
  const res = await apiFetch(`${BASE_URL}/inventory/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Failed to delete item (${res.status})`);
  }
  return await res.json();
}

export async function fetchCategories() {
  try {
    const res = await apiFetch(`${BASE_URL}/categories`);
    if (!res.ok) throw new Error('Failed to fetch categories');
    const data = await res.json();
    return data.categories || [];
  } catch {
    return [
      "Rebars & Rods",
      "Flat Products",
      "Structural Steel",
      "Coated Sheets",
      "Specialty & Alloy",
      "Pipes & Sections"
    ];
  }
}

export async function resetDemoData() {
  const res = await apiFetch(`${BASE_URL}/reset-demo`, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Failed to reset demo data (${res.status})`);
  return data;
}

// ==========================================
// Phase 2: Historical Excel Upload & Analytics
// ==========================================

export async function uploadStockSheet(file) {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch(`${BASE_URL}/inventory/import-stock-sheet`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Failed to import stock sheet (${res.status})`);
  }
  return await res.json();
}

export async function uploadHistoricalFile(file) {
  const formData = new FormData();
  formData.append('file', file);

  const res = await apiFetch(`${BASE_URL}/historical/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Failed to upload file (${res.status})`);
  }
  return await res.json();
}

export async function previewColumnMapping(fileId, columnMapping) {
  const res = await apiFetch(`${BASE_URL}/historical/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      file_id: fileId,
      column_mapping: columnMapping
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Validation preview failed (${res.status})`);
  }
  return await res.json();
}

export async function confirmHistoricalImport(fileId, columnMapping) {
  const res = await apiFetch(`${BASE_URL}/historical/confirm-import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      file_id: fileId,
      column_mapping: columnMapping
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Import failed (${res.status})`);
  }
  return await res.json();
}

export async function fetchUploadedFiles() {
  const res = await apiFetch(`${BASE_URL}/historical/files`);
  if (!res.ok) throw new Error('Failed to fetch uploaded files list');
  return await res.json();
}

export async function deleteUploadedFile(fileId) {
  const res = await apiFetch(`${BASE_URL}/historical/files/${fileId}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to delete uploaded file');
  }
  return await res.json();
}

export async function fetchAnalyticsFilters() {
  const res = await apiFetch(`${BASE_URL}/analytics/filters`);
  if (!res.ok) throw new Error('Failed to fetch analytics filters');
  return await res.json();
}

export async function fetchAnalyticsDashboard(params = {}) {
  const query = new URLSearchParams();
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.cost_centre && params.cost_centre !== 'All') query.append('cost_centre', params.cost_centre);
  if (params.date_from) query.append('date_from', params.date_from);
  if (params.date_to) query.append('date_to', params.date_to);
  if (params.search) query.append('search', params.search);

  const url = `${BASE_URL}/analytics/dashboard${query.toString() ? '?' + query.toString() : ''}`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error('Failed to fetch consumption analytics');
  return await res.json();
}

export async function fetchConsumptionTransactions(params = {}) {
  const query = new URLSearchParams();
  if (params.skip !== undefined) query.append('skip', params.skip);
  if (params.limit !== undefined) query.append('limit', params.limit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.cost_centre && params.cost_centre !== 'All') query.append('cost_centre', params.cost_centre);
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.date_from) query.append('date_from', params.date_from);
  if (params.date_to) query.append('date_to', params.date_to);
  if (params.search) query.append('search', params.search);

  const url = `${BASE_URL}/consumption/transactions${query.toString() ? '?' + query.toString() : ''}`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error('Failed to fetch consumption transactions');
  return await res.json();
}

export async function seedDemoHistoricalData() {
  const res = await apiFetch(`${BASE_URL}/historical/seed-demo-history`, {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || 'Failed to seed demo historical data');
  }
  return await res.json();
}

export function getExcelExportUrl(params = {}) {
  const query = new URLSearchParams();
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.cost_centre && params.cost_centre !== 'All') query.append('cost_centre', params.cost_centre);
  if (params.date_from) query.append('date_from', params.date_from);
  if (params.date_to) query.append('date_to', params.date_to);
  if (params.search) query.append('search', params.search);
  appendAuthToken(query);

  return `${BASE_URL}/analytics/export${query.toString() ? '?' + query.toString() : ''}`;
}

export function getCsvExportUrl(reportType = 'summary', params = {}) {
  const query = new URLSearchParams({ report_type: reportType });
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.cost_centre && params.cost_centre !== 'All') query.append('cost_centre', params.cost_centre);
  if (params.date_from) query.append('date_from', params.date_from);
  if (params.date_to) query.append('date_to', params.date_to);
  if (params.search) query.append('search', params.search);
  appendAuthToken(query);

  return `${BASE_URL}/analytics/export/csv${query.toString() ? '?' + query.toString() : ''}`;
}

export function getPdfExportUrl(params = {}) {
  const query = new URLSearchParams();
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.cost_centre && params.cost_centre !== 'All') query.append('cost_centre', params.cost_centre);
  if (params.date_from) query.append('date_from', params.date_from);
  if (params.date_to) query.append('date_to', params.date_to);
  if (params.search) query.append('search', params.search);
  appendAuthToken(query);

  return `${BASE_URL}/analytics/export/pdf${query.toString() ? '?' + query.toString() : ''}`;
}

// ==========================================
// Phase 3: AI Consumption Forecasting API
// ==========================================

export async function fetchForecastingDashboard(params = {}) {
  const query = new URLSearchParams();
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.horizon) query.append('horizon', params.horizon);

  const url = `${BASE_URL}/forecasting/dashboard${query.toString() ? '?' + query.toString() : ''}`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error(`Failed to fetch forecasting dashboard (${res.status})`);
  return await res.json();
}

export async function fetchItemForecastDetails(itemName, params = {}) {
  const query = new URLSearchParams();
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);

  const url = `${BASE_URL}/forecasting/item/${encodeURIComponent(itemName)}${query.toString() ? '?' + query.toString() : ''}`;
  const res = await apiFetch(url);
  if (!res.ok) throw new Error(`Failed to fetch item forecast (${res.status})`);
  return await res.json();
}

export async function triggerForecastRefresh() {
  const res = await apiFetch(`${BASE_URL}/forecasting/refresh`, {
    method: 'POST'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Failed to refresh forecasts (${res.status})`);
  }
  return await res.json();
}

export function getForecastingExcelExportUrl(params = {}) {
  const query = new URLSearchParams();
  if (params.unit && params.unit !== 'All') query.append('unit', params.unit);
  if (params.plant && params.plant !== 'All') query.append('plant', params.plant);
  if (params.horizon) query.append('horizon', params.horizon);
  appendAuthToken(query);

  return `${BASE_URL}/forecasting/export/excel${query.toString() ? '?' + query.toString() : ''}`;
}
