const http = require('http');
const request = require('supertest');
const { Server } = require('socket.io');
const { io: Client } = require('socket.io-client');

// In-memory store backing the mocked MySQL db module for isolated, repeatable unit/API tests
const mockStore = {
  users: [],
  channels: [
    { id: 1, name: 'General', description: 'General team discussions', created_at: new Date().toISOString() },
    { id: 2, name: 'Development', description: 'Engineering discussions', created_at: new Date().toISOString() },
    { id: 3, name: 'Announcements', description: 'Team announcements', created_at: new Date().toISOString() },
  ],
  channelMembers: [],
  conversations: [],
  conversationMembers: [],
  messages: [],
  nextIds: { users: 1, conversations: 1, messages: 1, cm: 1, convm: 1 },
  dbHealthy: true,
};

function resetStore() {
  mockStore.users = [];
  mockStore.channelMembers = [];
  mockStore.conversations = [];
  mockStore.conversationMembers = [];
  mockStore.messages = [];
  mockStore.nextIds = { users: 1, conversations: 1, messages: 1, cm: 1, convm: 1 };
  mockStore.dbHealthy = true;
}

jest.mock('../src/config/db', () => {
  const executeMock = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('INSERT INTO users')) {
      const [name, email, passwordHash, role] = params;
      const user = {
        id: mockStore.nextIds.users++,
        name,
        email,
        password_hash: passwordHash,
        role: role || 'user',
        is_active: 1,
        created_at: new Date().toISOString(),
      };
      mockStore.users.push(user);
      return [{ insertId: user.id }];
    }

    if (normalized.includes('FROM users WHERE email = ?')) {
      const found = mockStore.users.filter((u) => u.email === params[0]);
      return [found];
    }

    if (normalized.includes('FROM users WHERE id = ?')) {
      const found = mockStore.users.filter((u) => u.id === params[0]);
      return [found];
    }

    if (normalized.includes('FROM users WHERE is_active = TRUE AND id != ?')) {
      const [excludeId, pat1] = params;
      const term = pat1.replace(/%/g, '').toLowerCase();
      const found = mockStore.users.filter(
        (u) =>
          u.is_active &&
          u.id !== excludeId &&
          (u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
      );
      return [found];
    }

    if (normalized.startsWith('SELECT id, name, email, role, is_active, created_at FROM users ORDER BY')) {
      return [mockStore.users];
    }

    if (normalized.startsWith('UPDATE users SET is_active = ? WHERE id = ?')) {
      const [isActive, userId] = params;
      const user = mockStore.users.find((u) => u.id === userId);
      if (user) user.is_active = isActive ? 1 : 0;
      return [{ affectedRows: user ? 1 : 0 }];
    }

    if (normalized.includes('FROM channels c LEFT JOIN channel_members cm')) {
      const [userId] = params;
      const rows = mockStore.channels.map((c) => ({
        ...c,
        is_member: mockStore.channelMembers.some((m) => m.channel_id === c.id && m.user_id === userId) ? 1 : 0,
        member_count: mockStore.channelMembers.filter((m) => m.channel_id === c.id).length,
      }));
      return [rows];
    }

    if (normalized.includes('FROM channels c LEFT JOIN channel_members cm ON cm.channel_id = c.id LEFT JOIN messages m')) {
      const rows = mockStore.channels.map((c) => ({
        ...c,
        member_count: mockStore.channelMembers.filter((m) => m.channel_id === c.id).length,
        message_count: mockStore.messages.filter((m) => m.channel_id === c.id).length,
      }));
      return [rows];
    }

    if (normalized.includes('FROM channels WHERE id = ?')) {
      return [mockStore.channels.filter((c) => c.id === params[0])];
    }

    if (normalized.startsWith('INSERT IGNORE INTO channel_members')) {
      const [channelId, userId] = params;
      const exists = mockStore.channelMembers.some((m) => m.channel_id === channelId && m.user_id === userId);
      if (!exists) {
        mockStore.channelMembers.push({ id: mockStore.nextIds.cm++, channel_id: channelId, user_id: userId });
      }
      return [{ affectedRows: exists ? 0 : 1 }];
    }

    if (normalized.includes('FROM channel_members WHERE channel_id = ? AND user_id = ?')) {
      const [channelId, userId] = params;
      return [mockStore.channelMembers.filter((m) => m.channel_id === channelId && m.user_id === userId)];
    }

    if (normalized.includes('SELECT channel_id FROM channel_members WHERE user_id = ?')) {
      return [mockStore.channelMembers.filter((m) => m.user_id === params[0]).map((m) => ({ channel_id: m.channel_id }))];
    }

    if (normalized.includes('FROM conversation_members cm1 INNER JOIN conversation_members cm2')) {
      const [u1, u2] = params;
      const convIds1 = mockStore.conversationMembers.filter((m) => m.user_id === u1).map((m) => m.conversation_id);
      const match = mockStore.conversationMembers.find((m) => m.user_id === u2 && convIds1.includes(m.conversation_id));
      return [match ? [{ id: match.conversation_id }] : []];
    }

    if (normalized.startsWith('INSERT INTO conversations')) {
      const conv = { id: mockStore.nextIds.conversations++, created_at: new Date().toISOString() };
      mockStore.conversations.push(conv);
      return [{ insertId: conv.id }];
    }

    if (normalized.startsWith('INSERT INTO conversation_members')) {
      const [conv1, u1, conv2, u2] = params;
      mockStore.conversationMembers.push({ id: mockStore.nextIds.convm++, conversation_id: conv1, user_id: u1 });
      mockStore.conversationMembers.push({ id: mockStore.nextIds.convm++, conversation_id: conv2, user_id: u2 });
      return [{ affectedRows: 2 }];
    }

    if (normalized.includes('FROM conversations c INNER JOIN conversation_members cm_self')) {
      const [userId] = params;
      const myConvIds = mockStore.conversationMembers.filter((m) => m.user_id === userId).map((m) => m.conversation_id);
      const rows = myConvIds.map((cid) => {
        const conv = mockStore.conversations.find((c) => c.id === cid);
        const peerMember = mockStore.conversationMembers.find((m) => m.conversation_id === cid && m.user_id !== userId);
        const peer = mockStore.users.find((u) => u.id === peerMember.user_id);
        return {
          id: conv.id,
          created_at: conv.created_at,
          peer_id: peer.id,
          peer_name: peer.name,
          peer_email: peer.email,
          peer_is_active: peer.is_active,
        };
      });
      return [rows];
    }

    if (normalized.includes('FROM conversation_members WHERE conversation_id = ? AND user_id = ?')) {
      const [convId, userId] = params;
      return [mockStore.conversationMembers.filter((m) => m.conversation_id === convId && m.user_id === userId)];
    }

    if (normalized.includes('SELECT conversation_id FROM conversation_members WHERE user_id = ?')) {
      return [mockStore.conversationMembers.filter((m) => m.user_id === params[0]).map((m) => ({ conversation_id: m.conversation_id }))];
    }

    if (normalized.includes('FROM messages m INNER JOIN users u ON u.id = m.sender_id WHERE m.id = ?')) {
      const msg = mockStore.messages.find((m) => m.id === params[0]);
      if (!msg) return [[]];
      const sender = mockStore.users.find((u) => u.id === msg.sender_id);
      return [[{ ...msg, sender_name: sender.name, sender_email: sender.email }]];
    }

    if (normalized.includes('WHERE m.sender_id = ? AND m.client_message_id = ?')) {
      const [senderId, clientMsgId] = params;
      const msg = mockStore.messages.find((m) => m.sender_id === senderId && m.client_message_id === clientMsgId);
      if (!msg) return [[]];
      const sender = mockStore.users.find((u) => u.id === msg.sender_id);
      return [[{ ...msg, sender_name: sender.name, sender_email: sender.email }]];
    }

    if (normalized.startsWith('INSERT INTO messages')) {
      const [senderId, channelId, conversationId, content, clientMessageId] = params;
      const msg = {
        id: mockStore.nextIds.messages++,
        sender_id: senderId,
        channel_id: channelId,
        conversation_id: conversationId,
        content,
        client_message_id: clientMessageId,
        created_at: new Date().toISOString(),
      };
      mockStore.messages.push(msg);
      return [{ insertId: msg.id }];
    }

    if (normalized.includes('WHERE m.channel_id = ?')) {
      const [channelId] = params;
      const rows = mockStore.messages
        .filter((m) => m.channel_id === channelId)
        .map((m) => {
          const sender = mockStore.users.find((u) => u.id === m.sender_id);
          return { ...m, sender_name: sender ? sender.name : 'Unknown' };
        });
      return [rows];
    }

    if (normalized.includes('WHERE m.conversation_id = ?')) {
      const [convId] = params;
      const rows = mockStore.messages
        .filter((m) => m.conversation_id === convId)
        .map((m) => {
          const sender = mockStore.users.find((u) => u.id === m.sender_id);
          return { ...m, sender_name: sender ? sender.name : 'Unknown' };
        });
      return [rows];
    }

    return [[]];
  };

  return {
    getPool: () => ({
      getConnection: async () => ({
        ping: async () => {
          if (!mockStore.dbHealthy) throw new Error('DB down');
        },
        beginTransaction: async () => {},
        execute: executeMock,
        commit: async () => {},
        rollback: async () => {},
        release: () => {},
      }),
    }),
    query: async (sql, params) => {
      const [rows] = await executeMock(sql, params);
      return rows;
    },
    testConnection: async () => {
      if (!mockStore.dbHealthy) throw new Error('DB connection failed');
      return true;
    },
    closePool: async () => {},
  };
});

