# Jenkins CI/CD Setup Guide for TeamConnect

## 1. Required Jenkins Plugins
Install the following plugins from **Manage Jenkins -> Plugins -> Available plugins**:
- **Pipeline** (`workflow-aggregator`)
- **Git** (`git`)
- **GitHub** (`github`)
- **JUnit** (`junit`)
- **Credentials Binding** (`credentials-binding`)
- **Docker Pipeline** (`docker-workflow`)

## 2. Tool & Agent Prerequisites
Ensure the Jenkins agent has the following tools installed and available in `PATH`:
- Node.js 22 LTS & npm
- Docker Engine & Docker Compose v2 (`docker compose`)
- `kubectl` (required only if `DEPLOY_TO_K8S` is enabled)

## 3. Required Jenkins Credentials
Configure these in **Manage Jenkins -> Credentials -> System -> Global credentials**:

| Credential ID | Kind | Description |
|---|---|---|
| `teamconnect-jwt-secret` | Secret text | JWT signing secret (at least 32 random characters) |
| `teamconnect-db-password` | Secret text | MySQL application user password |
| `teamconnect-mysql-root-password` | Secret text | MySQL root password |
| `teamconnect-kubeconfig` | Secret file | Kubeconfig file for Kubernetes deployment (optional unless `DEPLOY_TO_K8S=true`) |

## 4. Pipeline Job Creation
1. Click **New Item** -> Enter `TeamConnect-Pipeline` -> Select **Pipeline** -> Click **OK**.
2. Under **Pipeline**, select **Pipeline script from SCM**.
3. Choose **Git**, enter your GitHub repository URL, and set Script Path to `Jenkinsfile`.
4. Save and click **Build with Parameters**.
