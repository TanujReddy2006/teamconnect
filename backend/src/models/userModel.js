const { query } = require('../config/db');

async function createUser({ name, email, passwordHash, role = 'user' }) {
  const result = await query(
    'INSERT INTO users (name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, TRUE)',
    [name, email, passwordHash, role]
  );
  return findById(result.insertId);
}

async function findByEmail(email) {
  const rows = await query(
    'SELECT id, name, email, password_hash, role, is_active, created_at FROM users WHERE email = ?',
    [email]
  );
  return rows[0] || null;
}

async function findById(id) {
  const rows = await query(
    'SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}

async function searchActiveUsers(searchTerm, excludeUserId) {
  const pattern = `%${searchTerm}%`;
  return query(
    `SELECT id, name, email, role, is_active, created_at
     FROM users
     WHERE is_active = TRUE AND id != ? AND (name LIKE ? OR email LIKE ?)
     ORDER BY name ASC
     LIMIT 25`,
    [excludeUserId, pattern, pattern]
  );
}

async function listAllUsers() {
  return query(
    'SELECT id, name, email, role, is_active, created_at FROM users ORDER BY created_at DESC'
  );
}

async function setUserActiveStatus(userId, isActive) {
  await query('UPDATE users SET is_active = ? WHERE id = ?', [Boolean(isActive), userId]);
  return findById(userId);
}

module.exports = {
  createUser,
  findByEmail,
  findById,
  searchActiveUsers,
  listAllUsers,
  setUserActiveStatus,
};
