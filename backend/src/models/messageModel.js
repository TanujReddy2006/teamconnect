const { query } = require('../config/db');

async function findById(id) {
  const rows = await query(
    `SELECT m.id, m.sender_id, m.channel_id, m.conversation_id, m.content, m.client_message_id, m.created_at,
            u.name AS sender_name, u.email AS sender_email
     FROM messages m
     INNER JOIN users u ON u.id = m.sender_id
     WHERE m.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findByClientMessageId(senderId, clientMessageId) {
  if (!clientMessageId) return null;
  const rows = await query(
    `SELECT m.id, m.sender_id, m.channel_id, m.conversation_id, m.content, m.client_message_id, m.created_at,
            u.name AS sender_name, u.email AS sender_email
     FROM messages m
     INNER JOIN users u ON u.id = m.sender_id
     WHERE m.sender_id = ? AND m.client_message_id = ?`,
    [senderId, clientMessageId]
  );
  return rows[0] || null;
}

async function createMessage({ senderId, channelId = null, conversationId = null, content, clientMessageId = null }) {
  if (clientMessageId) {
    const existing = await findByClientMessageId(senderId, clientMessageId);
    if (existing) {
      return { message: existing, duplicate: true };
    }
  }

  try {
    const result = await query(
      `INSERT INTO messages (sender_id, channel_id, conversation_id, content, client_message_id)
       VALUES (?, ?, ?, ?, ?)`,
      [senderId, channelId, conversationId, content, clientMessageId]
    );
    const created = await findById(result.insertId);
    return { message: created, duplicate: false };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY' && clientMessageId) {
      const existing = await findByClientMessageId(senderId, clientMessageId);
      if (existing) {
        return { message: existing, duplicate: true };
      }
    }
    throw err;
  }
}

async function getChannelMessages(channelId, limit = 100) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 200);
  return query(
    `SELECT m.id, m.sender_id, m.channel_id, m.conversation_id, m.content, m.created_at,
            u.name AS sender_name
     FROM messages m
     INNER JOIN users u ON u.id = m.sender_id
     WHERE m.channel_id = ?
     ORDER BY m.created_at ASC, m.id ASC
     LIMIT ${safeLimit}`,
    [channelId]
  );
}

async function getConversationMessages(conversationId, limit = 100) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 200);
  return query(
    `SELECT m.id, m.sender_id, m.channel_id, m.conversation_id, m.content, m.created_at,
            u.name AS sender_name
     FROM messages m
     INNER JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ?
     ORDER BY m.created_at ASC, m.id ASC
     LIMIT ${safeLimit}`,
    [conversationId]
  );
}

module.exports = {
  createMessage,
  getChannelMessages,
  getConversationMessages,
};
