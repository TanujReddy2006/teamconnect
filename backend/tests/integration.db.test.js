const request = require('supertest');
const { createApp } = require('../src/app');
const { testConnection, closePool } = require('../src/config/db');
const { runMigrations } = require('../src/utils/migrate');

const runDbTests = process.env.TEST_DB_ENABLED === 'true';
const describeIfDb = runDbTests ? describe : describe.skip;

describeIfDb('MySQL Integration Tests (Real Database)', () => {
  let app;

  beforeAll(async () => {
    await runMigrations();
    app = createApp();
  });

  afterAll(async () => {
    await closePool();
  });

  it('connects to isolated MySQL test database', async () => {
    const ok = await testConnection();
    expect(ok).toBe(true);
  });

  it('persists user registration and channel messages in MySQL', async () => {
    const email = `integ_${Date.now()}@example.com`;
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Integration User',
      email,
      password: 'password123',
    });
    expect(reg.statusCode).toBe(201);

    const token = reg.body.token;
    const msgRes = await request(app)
      .post('/api/channels/1/messages')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Persisted MySQL message' });
    expect(msgRes.statusCode).toBe(201);

    const histRes = await request(app)
      .get('/api/channels/1/messages')
      .set('Authorization', `Bearer ${token}`);
    expect(histRes.statusCode).toBe(200);
    expect(histRes.body.messages.some((m) => m.content === 'Persisted MySQL message')).toBe(true);
  });
});