const { createApp } = require('../src/app');
const { setupSocketIO } = require('../src/sockets/chatSocket');

describe('TeamConnect Backend API & Socket.IO Test Suite', () => {
  let app;

  beforeEach(() => {
    resetStore();
    app = createApp();
  });

  describe('Health & Metrics Endpoints', () => {
    it('GET /health returns 200 when database is healthy', async () => {
      const res = await request(app).get('/health');
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.database).toBe('connected');
    });

    it('GET /health returns 503 when database is disconnected', async () => {
      mockStore.dbHealthy = false;
      const res = await request(app).get('/health');
      expect(res.statusCode).toBe(503);
      expect(res.body.status).toBe('error');
    });

    it('GET /metrics exposes Prometheus metrics', async () => {
      await request(app).get('/health');
      const res = await request(app).get('/metrics');
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('teamconnect_http_requests_total');
      expect(res.text).toContain('teamconnect_app_uptime_seconds');
    });
  });

  describe('Authentication & Authorization', () => {
    it('registers a new user and returns JWT + user profile', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Alice Johnson',
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.user.password_hash).toBeUndefined();
    });

    it('rejects duplicate email registration with 409', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Alice Johnson',
        email: 'alice@example.com',
        password: 'password123',
      });

      const dupRes = await request(app).post('/api/auth/register').send({
        name: 'Alice Two',
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(dupRes.statusCode).toBe(409);
    });

    it('logs in with valid credentials and rejects invalid credentials', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Bob Smith',
        email: 'bob@example.com',
        password: 'secretPassword',
      });

      const validLogin = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'secretPassword',
      });
      expect(validLogin.statusCode).toBe(200);
      expect(validLogin.body.token).toBeDefined();

      const invalidLogin = await request(app).post('/api/auth/login').send({
        email: 'bob@example.com',
        password: 'wrongPassword',
      });
      expect(invalidLogin.statusCode).toBe(401);
    });

    it('protects private routes from unauthorized access', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.statusCode).toBe(401);

      const badTokenRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badTokenRes.statusCode).toBe(401);
    });
  });

  describe('Channels & Messaging', () => {
    it('lists default channels, joins a channel, and sends/loads messages', async () => {
      const reg = await request(app).post('/api/auth/register').send({
        name: 'Charlie',
        email: 'charlie@example.com',
        password: 'password123',
      });
      const token = reg.body.token;

      const listRes = await request(app)
        .get('/api/channels')
        .set('Authorization', `Bearer ${token}`);
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.channels.map((c) => c.name)).toEqual(['General', 'Development', 'Announcements']);

      // User is not yet a member of Development (id 2)
      const unauthMsg = await request(app)
        .get('/api/channels/2/messages')
        .set('Authorization', `Bearer ${token}`);
      expect(unauthMsg.statusCode).toBe(403);

      // Join Development channel
      const joinRes = await request(app)
        .post('/api/channels/2/join')
        .set('Authorization', `Bearer ${token}`);
      expect(joinRes.statusCode).toBe(200);

      // Post message
      const postRes = await request(app)
        .post('/api/channels/2/messages')
        .set('Authorization', `Bearer ${token}`)
        .send({ content: 'Hello Development team!', clientMessageId: 'msg-1' });
      expect(postRes.statusCode).toBe(201);
      expect(postRes.body.message.content).toBe('Hello Development team!');

      // Load message history
      const historyRes = await request(app)
        .get('/api/channels/2/messages')
        .set('Authorization', `Bearer ${token}`);
      expect(historyRes.statusCode).toBe(200);
      expect(historyRes.body.messages).toHaveLength(1);
      expect(historyRes.body.messages[0].sender_name).toBe('Charlie');
    });
  });

  describe('Direct Messaging & Unauthorized Access Prevention', () => {
    it('allows direct messaging between participants and blocks non-members', async () => {
      const u1 = await request(app).post('/api/auth/register').send({
        name: 'User One',
        email: 'u1@example.com',
        password: 'password123',
      });
      const u2 = await request(app).post('/api/auth/register').send({
        name: 'User Two',
        email: 'u2@example.com',
        password: 'password123',
      });
      const u3 = await request(app).post('/api/auth/register').send({
        name: 'Intruder',
        email: 'u3@example.com',
        password: 'password123',
      });

      const startRes = await request(app)
        .post('/api/conversations')
        .set('Authorization', `Bearer ${u1.body.token}`)
        .send({ recipientId: u2.body.user.id });
      expect(startRes.statusCode).toBe(200);
      const convId = startRes.body.conversation.id;

      const sendRes = await request(app)
        .post(`/api/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${u1.body.token}`)
        .send({ content: 'Private hello!' });
      expect(sendRes.statusCode).toBe(201);

      // User 3 cannot read this conversation
      const intruderRes = await request(app)
        .get(`/api/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${u3.body.token}`);
      expect(intruderRes.statusCode).toBe(403);
    });
  });

  describe('Admin Functionality', () => {
    it('allows admin to view users/channels and deactivate a user account', async () => {
      const regUser = await request(app).post('/api/auth/register').send({
        name: 'Regular User',
        email: 'user@example.com',
        password: 'password123',
      });
      const regAdmin = await request(app).post('/api/auth/register').send({
        name: 'Admin User',
        email: 'admin@example.com',
        password: 'password123',
      });
      // Promote admin in test store
      mockStore.users.find((u) => u.id === regAdmin.body.user.id).role = 'admin';

      // Non-admin blocked
      const nonAdminRes = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${regUser.body.token}`);
      expect(nonAdminRes.statusCode).toBe(403);

      // Admin lists users
      const adminUsersRes = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${regAdmin.body.token}`);
      expect(adminUsersRes.statusCode).toBe(200);
      expect(adminUsersRes.body.users).toHaveLength(2);

      // Admin deactivates Regular User
      const deactivateRes = await request(app)
        .patch(`/api/admin/users/${regUser.body.user.id}/status`)
        .set('Authorization', `Bearer ${regAdmin.body.token}`)
        .send({ isActive: false });
      expect(deactivateRes.statusCode).toBe(200);
      expect(deactivateRes.body.user.is_active).toBe(false);

      // Deactivated user cannot log in
      const loginAfterDeactivate = await request(app).post('/api/auth/login').send({
        email: 'user@example.com',
        password: 'password123',
      });
      expect(loginAfterDeactivate.statusCode).toBe(403);
    });
  });

  describe('Real-Time Socket.IO Communication', () => {
    it('authenticates socket, broadcasts channel messages, and rejects unauthorized rooms', async () => {
      const u1 = await request(app).post('/api/auth/register').send({
        name: 'Socket One',
        email: 's1@example.com',
        password: 'password123',
      });
      const u2 = await request(app).post('/api/auth/register').send({
        name: 'Socket Two',
        email: 's2@example.com',
        password: 'password123',
      });

      const httpServer = http.createServer(app);
      const io = new Server(httpServer);
      app.set('io', io);
      setupSocketIO(io);

      await new Promise((resolve) => httpServer.listen(0, resolve));
      const { port } = httpServer.address();
      const url = `http://localhost:${port}`;

      const client1 = new Client(url, { auth: { token: u1.body.token } });
      const client2 = new Client(url, { auth: { token: u2.body.token } });

      await Promise.all([
        new Promise((resolve) => client1.on('connect', resolve)),
        new Promise((resolve) => client2.on('connect', resolve)),
      ]);

      // Reject unauthorized room join (channel 2 not joined)
      const unauthorizedJoin = await new Promise((resolve) => {
        client1.emit('room:join', { type: 'channel', id: 2 }, resolve);
      });
      expect(unauthorizedJoin.ok).toBe(false);

      // Send real-time message in General (channel 1, auto-joined on register)
      const receivedPromise = new Promise((resolve) => {
        client2.on('message:new', (msg) => {
          resolve(msg);
        });
      });

      const sendAck = await new Promise((resolve) => {
        client1.emit(
          'message:send',
          { channelId: 1, content: 'Real-time hello!', clientMessageId: 'rt-1' },
          resolve
        );
      });

      expect(sendAck.ok).toBe(true);
      const receivedMsg = await receivedPromise;
      expect(receivedMsg.content).toBe('Real-time hello!');
      expect(receivedMsg.sender_name).toBe('Socket One');

      client1.disconnect();
      client2.disconnect();
      io.close();
      await new Promise((resolve) => httpServer.close(resolve));
    });
  });
});
