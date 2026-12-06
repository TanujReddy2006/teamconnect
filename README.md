# TeamConnect — Real-Time Team Communication Platform with End-to-End DevOps Automation

## 1. Project Overview
**TeamConnect** is a lightweight, real-time internal team communication platform built to demonstrate an end-to-end DevOps workflow. It pairs a clean React + Node.js + Socket.IO + MySQL 8 application with multi-stage Docker builds, Docker Compose orchestration, a declarative 11-stage Jenkins CI/CD pipeline, Kubernetes manifests, and Prometheus + Grafana observability.

## 2. Problem Statement
Modern engineering teams rely on real-time communication tools, yet academic projects often focus solely on application features while neglecting automated testing, containerization, repeatable database migrations, CI/CD pipelines, orchestration, and monitoring. TeamConnect bridges this gap by prioritizing production-style DevOps automation (70%) alongside a focused, reliable real-time messaging application (30%).

## 3. Objectives
- Implement secure JWT authentication (`bcrypt` password hashing) and role-based access control.
- Deliver real-time channel and direct messaging over Socket.IO with MySQL 8 persistence.
- Containerize frontend (Vite + Nginx reverse proxy) and backend (Node.js non-root multi-stage build).
- Automate linting, testing (JUnit XML), image building, and deployment via Jenkinsfile.
- Orchestrate workloads in Kubernetes with ConfigMaps, Secrets, PVCs, probes, and resource limits.
- Collect and visualize real-time HTTP, latency, memory, uptime, and WebSocket metrics using Prometheus and Grafana.

## 4. Technology Stack
- **Frontend:** React 18, Vite, HTML5, CSS3, JavaScript (ES2022), Socket.IO Client, Nginx
- **Backend:** Node.js 22 LTS, Express.js, Socket.IO, JWT, bcrypt, Helmet, express-rate-limit, express-validator, prom-client
- **Database:** MySQL 8.0 (`mysql2`), repeatable SQL migrations
- **Testing & Quality:** Jest, Supertest, Vitest, React Testing Library, ESLint, JUnit XML reporting
- **DevOps & Monitoring:** Git, GitHub, Docker, Docker Compose, Jenkins, Kubernetes, Prometheus, Grafana

## 5. System Architecture
```
[Browser]
   |
   | HTTP / WebSocket (Port 80 / NodePort 30080)
   v
[Frontend Container (Nginx)]
   |-- Static React SPA (/)
   |-- Reverse Proxy (/api/*, /health, /socket.io/*)
          |
          v
[Backend Container (Node.js + Express + Socket.IO, Port 5000)]
   |-- REST API + JWT Auth + Socket.IO Rooms
   |-- /metrics (prom-client) <--- Scraped every 15s by [Prometheus :9090] ---> [Grafana :3000]
   |
   v
[MySQL 8.0 Container (Port 3306)]
   |-- Persistent Volume (mysql_data / mysql-pvc)
```

## 6. Application Architecture
- **REST APIs (`/api/auth`, `/api/channels`, `/api/conversations`, `/api/admin`):** Handle registration, login, profile, channel listing/joining, message history loading, user search, direct conversation creation, and admin user/channel management.
- **Socket.IO (`/socket.io/`):** Authenticates connections via JWT, auto-joins authorized channel/conversation rooms, persists messages to MySQL before broadcasting `message:new`, prevents duplicate submissions using `clientMessageId`, and tracks online/offline presence.

## 7. Database Schema
Located in `database/init/01_schema.sql` and `database/migrations/001_initial_schema.sql`:
- `users` (`id`, `name`, `email`, `password_hash`, `role`, `is_active`, `created_at`)
- `channels` (`id`, `name`, `description`, `created_at`) — seeded with `General`, `Development`, `Announcements`
- `channel_members` (`id`, `channel_id`, `user_id`, `joined_at`)
- `conversations` (`id`, `created_at`)
- `conversation_members` (`id`, `conversation_id`, `user_id`, `joined_at`)
- `messages` (`id`, `sender_id`, `channel_id`, `conversation_id`, `content`, `client_message_id`, `created_at`) with a MySQL `CHECK` constraint enforcing each message belongs to exactly one channel or one conversation.

