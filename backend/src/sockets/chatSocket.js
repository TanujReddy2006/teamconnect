const { verifyToken } = require('../middleware/auth');
const userModel = require('../models/userModel');
const channelModel = require('../models/channelModel');
const conversationModel = require('../models/conversationModel');
const messageModel = require('../models/messageModel');
const { activeSocketClients } = require('../config/metrics');

function setupSocketIO(io) {
  // Map<userId, Set<socketId>> for accurate multi-tab presence tracking
  const onlineUsers = new Map();

  function getOnlineUserIds() {
    return Array.from(onlineUsers.keys());
  }

  function broadcastPresence() {
    io.emit('presence:update', { onlineUserIds: getOnlineUserIds() });
  }

  // Authenticate every Socket.IO connection with JWT
  io.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

      if (!authToken) {
        return next(new Error('Authentication token required'));
      }

      const decoded = verifyToken(authToken);
      const user = await userModel.findById(decoded.id);
      if (!user || !user.is_active) {
        return next(new Error('Unauthorized or inactive user'));
      }

      socket.user = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      };
      next();
    } catch {
      next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    activeSocketClients.inc();

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);
    socket.join(`user:${userId}`);

    try {
      const [channelIds, conversationIds] = await Promise.all([
        channelModel.getUserChannelIds(userId),
        conversationModel.getUserConversationIds(userId),
      ]);

      channelIds.forEach((cid) => socket.join(`channel:${cid}`));
      conversationIds.forEach((convId) => socket.join(`conversation:${convId}`));
    } catch (err) {
      console.error('[SOCKET] Failed to join initial rooms:', err.message);
    }

    broadcastPresence();

    socket.on('room:join', async ({ type, id }, ack) => {
      try {
        const numericId = parseInt(id, 10);
        if (Number.isNaN(numericId)) {
          if (ack) ack({ ok: false, error: 'Invalid room ID' });
          return;
        }

        if (type === 'channel') {
          const allowed = await channelModel.isMember(numericId, userId);
          if (!allowed) {
            if (ack) ack({ ok: false, error: 'Not a member of this channel' });
            return;
          }
          socket.join(`channel:${numericId}`);
          if (ack) ack({ ok: true, room: `channel:${numericId}` });
          return;
        }

        if (type === 'conversation') {
          const allowed = await conversationModel.isMember(numericId, userId);
          if (!allowed) {
            if (ack) ack({ ok: false, error: 'Not authorized for this conversation' });
            return;
          }
          socket.join(`conversation:${numericId}`);
          if (ack) ack({ ok: true, room: `conversation:${numericId}` });
          return;
        }

        if (ack) ack({ ok: false, error: 'Invalid room type' });
      } catch {
        if (ack) ack({ ok: false, error: 'Failed to join room' });
      }
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        const { channelId, conversationId, content, clientMessageId } = payload || {};
        const trimmed = typeof content === 'string' ? content.trim() : '';

        if (!trimmed || trimmed.length > 2000) {
          if (ack) ack({ ok: false, error: 'Message must be between 1 and 2000 characters' });
          return;
        }

        const hasChannel = channelId !== undefined && channelId !== null;
        const hasConv = conversationId !== undefined && conversationId !== null;

        if (hasChannel === hasConv) {
          if (ack) ack({ ok: false, error: 'Specify exactly one of channelId or conversationId' });
          return;
        }

        if (hasChannel) {
          const cid = parseInt(channelId, 10);
          const allowed = !Number.isNaN(cid) && (await channelModel.isMember(cid, userId));
          if (!allowed) {
            if (ack) ack({ ok: false, error: 'Unauthorized channel access' });
            return;
          }

          const { message, duplicate } = await messageModel.createMessage({
            senderId: userId,
            channelId: cid,
            content: trimmed,
            clientMessageId: clientMessageId || null,
          });

          if (!duplicate) {
            io.to(`channel:${cid}`).emit('message:new', message);
          }
          if (ack) ack({ ok: true, message, duplicate });
          return;
        }

        const convId = parseInt(conversationId, 10);
        const allowed = !Number.isNaN(convId) && (await conversationModel.isMember(convId, userId));
        if (!allowed) {
          if (ack) ack({ ok: false, error: 'Unauthorized conversation access' });
          return;
        }

        const { message, duplicate } = await messageModel.createMessage({
          senderId: userId,
          conversationId: convId,
          content: trimmed,
          clientMessageId: clientMessageId || null,
        });

        if (!duplicate) {
          io.to(`conversation:${convId}`).emit('message:new', message);
        }
        if (ack) ack({ ok: true, message, duplicate });
      } catch (err) {
        console.error('[SOCKET] Error sending message:', err.message);
        if (ack) ack({ ok: false, error: 'Failed to send message' });
      }
    });

    socket.on('disconnect', () => {
      activeSocketClients.dec();
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
        }
      }
      broadcastPresence();
    });
  });

  return { getOnlineUserIds };
}

module.exports = { setupSocketIO };
