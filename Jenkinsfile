pipeline {
    agent any

    parameters {
        booleanParam(
            name: 'DEPLOY_DOCKER_COMPOSE',
            defaultValue: true,
            description: 'Deploy locally using Docker Compose'
        )
        booleanParam(
            name: 'DEPLOY_TO_K8S',
            defaultValue: false,
            description: 'Deploy to Kubernetes cluster using kubeconfig credential'
        )
        string(
            name: 'K8S_NAMESPACE',
            defaultValue: 'teamconnect',
            description: 'Target Kubernetes namespace'
        )
    }

    environment {
        IMAGE_TAG = "${env.GIT_COMMIT ? env.GIT_COMMIT.take(7) : 'local-' + env.BUILD_NUMBER}"
        BACKEND_IMAGE = "teamconnect-backend"
        FRONTEND_IMAGE = "teamconnect-frontend"
        CI = "true"
    }

    stages {
        stage('1. Checkout') {
            steps {
                checkout scm
                script {
                    def branch = env.GIT_BRANCH ?: 'unknown'
                    def commit = env.GIT_COMMIT ?: 'unknown'
                    echo "Checked out branch: ${branch}"
                    echo "Commit SHA: ${commit} (Image tag: ${env.IMAGE_TAG})"
                }
            }
        }

        stage('2. Environment Verification') {
            steps {
                script {
                    if (isUnix()) {
                        sh '''
                            node -v
                            npm -v
                            docker --version
                            docker compose version
                        '''
                    } else {
                        powershell '''
                            node -v
                            npm -v
                            docker --version
                            docker compose version
                        '''
                    }
                }
            }
        }

        stage('3. Install Dependencies') {
            steps {
                dir('backend') {
                    script {
                        if (isUnix()) { sh 'npm ci' } else { powershell 'npm ci' }
                    }
                }
                dir('frontend') {
                    script {
                        if (isUnix()) { sh 'npm ci' } else { powershell 'npm ci' }
                    }
                }
            }
        }

        stage('4. Code Validation') {
            steps {
                dir('backend') {
                    script {
                        if (isUnix()) { sh 'npm run lint' } else { powershell 'npm run lint' }
                    }
                }
                dir('frontend') {
                    script {
                        if (isUnix()) { sh 'npm run lint' } else { powershell 'npm run lint' }
                    }
                }
            }
        }

        stage('5. Automated Testing') {
            steps {
                dir('backend') {
                    script {
                        if (isUnix()) { sh 'npm run test:ci' } else { powershell 'npm run test:ci' }
                    }
                }
                dir('frontend') {
                    script {
                        if (isUnix()) { sh 'npm run test:ci' } else { powershell 'npm run test:ci' }
                    }
                }
            }
            post {
                always {
                    junit allowEmptyResults: false, testResults: 'backend/junit.xml,frontend/junit.xml'
                }
            }
        }

        stage('6. Build') {
            steps {
                dir('frontend') {
                    script {
                        if (isUnix()) { sh 'npm run build' } else { powershell 'npm run build' }
                    }
                }
                dir('backend') {
                    script {
                        if (isUnix()) {
                            sh 'node -e "require(\'./src/app\').createApp(); console.log(\'Backend app initialized OK\');"'
                        } else {
                            powershell 'node -e "require(\'./src/app\').createApp(); console.log(\'Backend app initialized OK\');"'
                        }
                    }
                }
            }
        }

        stage('7. Docker Image Build') {
            steps {
                script {
                    if (isUnix()) {
                        sh """
                            docker build -t ${BACKEND_IMAGE}:${IMAGE_TAG} -t ${BACKEND_IMAGE}:latest ./backend
                            docker build -t ${FRONTEND_IMAGE}:${IMAGE_TAG} -t ${FRONTEND_IMAGE}:latest ./frontend
                        """
                    } else {
                        powershell """
                            docker build -t ${BACKEND_IMAGE}:${IMAGE_TAG} -t ${BACKEND_IMAGE}:latest ./backend
                            docker build -t ${FRONTEND_IMAGE}:${IMAGE_TAG} -t ${FRONTEND_IMAGE}:latest ./frontend
                        """
                    }
                }
            }
        }

        stage('8. Docker Image Verification') {
            steps {
                script {
                    if (isUnix()) {
                        sh """
                            docker image inspect ${BACKEND_IMAGE}:${IMAGE_TAG} --format '{{.RepoTags}} {{.Size}}'
                            docker image inspect ${FRONTEND_IMAGE}:${IMAGE_TAG} --format '{{.RepoTags}} {{.Size}}'
                        """
                    } else {
                        powershell """
                            docker image inspect ${BACKEND_IMAGE}:${IMAGE_TAG} --format '{{.RepoTags}} {{.Size}}'
                            docker image inspect ${FRONTEND_IMAGE}:${IMAGE_TAG} --format '{{.RepoTags}} {{.Size}}'
                        """
                    }
                }
            }
        }

        stage('9a. Deploy with Docker Compose') {
            when {
                expression { params.DEPLOY_DOCKER_COMPOSE == true }
            }
            steps {
                withCredentials([
                    string(credentialsId: 'teamconnect-jwt-secret', variable: 'JWT_SECRET'),
                    string(credentialsId: 'teamconnect-db-password', variable: 'DB_PASSWORD'),
                    string(credentialsId: 'teamconnect-mysql-root-password', variable: 'MYSQL_ROOT_PASSWORD')
                ]) {
                    script {
                        if (isUnix()) {
                            sh 'docker compose up -d'
                        } else {
                            powershell 'docker compose up -d'
                        }
                    }
                }
            }
        }

        stage('9b. Deploy to Kubernetes') {
            when {
                expression { params.DEPLOY_TO_K8S == true }
            }
            steps {
                withCredentials([
                    file(credentialsId: 'teamconnect-kubeconfig', variable: 'KUBECONFIG'),
                    string(credentialsId: 'teamconnect-jwt-secret', variable: 'JWT_SECRET'),
                    string(credentialsId: 'teamconnect-db-password', variable: 'DB_PASSWORD'),
                    string(credentialsId: 'teamconnect-mysql-root-password', variable: 'MYSQL_ROOT_PASSWORD')
                ]) {
                    script {
                        if (isUnix()) {
                            sh """
                                kubectl cluster-info
                                kubectl apply -f k8s/namespace.yaml
                                kubectl create secret generic teamconnect-secrets -n ${K8S_NAMESPACE} \
                                  --from-literal=JWT_SECRET="\$JWT_SECRET" \
                                  --from-literal=DB_USER=teamconnect_user \
                                  --from-literal=DB_PASSWORD="\$DB_PASSWORD" \
                                  --from-literal=MYSQL_ROOT_PASSWORD="\$MYSQL_ROOT_PASSWORD" \
                                  --dry-run=client -o yaml | kubectl apply -f -
                                kubectl apply -f k8s/configmap.yaml
                                kubectl apply -f k8s/mysql-pvc.yaml
                                kubectl apply -f k8s/mysql-deployment.yaml
                                kubectl apply -f k8s/mysql-service.yaml
                                kubectl apply -f k8s/backend-deployment.yaml
                                kubectl apply -f k8s/backend-service.yaml
                                kubectl apply -f k8s/frontend-deployment.yaml
                                kubectl apply -f k8s/frontend-service.yaml
                            """
                        } else {
                            powershell """
                                kubectl cluster-info
                                if (\$LASTEXITCODE -ne 0) { throw "Kubernetes cluster is unavailable" }
                                kubectl apply -f k8s/namespace.yaml
                                kubectl create secret generic teamconnect-secrets -n ${K8S_NAMESPACE} `
                                  --from-literal=JWT_SECRET="\$env:JWT_SECRET" `
                                  --from-literal=DB_USER=teamconnect_user `
                                  --from-literal=DB_PASSWORD="\$env:DB_PASSWORD" `
                                  --from-literal=MYSQL_ROOT_PASSWORD="\$env:MYSQL_ROOT_PASSWORD" `
                                  --dry-run=client -o yaml | kubectl apply -f -
                                kubectl apply -f k8s/configmap.yaml
                                kubectl apply -f k8s/mysql-pvc.yaml
                                kubectl apply -f k8s/mysql-deployment.yaml
                                kubectl apply -f k8s/mysql-service.yaml
                                kubectl apply -f k8s/backend-deployment.yaml
                                kubectl apply -f k8s/backend-service.yaml
                                kubectl apply -f k8s/frontend-deployment.yaml
                                kubectl apply -f k8s/frontend-service.yaml
                            """
                        }
                    }
                }
            }
        }

        stage('10. Deployment Verification') {
            steps {
                script {
                    if (params.DEPLOY_DOCKER_COMPOSE) {
                        if (isUnix()) {
                            sh '''
                                sleep 10
                                curl -sf http://localhost:5000/health || curl -sf http://host.docker.internal:5000/health
                                curl -sf -o /dev/null http://localhost:80/ || curl -sf -o /dev/null http://host.docker.internal:80/
                                docker compose ps
                            '''
                        } else {
                            powershell '''
                                Start-Sleep -Seconds 10
                                Invoke-WebRequest -UseBasicParsing -Uri http://localhost:5000/health | Select-Object -ExpandProperty Content
                                Invoke-WebRequest -UseBasicParsing -Uri http://localhost:80/ | Select-Object -ExpandProperty StatusCode
                                docker compose ps
                            '''
                        }
                    }
                    if (params.DEPLOY_TO_K8S) {
                        withCredentials([file(credentialsId: 'teamconnect-kubeconfig', variable: 'KUBECONFIG')]) {
                            if (isUnix()) {
                                sh """
                                    kubectl rollout status deployment/mysql -n ${K8S_NAMESPACE} --timeout=180s
                                    kubectl rollout status deployment/backend -n ${K8S_NAMESPACE} --timeout=120s
                                    kubectl rollout status deployment/frontend -n ${K8S_NAMESPACE} --timeout=120s
                                    kubectl get pods,svc -n ${K8S_NAMESPACE}
                                """
                            } else {
                                powershell """
                                    kubectl rollout status deployment/mysql -n ${K8S_NAMESPACE} --timeout=180s
                                    kubectl rollout status deployment/backend -n ${K8S_NAMESPACE} --timeout=120s
                                    kubectl rollout status deployment/frontend -n ${K8S_NAMESPACE} --timeout=120s
                                    kubectl get pods,svc -n ${K8S_NAMESPACE}
                                """
                            }
                        }
                    }
                }
            }
        }
    }

    post {
        success {
            echo "===================================================="
            echo "BUILD SUCCEEDED: TeamConnect #${env.BUILD_NUMBER}"
            echo "Image Tag: ${env.IMAGE_TAG}"
            echo "===================================================="
        }
        failure {
            echo "===================================================="
            echo "BUILD FAILED: TeamConnect #${env.BUILD_NUMBER}"
            echo "Check test reports and stage logs for details."
            echo "===================================================="
        }
    }
}
