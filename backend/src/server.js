const http = require('http');
const { Server } = require('socket.io');
const config = require('./config/env');
const { testConnection, closePool } = require('./config/db');
const { createApp } = require('./app');
const { setupSocketIO } = require('./sockets/chatSocket');
const { runMigrations } = require('./utils/migrate');

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((s) => s.trim()),
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  app.set('io', io);
  setupSocketIO(io);

  // Wait for database and run repeatable migrations on startup
  await testConnection();
  await runMigrations();

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`TeamConnect backend listening on port ${config.port} (${config.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start TeamConnect backend:', err.message);
  process.exit(1);
});
