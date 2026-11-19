import React, { useState, useEffect, useCallback } from 'react';
import WelcomeScreen from './components/WelcomeScreen';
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
} from './api';

export default function App() {
  // Screen state: 'welcome' or 'app' (default 'app' to load executive dashboard directly)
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

  // Load initial data
  const loadData = useCallback(async () => {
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
  }, [searchTerm, selectedCategory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  // Switch to main app from Welcome screen
  const handleStartApp = () => {
    setCurrentScreen('app');
    setActiveSection('dashboard');
  };

  // Switch back to Welcome screen
  const handleReturnWelcome = () => {
    setCurrentScreen('welcome');
  };

  // If user is on Welcome Screen
  if (currentScreen === 'welcome') {
    return <WelcomeScreen onStart={handleStartApp} />;
  }

  // Section title mapping
  const sectionTitles = {
    dashboard: 'Executive Dashboard',
    inventory: 'Inventory Master Registry',
    consumption: 'Consumption Tracking',
    analytics: 'Inventory Analytics',
    'ai-forecasting': 'AI Demand Forecasting & Intelligence (Phase 3)',
    alerts: 'Stock Level Alerts',
    reports: 'Compliance & Audit Reports',
    settings: 'Warehouse & Database Settings',
  };

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onReturnWelcome={handleReturnWelcome}
        lowStockCount={stats.low_stock_items}
      />

      {/* Main Content Area */}
      <div className="main-content-area">
        {/* Top Header */}
        <TopHeader
          activeTitle={sectionTitles[activeSection] || 'Overview'}
          onOpenAddModal={() => setIsAddModalOpen(true)}
          onRefresh={loadData}
          isRefreshing={isRefreshing}
        />

        {/* Page Content Rendered Based on Active Section */}
        {activeSection === 'dashboard' && (
          <DashboardPage
            stats={stats}
            inventory={inventory}
            onNavigateToInventory={() => setActiveSection('inventory')}
            onOpenAddModal={() => setIsAddModalOpen(true)}
          />
        )}

        {activeSection === 'inventory' && (
          <InventoryPage
            inventory={inventory}
            categories={categories}
            onOpenAddModal={() => setIsAddModalOpen(true)}
            onDeleteItem={handleDeleteItem}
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
        {activeSection === 'settings' && <SettingsPage onResetSuccess={loadData} />}
      </div>

      {/* Add Item Modal */}
      <AddItemModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={handleAddItem}
      />
    </div>
  );
}
