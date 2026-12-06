const client = require('prom-client');

const register = new client.Registry();

client.collectDefaultMetrics({
  register,
  prefix: 'teamconnect_',
});

const httpRequestsTotal = new client.Counter({
  name: 'teamconnect_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpErrorsTotal = new client.Counter({
  name: 'teamconnect_http_errors_total',
  help: 'Total number of HTTP error responses (4xx and 5xx)',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

const httpRequestDurationSeconds = new client.Histogram({
  name: 'teamconnect_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register],
});

const activeSocketClients = new client.Gauge({
  name: 'teamconnect_active_socket_clients',
  help: 'Number of currently connected Socket.IO clients',
  registers: [register],
});

const appStartTime = Date.now();
const appUptimeSeconds = new client.Gauge({
  name: 'teamconnect_app_uptime_seconds',
  help: 'Application uptime in seconds',
  registers: [register],
  collect() {
    this.set((Date.now() - appStartTime) / 1000);
  },
});

function metricsMiddleware(req, res, next) {
  if (req.path === '/metrics') {
    return next();
  }

  const end = httpRequestDurationSeconds.startTimer();

  res.on('finish', () => {
    const route = req.route ? `${req.baseUrl || ''}${req.route.path}` : req.path;
    const labels = {
      method: req.method,
      route,
      status_code: String(res.statusCode),
    };
    httpRequestsTotal.inc(labels);
    if (res.statusCode >= 400) {
      httpErrorsTotal.inc(labels);
    }
    end(labels);
  });

  next();
}

module.exports = {
  register,
  metricsMiddleware,
  activeSocketClients,
  appUptimeSeconds,
};