## 8. Project Directory Structure
```text
teamconnect/
├── frontend/
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/
│   │   │   ├── AdminPanel.jsx
│   │   │   ├── AuthForm.jsx
│   │   │   └── ChatWorkspace.jsx
│   │   ├── App.jsx
│   │   ├── App.test.jsx
│   │   ├── main.jsx
│   │   ├── setupTests.js
│   │   └── styles.css
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vite.config.js
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/ (db.js, env.js, metrics.js)
│   │   ├── controllers/ (adminController.js, authController.js, channelController.js, conversationController.js)
│   │   ├── middleware/ (auth.js, errorHandler.js, validate.js)
│   │   ├── models/ (channelModel.js, conversationModel.js, messageModel.js, userModel.js)
│   │   ├── routes/ (adminRoutes.js, authRoutes.js, channelRoutes.js, conversationRoutes.js)
│   │   ├── sockets/ (chatSocket.js)
│   │   ├── utils/ (migrate.js)
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── api.test.js
│   │   └── integration.db.test.js
│   ├── Dockerfile
│   └── package.json
├── database/
│   ├── init/01_schema.sql
│   └── migrations/001_initial_schema.sql
├── jenkins/
│   └── JENKINS_SETUP.md
├── k8s/
│   ├── namespace.yaml
│   ├── configmap.yaml
│   ├── secrets.example.yaml
│   ├── mysql-pvc.yaml
│   ├── mysql-deployment.yaml
│   ├── mysql-service.yaml
│   ├── backend-deployment.yaml
│   ├── backend-service.yaml
│   ├── frontend-deployment.yaml
│   └── frontend-service.yaml
├── monitoring/
│   ├── prometheus/prometheus.yml
│   └── grafana/
│       ├── provisioning/datasources/datasource.yml
│       ├── provisioning/dashboards/dashboard.yml
│       └── dashboards/teamconnect-dashboard.json
├── docker-compose.yml
├── Jenkinsfile
├── .env.example
├── .gitignore
├── DEVOPS_GUIDE.md
├── TEST_RESULTS.md
└── README.md
```

## 9. Local Installation (Windows PowerShell)
```powershell
git clone <your-github-repo-url>
cd "Deveops Chatting App"
Copy-Item .env.example .env
```

