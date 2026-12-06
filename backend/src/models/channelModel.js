const { query } = require('../config/db');

async function listChannelsForUser(userId) {
  return query(
    `SELECT c.id, c.name, c.description, c.created_at,
            CASE WHEN cm.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_member,
            (SELECT COUNT(*) FROM channel_members cm2 WHERE cm2.channel_id = c.id) AS member_count
     FROM channels c
     LEFT JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = ?
     ORDER BY c.id ASC`,
    [userId]
  );
}

async function listAllChannelsWithStats() {
  return query(
    `SELECT c.id, c.name, c.description, c.created_at,
            COUNT(DISTINCT cm.user_id) AS member_count,
            COUNT(DISTINCT m.id) AS message_count
     FROM channels c
     LEFT JOIN channel_members cm ON cm.channel_id = c.id
     LEFT JOIN messages m ON m.channel_id = c.id
     GROUP BY c.id, c.name, c.description, c.created_at
     ORDER BY c.id ASC`
  );
}

async function findById(channelId) {
  const rows = await query(
    'SELECT id, name, description, created_at FROM channels WHERE id = ?',
    [channelId]
  );
  return rows[0] || null;
}

async function joinChannel(channelId, userId) {
  await query(
    'INSERT IGNORE INTO channel_members (channel_id, user_id) VALUES (?, ?)',
    [channelId, userId]
  );
}

async function isMember(channelId, userId) {
  const rows = await query(
    'SELECT id FROM channel_members WHERE channel_id = ? AND user_id = ?',
    [channelId, userId]
  );
  return rows.length > 0;
}

async function getUserChannelIds(userId) {
  const rows = await query(
    'SELECT channel_id FROM channel_members WHERE user_id = ?',
    [userId]
  );
  return rows.map((r) => r.channel_id);
}

module.exports = {
  listChannelsForUser,
  listAllChannelsWithStats,
  findById,
  joinChannel,
  isMember,
  getUserChannelIds,
};
