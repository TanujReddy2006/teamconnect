# TeamConnect DevOps Guide

This guide explains how each DevOps tool is configured and integrated in **TeamConnect**.

## 1. Git & GitHub (Version Control)
- `.gitignore` excludes `node_modules/`, `dist/`, `.env`, `k8s/secrets.yaml`, coverage files, and `junit.xml` test artifacts.
- `.env.example` and `k8s/secrets.example.yaml` provide safe templates with placeholder values.

## 2. Docker (Containerization)
- **Backend (`backend/Dockerfile`):** Multi-stage build using `node:22-alpine`. Stage 1 installs production dependencies (`npm ci --omit=dev`). Stage 2 copies only `node_modules`, `package.json`, and `src/`, creates a non-root `appuser`, exposes port `5000`, and defines a `HEALTHCHECK` probing `GET /health`.
- **Frontend (`frontend/Dockerfile`):** Multi-stage build. Stage 1 builds the React + Vite bundle (`npm run build`). Stage 2 serves `/usr/share/nginx/html` via `nginx:1.27-alpine` with `frontend/nginx.conf` reverse-proxying `/api/`, `/health`, and WebSocket `/socket.io/` to `http://backend:5000`.

## 3. Docker Compose (Multi-Container Local Stack)
`docker-compose.yml` orchestrates 5 services on a dedicated `teamconnect-net` bridge network:
1. `mysql` (`mysql:8.0`) with persistent volume `mysql_data`, init SQL mount (`./database/init`), and `mysqladmin ping` health check.
2. `backend` waiting on `mysql` (`condition: service_healthy`) with `/health` health check.
3. `frontend` waiting on `backend` (`condition: service_healthy`) mapped to port `80`.
4. `prometheus` (`prom/prometheus:v2.54.1`) with persistent volume `prometheus_data`.
5. `grafana` (`grafana/grafana:11.2.2`) with provisioned datasource and dashboard and persistent volume `grafana_data`.

## 4. Jenkins (CI/CD Automation)
`Jenkinsfile` implements an 11-stage declarative pipeline:
- Checkout -> Environment Verification -> `npm ci` -> ESLint -> Jest & Vitest with JUnit XML publishing -> Production Build -> Docker Image Build (tagged with Git commit SHA) -> Image Inspection -> Docker Compose / Optional Kubernetes Deployment (using Jenkins Credentials) -> Health & Rollout Verification -> Build Summary Notifications.

## 5. Kubernetes (Container Orchestration)
Manifests in `k8s/` deploy TeamConnect into the `teamconnect` namespace:
- `configmap.yaml` for non-sensitive environment configuration (`DB_HOST=mysql`, `PORT=5000`).
- `secrets.example.yaml` template for `teamconnect-secrets` (`DB_USER`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `JWT_SECRET`).
- `mysql-pvc.yaml` (`1Gi` `ReadWriteOnce`) mounted into `mysql-deployment.yaml`.
- `backend-deployment.yaml` (1 replica, `IfNotPresent`, `/health` readiness & liveness probes, CPU/memory requests & limits) exposed internally via `backend-service.yaml` (`ClusterIP:5000`).
- `frontend-deployment.yaml` exposed via `frontend-service.yaml` (`NodePort:30080`).

## 6. Prometheus & Grafana (Observability)
- `backend/src/config/metrics.js` uses `prom-client` to expose `/metrics` with default Node.js process/memory metrics plus `teamconnect_http_requests_total`, `teamconnect_http_errors_total`, `teamconnect_http_request_duration_seconds`, `teamconnect_active_socket_clients`, and `teamconnect_app_uptime_seconds`.
- `monitoring/prometheus/prometheus.yml` scrapes `backend:5000/metrics` every 15s.
- `monitoring/grafana/provisioning/` auto-configures Prometheus and loads `teamconnect-dashboard.json` on startup.
