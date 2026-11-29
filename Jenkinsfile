pipeline {
    agent { label 'securedev-lab' }

    options {
        skipDefaultCheckout()
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 25, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    parameters {
        booleanParam(name: 'DESPLEGAR', defaultValue: false,
                     description: 'Promover a producción simulada luego de aprobar los controles')
    }

    stages {
        stage('Código y trazabilidad') {
            steps {
                checkout scm
                script {
                    env.REVISION = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                    env.APP_IMAGE = "securedev-app:${env.REVISION}-${env.BUILD_NUMBER}"
                    env.DOCKER_RUN_ID = sh(
                        script: 'printf "%s" "$BUILD_TAG" | sha256sum | cut -c1-16',
                        returnStdout: true
                    ).trim()
                }
                sh '''
                    rm -rf reports
                    mkdir -p reports
                    printf 'build=%s\nurl=%s\ncommit=%s\nimage_tag=%s\nutc=%s\n' \
                        "$BUILD_TAG" "${BUILD_URL:-}" "$REVISION" "$APP_IMAGE" "$(date -u +%FT%TZ)" \
                        > reports/trazabilidad.txt
                    node --version >> reports/trazabilidad.txt
                    npm --version >> reports/trazabilidad.txt
                    docker --version >> reports/trazabilidad.txt
                    docker compose version >> reports/trazabilidad.txt
                '''
            }
        }

        stage('Construcción') {
            steps {
                sh 'npm ci --ignore-scripts --no-audit'
                sh 'docker build --pull --label "org.opencontainers.image.revision=$REVISION" -t "$APP_IMAGE" .'
                sh '''
                    docker image inspect --format 'app_image_id={{.Id}}' "$APP_IMAGE" >> reports/trazabilidad.txt
                '''
            }
        }

        stage('Pruebas') {
            steps {
                sh '''
                    if npm test > reports/pruebas.txt 2>&1; then
                        cat reports/pruebas.txt
                    else
                        result=$?
                        cat reports/pruebas.txt
                        exit "$result"
                    fi
                '''
            }
        }

        stage('SAST Semgrep') {
            steps {
                sh '''
                    tool=semgrep/semgrep:1.125.0
                    docker pull "$tool"
                    docker image inspect --format 'semgrep_image_id={{.Id}}' "$tool" >> reports/trazabilidad.txt
                    docker run --rm --network none -e SEMGREP_SEND_METRICS=off \
                        -v "$PWD:/src:ro" -w /src "$tool" semgrep scan \
                        --metrics=off --disable-version-check --no-git-ignore --strict --error --json --config security/semgrep.yml server.js \
                        > reports/sast.json
                '''
            }
        }

        stage('SCA npm audit') {
            steps {
                sh '''
                    result=0
                    npm audit --omit=dev --audit-level=high --fetch-retries=1 --json > reports/sca.json || result=$?
                    node scripts/check-audit.js reports/sca.json
                    exit "$result"
                '''
            }
        }

        stage('Staging aislado') {
            steps {
                sh '''
                    docker network create --internal "sd-net-$DOCKER_RUN_ID"
                    docker run -d --name "sd-app-$DOCKER_RUN_ID" --network "sd-net-$DOCKER_RUN_ID" \
                        --network-alias staging --read-only --cap-drop ALL \
                        --security-opt no-new-privileges "$APP_IMAGE"
                    for try in $(seq 1 30); do
                        health=$(docker inspect --format '{{.State.Health.Status}}' "sd-app-$DOCKER_RUN_ID")
                        if [ "$health" = healthy ]; then exit 0; fi
                        sleep 2
                    done
                    docker logs "sd-app-$DOCKER_RUN_ID"
                    exit 1
                '''
            }
        }

        stage('DAST pasivo OWASP ZAP') {
            steps {
                sh 'sh scripts/zap-baseline.sh'
            }
        }

        stage('Despliegue y monitoreo') {
            when { expression { return params.DESPLEGAR } }
            steps {
                withCredentials([string(credentialsId: 'securedev-grafana-admin',
                                        variable: 'GRAFANA_ADMIN_PASSWORD')]) {
                    sh '''
                        docker compose -p securedev-prod up -d --no-build --wait --wait-timeout 90
                        docker compose -p securedev-prod ps > reports/despliegue.txt
                        deployed=$(docker compose -p securedev-prod ps -q app)
                        test -n "$deployed"
                        docker inspect --format 'app_image_id={{.Image}} health={{.State.Health.Status}}' "$deployed" \
                            >> reports/despliegue.txt
                        test "$(docker inspect --format '{{.Image}}' "$deployed")" = \
                            "$(docker image inspect --format '{{.Id}}' "$APP_IMAGE")"
                        curl -fsS --retry 5 --retry-all-errors --max-time 10 http://127.0.0.1:8080/health \
                            > reports/salud.json
                        curl -fsS --retry 5 --retry-all-errors --max-time 10 http://127.0.0.1:3000/api/health \
                            > reports/grafana-salud.json
                    '''
                }
            }
        }
    }

    post {
        always {
            sh '''
                if [ -n "${DOCKER_RUN_ID:-}" ]; then
                    docker rm -f "sd-app-$DOCKER_RUN_ID" 2>/dev/null || true
                    docker network rm "sd-net-$DOCKER_RUN_ID" 2>/dev/null || true
                fi
            '''
            archiveArtifacts artifacts: 'reports/*, reports/zap/*.html, reports/zap/*.json',
                             allowEmptyArchive: true, fingerprint: true
        }
    }
}
