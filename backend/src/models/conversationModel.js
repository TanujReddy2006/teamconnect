const { getPool, query } = require('../config/db');

async function findDirectConversationBetween(userIdA, userIdB) {
  const rows = await query(
    `SELECT cm1.conversation_id AS id
     FROM conversation_members cm1
     INNER JOIN conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
     WHERE cm1.user_id = ? AND cm2.user_id = ?
     LIMIT 1`,
    [userIdA, userIdB]
  );
  return rows[0] || null;
}

async function findOrCreateDirectConversation(userIdA, userIdB) {
  const existing = await findDirectConversationBetween(userIdA, userIdB);
  if (existing) {
    return existing.id;
  }

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const [convResult] = await connection.execute('INSERT INTO conversations () VALUES ()');
    const conversationId = convResult.insertId;

    await connection.execute(
      'INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)',
      [conversationId, userIdA, conversationId, userIdB]
    );
    await connection.commit();
    return conversationId;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function listUserConversations(userId) {
  return query(
    `SELECT c.id, c.created_at,
            u.id AS peer_id, u.name AS peer_name, u.email AS peer_email, u.is_active AS peer_is_active
     FROM conversations c
     INNER JOIN conversation_members cm_self ON cm_self.conversation_id = c.id AND cm_self.user_id = ?
     INNER JOIN conversation_members cm_peer ON cm_peer.conversation_id = c.id AND cm_peer.user_id != ?
     INNER JOIN users u ON u.id = cm_peer.user_id
     ORDER BY c.created_at DESC`,
    [userId, userId]
  );
}

async function isMember(conversationId, userId) {
  const rows = await query(
    'SELECT id FROM conversation_members WHERE conversation_id = ? AND user_id = ?',
    [conversationId, userId]
  );
  return rows.length > 0;
}

async function getUserConversationIds(userId) {
  const rows = await query(
    'SELECT conversation_id FROM conversation_members WHERE user_id = ?',
    [userId]
  );
  return rows.map((r) => r.conversation_id);
}

module.exports = {
  findDirectConversationBetween,
  findOrCreateDirectConversation,
  listUserConversations,
  isMember,
  getUserConversationIds,
};
