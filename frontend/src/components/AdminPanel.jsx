import { useEffect, useState } from 'react';
import { apiRequest } from '../api/client';

export default function AdminPanel({ currentUser, onClose }) {
  const [users, setUsers] = useState([]);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadAdminData() {
    setLoading(true);
    setError('');
    try {
      const [usersRes, channelsRes] = await Promise.all([
        apiRequest('/api/admin/users'),
        apiRequest('/api/admin/channels'),
      ]);
      setUsers(usersRes.users || []);
      setChannels(channelsRes.channels || []);
    } catch (err) {
      setError(err.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAdminData();
  }, []);

  async function toggleUserStatus(user) {
    try {
      const res = await apiRequest(`/api/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !user.is_active }),
      });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? res.user : u)));
    } catch (err) {
      setError(err.message || 'Failed to update user status');
    }
  }

  return (
    <div className="main-panel">
      <div className="chat-header">
        <div>
          <h2>Admin Dashboard</h2>
          <p>Manage registered users and inspect channel activity</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Back to Chat
        </button>
      </div>

      <div className="admin-container">
        {error && <div className="alert-error">{error}</div>}
        {loading ? (
          <p>Loading admin data...</p>
        ) : (
          <>
            <h3>Registered Users ({users.length})</h3>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>{u.role}</td>
                    <td>{u.is_active ? 'Active' : 'Deactivated'}</td>
                    <td>
                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          className={`btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-secondary'}`}
                          onClick={() => toggleUserStatus(u)}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3>Channels ({channels.length})</h3>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Description</th>
                  <th>Members</th>
                  <th>Messages</th>
                </tr>
              </thead>
              <tbody>
                {channels.map((c) => (
                  <tr key={c.id}>
                    <td># {c.name}</td>
                    <td>{c.description}</td>
                    <td>{c.member_count}</td>
                    <td>{c.message_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