## 10. Environment Configuration
Edit `.env` and replace all placeholder secrets (`JWT_SECRET`, `DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `GRAFANA_ADMIN_PASSWORD`). Never commit `.env` or `k8s/secrets.yaml` to Git.

## 11. Running Without Docker
Ensure MySQL 8 is running locally, then:
```powershell
# Terminal 1: Backend
cd backend
npm ci
npm run migrate
npm run dev

# Terminal 2: Frontend
cd frontend
npm ci
npm run dev
```
Open `http://localhost:5173`.

## 12. Running With Docker Compose
Start Docker Desktop, then run:
```powershell
docker compose up -d --build
docker compose ps
```
Access URLs:
- **Frontend:** `http://localhost`
- **Backend Health:** `http://localhost:5000/health`
- **Backend Metrics:** `http://localhost:5000/metrics`
- **Prometheus:** `http://localhost:9090`
- **Grafana:** `http://localhost:3000` (default `admin` / value in `.env`)

Verify persistence across container recreation:
```powershell
docker compose down
docker compose up -d
```
(`mysql_data` volume preserves all users, channels, and messages.)

## 13. Jenkins Installation and Configuration
See [jenkins/JENKINS_SETUP.md](file:///d:/Deveops%20Chatting%20App/jenkins/JENKINS_SETUP.md) for required plugins (`Pipeline`, `Git`, `JUnit`, `Credentials Binding`, `Docker Pipeline`) and credential IDs (`teamconnect-jwt-secret`, `teamconnect-db-password`, `teamconnect-mysql-root-password`, `teamconnect-kubeconfig`).

## 14. CI/CD Pipeline Explanation
The declarative `Jenkinsfile` runs 11 stages:
1. **Checkout** (branch & commit SHA)
2. **Environment Verification** (Node, npm, Docker, Docker Compose)
3. **Install Dependencies** (`npm ci` in backend & frontend)
4. **Code Validation** (`npm run lint`)
5. **Automated Testing** (Jest + Vitest with JUnit XML publishing)
6. **Build** (Vite production build + backend initialization check)
7. **Docker Image Build** (versioned with Git commit SHA + `:latest`)
8. **Docker Image Verification** (`docker image inspect`)
9. **Deployment** (Docker Compose and optional Kubernetes deployment via credentials)
10. **Deployment Verification** (HTTP health checks & `kubectl rollout status`)
11. **Notifications** (clear build summary in `post`)

> **Tip:** Enable **Poll SCM (`* * * * *`)** in Jenkins Build Triggers to automatically run the pipeline whenever new commits are pushed to `main`.

## 15. Kubernetes Setup and Deployment
Enable Kubernetes in Docker Desktop, build the local images, create the Secret, and apply manifests:
```powershell
docker build -t teamconnect-backend:latest ./backend
docker build -t teamconnect-frontend:latest ./frontend

kubectl apply -f k8s/namespace.yaml
Copy-Item k8s/secrets.example.yaml k8s/secrets.yaml
# Edit k8s/secrets.yaml with real passwords, then apply:
kubectl apply -f k8s/secrets.yaml
kubectl apply -f k8s/

kubectl get deployments -n teamconnect
kubectl get pods -n teamconnect
kubectl get services -n teamconnect
kubectl get pvc -n teamconnect
```
Access the frontend via NodePort at `http://localhost:30080`.

Inspection & rollout verification commands:
```powershell
kubectl rollout status deployment/mysql -n teamconnect
kubectl rollout status deployment/backend -n teamconnect
kubectl rollout status deployment/frontend -n teamconnect
kubectl logs -n teamconnect deployment/backend
kubectl describe pod -n teamconnect -l app=backend
```

## 16. Prometheus Configuration
Prometheus scrapes `backend:5000/metrics` every 15 seconds using `monitoring/prometheus/prometheus.yml`. Collected metrics include `teamconnect_http_requests_total`, `teamconnect_http_errors_total`, `teamconnect_http_request_duration_seconds`, `teamconnect_active_socket_clients`, `teamconnect_app_uptime_seconds`, and `teamconnect_process_resident_memory_bytes`.

## 17. Grafana Dashboard Access
Grafana automatically provisions the Prometheus datasource (`monitoring/grafana/provisioning/datasources/datasource.yml`) and loads **TeamConnect Application Monitoring** (`monitoring/grafana/dashboards/teamconnect-dashboard.json`) on startup at `http://localhost:3000`.

## 18. Testing Instructions
```powershell
# Backend unit/API/Socket.IO tests
cd backend
npm run lint
npm test

# Frontend component tests
cd ../frontend
npm run lint
npm test
npm run build
```

## 19. Troubleshooting
- **Docker daemon not running:** Start Docker Desktop before running `docker compose` or `docker build`.
- **MySQL connection refused on startup:** Backend waits on `service_healthy` in Compose and retries/reconnects in Kubernetes; check `docker compose logs mysql`.
- **Kubernetes `ErrImagePull`:** Ensure `imagePullPolicy: IfNotPresent` is set and images `teamconnect-backend:latest` / `teamconnect-frontend:latest` are built locally on Docker Desktop.

## 20. Limitations and Future Enhancements
- **Single-Replica Socket.IO Limitation:** Socket.IO rooms and online presence (`onlineUsers` Map) are stored in single-process memory. Scaling the backend beyond 1 replica requires a shared adapter such as `@socket.io/redis-adapter` and Redis for cross-pod broadcasting and presence.
- **Future Enhancements:** Add Redis adapter for horizontal backend scaling, TLS termination via Kubernetes Ingress, and automated Helm chart packaging.
# teamconnect
