import React, { useState, useEffect, useCallback } from 'react';
import WelcomeScreen from './components/WelcomeScreen';
import LoginScreen from './components/LoginScreen';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import AddItemModal from './components/AddItemModal';

import DashboardPage from './pages/DashboardPage';
import InventoryPage from './pages/InventoryPage';
import ConsumptionPage from './pages/ConsumptionPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AIForecastingPage from './pages/AIForecastingPage';
import AlertsPage from './pages/AlertsPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';

import {
  fetchDashboard,
  fetchInventory,
  addInventoryItem,
  deleteInventoryItem,
  fetchCategories,
  fetchAuthStatus,
  fetchCurrentUser,
  getAuthToken,
  clearAuthToken,
  setUnauthorizedHandler,
} from './api';

export default function App() {
  // Authentication & runtime state
  const [authLoading, setAuthLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState({
    needs_setup: false,
    app_env: 'development',
    allow_demo_reset: false,
    db_engine: 'sqlite',
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [backendError, setBackendError] = useState('');

  // Screen state: 'welcome' or 'app'
  const [currentScreen, setCurrentScreen] = useState('app');
  // Navigation section state
  const [activeSection, setActiveSection] = useState('dashboard');

  // Inventory data & stats
  const [inventory, setInventory] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stats, setStats] = useState({
    total_items: 0,
    total_stock: 0,
    monthly_consumption: 0,
    low_stock_items: 0,
    demo_notice: "Connecting to enterprise database...",
    categories_count: 0,
    has_historical_data: true,
  });

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Modal & Loading states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleLogout = useCallback(() => {
    clearAuthToken();
    setCurrentUser(null);
    setActiveSection('dashboard');
  }, []);

  // Register global 401 handler
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
    });
  }, []);

  // Bootstrap authentication state on mount
  const initAuth = useCallback(async () => {
    setAuthLoading(true);
    setBackendError('');
    try {
      const status = await fetchAuthStatus();
      setAuthStatus(status);

      const existingToken = getAuthToken();
      if (existingToken && !status.needs_setup) {
        try {
          const user = await fetchCurrentUser();
          setCurrentUser(user);
        } catch {
          clearAuthToken();
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
      }
    } catch (err) {
      setBackendError(err.message || 'Unable to connect to backend server.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  // Load initial data once authenticated
  const loadData = useCallback(async () => {
    if (!currentUser) return;
    try {
      setIsRefreshing(true);
      const [dashData, invData, cats] = await Promise.all([
        fetchDashboard(),
        fetchInventory(searchTerm, selectedCategory),
        fetchCategories(),
      ]);
      setStats(dashData);
      setInventory(invData);
      setCategories(cats);
    } catch (err) {
      console.error('Error loading data:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [currentUser, searchTerm, selectedCategory]);

  useEffect(() => {
    if (currentUser) {
      loadData();
    }
  }, [currentUser, loadData]);

  // Handle adding an item
  const handleAddItem = async (newItemData) => {
    await addInventoryItem(newItemData);
    await loadData();
  };

  // Handle deleting an item
  const handleDeleteItem = async (id, name) => {
    if (window.confirm(`Are you sure you want to delete "${name}" from inventory?`)) {
      try {
        await deleteInventoryItem(id);
        await loadData();
      } catch (err) {
        alert('Failed to delete item: ' + err.message);
      }
    }
  };

  const handleAuthSuccess = (user) => {
    setCurrentUser(user);
    setAuthStatus((prev) => ({ ...prev, needs_setup: false }));
    setCurrentScreen('app');
    setActiveSection('dashboard');
  };

  // Switch to main app from Welcome screen
  const handleStartApp = () => {
    setCurrentScreen('app');
    setActiveSection('dashboard');
  };

  // Switch back to Welcome screen
  const handleReturnWelcome = () => {
    setCurrentScreen('welcome');
  };

  // Loading auth state
  if (authLoading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--navy-950)',
        color: 'var(--white)',
        fontSize: '0.95rem',
      }}>
        Connecting to Steel Inventory AI...
      </div>
    );
  }

  // Backend unreachable
  if (backendError) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--navy-950)',
        color: 'var(--white)',
        padding: '24px',
        textAlign: 'center',
        gap: '14px',
      }}>
        <h2 style={{ margin: 0 }}>Backend Server Unreachable</h2>
        <p style={{ margin: 0, color: 'var(--grey-300)', maxWidth: '420px', fontSize: '0.9rem' }}>
          {backendError}. Make sure the FastAPI backend is running on port 8000, then retry.
        </p>
        <button className="btn btn-primary" onClick={initAuth}>Retry Connection</button>
      </div>
    );
  }

  // Require login or initial admin setup
  if (!currentUser) {
    return (
      <LoginScreen
        needsSetup={authStatus.needs_setup}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  // If user is on Welcome Screen
  if (currentScreen === 'welcome') {
    return <WelcomeScreen onStart={handleStartApp} />;
  }

  const canWrite = currentUser.role === 'admin' || currentUser.role === 'manager';

  // Section title mapping
  const sectionTitles = {
    dashboard: 'Executive Dashboard',
    inventory: 'Inventory Master Registry',
    consumption: 'Consumption Tracking',
    analytics: 'Inventory Analytics',
    'ai-forecasting': 'AI Demand Forecasting & Intelligence',
    alerts: 'Stock Level Alerts',
    reports: 'Compliance & Audit Reports',
    settings: 'Warehouse, Security & User Settings',
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onReturnWelcome={handleReturnWelcome}
        lowStockCount={stats.low_stock_items}
        dbEngine={authStatus.db_engine}
      />

      {/* Main Content Area */}
      <div className="main-content-area">
        {/* Top Header */}
        <TopHeader
          activeTitle={sectionTitles[activeSection] || 'Overview'}
          onOpenAddModal={() => setIsAddModalOpen(true)}
          onRefresh={loadData}
          isRefreshing={isRefreshing}
          currentUser={currentUser}
          onLogout={handleLogout}
          canWrite={canWrite}
        />

        {/* Page Content Rendered Based on Active Section */}
        {activeSection === 'dashboard' && (
          <DashboardPage
            stats={stats}
            inventory={inventory}
            onNavigateToInventory={() => setActiveSection('inventory')}
            onOpenAddModal={canWrite ? () => setIsAddModalOpen(true) : undefined}
          />
        )}

        {activeSection === 'inventory' && (
          <InventoryPage
            inventory={inventory}
            categories={categories}
            onOpenAddModal={canWrite ? () => setIsAddModalOpen(true) : undefined}
            onDeleteItem={canWrite ? handleDeleteItem : undefined}
            onStockSheetImported={canWrite ? loadData : undefined}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
          />
        )}

        {activeSection === 'consumption' && <ConsumptionPage />}
        {activeSection === 'analytics' && <AnalyticsPage />}
        {activeSection === 'ai-forecasting' && <AIForecastingPage />}
        {activeSection === 'alerts' && (
          <AlertsPage
            inventory={inventory}
            onNavigateToInventory={() => setActiveSection('inventory')}
          />
        )}
        {activeSection === 'reports' && <ReportsPage />}
        {activeSection === 'settings' && (
          <SettingsPage
            onResetSuccess={loadData}
            currentUser={currentUser}
            authStatus={authStatus}
          />
        )}
      </div>

      {/* Add Item Modal */}
      {canWrite && (
        <AddItemModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onSave={handleAddItem}
        />
      )}
    </div>
  );
}
