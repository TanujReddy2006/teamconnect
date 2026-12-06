const config = require('../config/env');

function errorHandler(err, req, res, _next) {
  const status = err.statusCode || err.status || 500;
  const message = status >= 500 && config.nodeEnv === 'production'
    ? 'Internal server error'
    : (err.message || 'Internal server error');

  if (status >= 500 && !config.isTest) {
    console.error(`[ERROR] ${req.method} ${req.path}:`, err.message);
  }

  res.status(status).json({ error: message });
}

module.exports = errorHandler;
