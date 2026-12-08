import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  RefreshCcw,
  Server,
  ShieldCheck,
  Check,
  Users,
  UserPlus,
  Trash2,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import {
  resetDemoData,
  fetchUsers,
  createUser,
  updateUser,
  deleteUser,
  changePassword,
} from '../api';

export default function SettingsPage({ onResetSuccess, currentUser, authStatus }) {
  const isAdmin = currentUser?.role === 'admin';
  const allowDemoReset = Boolean(authStatus?.allow_demo_reset);
  const dbEngineLabel = authStatus?.db_engine === 'postgresql'
    ? 'PostgreSQL (Production Cloud DB)'
    : 'SQLite (Local Disk Storage)';

  // Demo reset state
  const [resetting, setResetting] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState({ type: '', text: '' });

  // User management state (Admin only)
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userError, setUserError] = useState('');
  const [newUserForm, setNewUserForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'manager',
  });
  const [creatingUser, setCreatingUser] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setLoadingUsers(true);
      setUserError('');
      const list = await fetchUsers();
      setUsers(list);
    } catch (err) {
      setUserError(err.message);
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleReset = async () => {
    if (!window.confirm('Reset database back to standard sample demo items?')) return;
    try {
      setResetting(true);
      await resetDemoData();
      setResetMessage('Database successfully reset to demo data!');
      if (onResetSuccess) onResetSuccess();
      setTimeout(() => setResetMessage(''), 4000);
    } catch (err) {
      setResetMessage('Failed to reset demo data: ' + err.message);
    } finally {
      setResetting(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwFeedback({ type: '', text: '' });
    try {
      setPwSaving(true);
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwFeedback({ type: 'success', text: 'Password updated successfully.' });
    } catch (err) {
      setPwFeedback({ type: 'error', text: err.message });
    } finally {
      setPwSaving(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserError('');
    try {
      setCreatingUser(true);
      await createUser(newUserForm);
      setNewUserForm({ full_name: '', email: '', password: '', role: 'manager' });
      await loadUsers();
    } catch (err) {
      setUserError(err.message);
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRoleChange = async (userId, role) => {
    setUserError('');
    try {
      await updateUser(userId, { role });
      await loadUsers();
    } catch (err) {
      setUserError(err.message);
    }
  };

  const handleToggleActive = async (u) => {
    setUserError('');
    try {
      await updateUser(u.id, { is_active: !u.is_active });
      await loadUsers();
    } catch (err) {
      setUserError(err.message);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Delete user "${u.full_name}" (${u.email})?`)) return;
    setUserError('');
    try {
      await deleteUser(u.id);
      await loadUsers();
    } catch (err) {
      setUserError(err.message);
    }
  };

  return (
    <div className="page-wrapper">
      <div className="page-header">
        <div>
          <h2 className="page-title">System, Security & User Settings</h2>
          <p className="page-subtitle">
            Runtime environment, authentication controls, and company team permissions
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '24px', marginBottom: '24px' }}>
        {/* Environment & Backend Card */}
        <div className="content-card">
          <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Server size={18} color="var(--navy-700)" />
            Architecture & Environment
          </h3>
          <p className="content-card-desc">Live backend & database configuration</p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Environment Mode</span>
              <span style={{
                fontWeight: 700,
                textTransform: 'uppercase',
                color: authStatus?.app_env === 'production' ? '#065f46' : '#1e40af',
              }}>
                {authStatus?.app_env || 'development'}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Database Engine</span>
              <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{dbEngineLabel}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Authentication</span>
              <span style={{ fontWeight: 600, color: '#065f46', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ShieldCheck size={14} /> JWT + Role-Based Access
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', backgroundColor: 'var(--grey-50)', borderRadius: '4px' }}>
              <span style={{ color: 'var(--grey-600)' }}>Signed-In Account</span>
              <span style={{ fontWeight: 600, color: 'var(--navy-900)' }}>
                {currentUser?.email} ({currentUser?.role})
              </span>
            </div>
          </div>
        </div>

        {/* Change Password Card */}
        <div className="content-card">
          <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <KeyRound size={18} color="var(--navy-700)" />
            Account Security
          </h3>
          <p className="content-card-desc">Update your login password</p>

          {pwFeedback.text && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              backgroundColor: pwFeedback.type === 'success' ? '#ecfdf5' : '#fef2f2',
              border: `1px solid ${pwFeedback.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
              borderRadius: '6px',
              color: pwFeedback.type === 'success' ? '#065f46' : '#991b1b',
              fontSize: '0.82rem',
              marginBottom: '14px',
            }}>
              {pwFeedback.type === 'success' ? <Check size={15} /> : <AlertCircle size={15} />}
              <span>{pwFeedback.text}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px', color: 'var(--navy-900)' }}>
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--grey-300)', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '4px', color: 'var(--navy-900)' }}>
                New Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--grey-300)', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={pwSaving}>
                {pwSaving ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>

        {/* Demo Data Controls (Hidden in Production or for non-Admins) */}
        {isAdmin && allowDemoReset && (
          <div className="content-card">
            <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Database size={18} color="var(--navy-700)" />
              Demo Data Controls (Dev Only)
            </h3>
            <p className="content-card-desc">Disabled automatically when APP_ENV=production</p>

            {resetMessage && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 14px',
                backgroundColor: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '6px',
                color: '#065f46',
                fontSize: '0.825rem',
                marginBottom: '16px'
              }}>
                <Check size={16} />
                <span>{resetMessage}</span>
              </div>
            )}

            <button
              onClick={handleReset}
              className="btn btn-secondary"
              disabled={resetting}
            >
              <RefreshCcw size={15} className={resetting ? 'animate-spin' : ''} />
              <span>{resetting ? 'Resetting Database...' : 'Restore Sample Demo Data'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Admin-only Team & Role Management */}
      {isAdmin && (
        <div className="content-card">
          <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={18} color="var(--navy-700)" />
            Team & Role Management
          </h3>
          <p className="content-card-desc">
            Manage who can view dashboards, upload Excel files, edit inventory, or administer accounts
          </p>

          {userError && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '6px',
              color: '#991b1b',
              fontSize: '0.82rem',
              marginBottom: '16px',
            }}>
              <AlertCircle size={15} />
              <span>{userError}</span>
            </div>
          )}

          {/* Add User Form */}
          <form
            onSubmit={handleCreateUser}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '10px',
              padding: '14px',
              backgroundColor: 'var(--grey-50)',
              borderRadius: '8px',
              border: '1px solid var(--grey-200)',
              marginBottom: '18px',
              alignItems: 'end',
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                placeholder="Jane Doe"
                value={newUserForm.full_name}
                onChange={(e) => setNewUserForm({ ...newUserForm, full_name: e.target.value })}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--grey-300)', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Email</label>
              <input
                type="email"
                required
                placeholder="manager@company.com"
                value={newUserForm.email}
                onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--grey-300)', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Temporary Password</label>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Min 8 chars"
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--grey-300)', boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '4px' }}>Role</label>
              <select
                value={newUserForm.role}
                onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid var(--grey-300)', backgroundColor: 'var(--white)' }}
              >
                <option value="viewer">Viewer (Read & Export)</option>
                <option value="manager">Manager (Upload & Edit)</option>
                <option value="admin">Admin (Full Access)</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={creatingUser} style={{ height: '35px', justifyContent: 'center' }}>
              <UserPlus size={14} />
              <span>{creatingUser ? 'Adding...' : 'Add User'}</span>
            </button>
          </form>

          {/* Users Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--grey-200)', textAlign: 'left', color: 'var(--grey-600)' }}>
                  <th style={{ padding: '10px 8px' }}>Name</th>
                  <th style={{ padding: '10px 8px' }}>Email</th>
                  <th style={{ padding: '10px 8px' }}>Role</th>
                  <th style={{ padding: '10px 8px' }}>Status</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loadingUsers ? (
                  <tr><td colSpan={5} style={{ padding: '16px', textAlign: 'center', color: 'var(--grey-500)' }}>Loading users...</td></tr>
                ) : users.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--grey-100)' }}>
                    <td style={{ padding: '10px 8px', fontWeight: 600, color: 'var(--navy-900)' }}>
                      {u.full_name} {u.id === currentUser.id && <span style={{ fontSize: '0.72rem', color: 'var(--grey-500)' }}>(You)</span>}
                    </td>
                    <td style={{ padding: '10px 8px', color: 'var(--grey-600)' }}>{u.email}</td>
                    <td style={{ padding: '10px 8px' }}>
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        style={{ padding: '4px 8px', borderRadius: '4px', border: '1px solid var(--grey-300)', fontSize: '0.8rem' }}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="manager">Manager</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <button
                        onClick={() => handleToggleActive(u)}
                        style={{
                          padding: '3px 10px',
                          borderRadius: '12px',
                          border: 'none',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          backgroundColor: u.is_active ? '#dcfce7' : '#fee2e2',
                          color: u.is_active ? '#166534' : '#991b1b',
                        }}
                      >
                        {u.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                      {u.id !== currentUser.id && (
                        <button
                          onClick={() => handleDeleteUser(u)}
                          className="btn btn-secondary btn-sm"
                          title="Delete User"
                          style={{ color: '#b91c1c' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
