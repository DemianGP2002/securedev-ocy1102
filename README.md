# SecureDev para la evaluación OCY1102

Proyecto de referencia en Node.js. Incluye una página de consulta con controles defensivos, Jenkins, Docker, análisis estático y de dependencias, OWASP ZAP pasivo y monitorización con Prometheus y Grafana. La aplicación original del curso se debe incorporar desde su propio repositorio. Esta referencia solo tiene consulta de texto, salud y métricas. Las revisiones de SQL, autenticación y secretos se documentan a partir de las funciones que realmente tenga el proyecto original.

## 1. Pruebas locales

Requisitos: Node.js 24, npm y acceso al registro de npm.

```sh
npm ci --ignore-scripts --no-audit
npm test
npm audit --omit=dev --audit-level=high
npm start
```

Abre `http://localhost:8080/` para comprobar la consulta. Puedes comprobar `/health` y `/metrics` desde el navegador. Detén el proceso local antes de desplegar en Docker, ya que ambos utilizan el puerto 8080.

## 2. Jenkins y Docker

1. Publica el código en un repositorio Git de confianza. Conserva el manifiesto, el lockfile, el Jenkinsfile y las carpetas ocultas.
2. Prepara un agente Linux dedicado, con etiqueta `securedev-lab`, Git, Node.js 24, npm, curl, Docker Engine y Docker Compose v2. Verifica `docker info` y `docker compose version` desde el usuario que ejecuta Jenkins. La configuración usa el daemon Docker del mismo host para que los montajes y puertos locales apunten al agente. Si usas Windows con Docker Desktop, usa un agente Linux con acceso operativo a Docker, por ejemplo dentro de WSL2. Mantén el workspace accesible para los montajes de Compose mientras el entorno siga en ejecución.
3. Habilita los complementos **Pipeline**, **Git**, **Credentials Binding** y **Timestamper**. En Jenkins agrega una credencial de tipo **Secret text** con ID `securedev-grafana-admin`. Es la clave inicial de Grafana. El usuario inicial es `admin`. Un volumen ya inicializado conserva su contraseña previa.
4. Crea un trabajo de tipo **Pipeline**. En **Definition** selecciona **Pipeline script from SCM**, elige **Git**, ingresa la URL y la rama de confianza, y deja `Jenkinsfile` como **Script Path**. Haz una primera ejecución para cargar el parámetro `DESPLEGAR`. En **Build with Parameters**, marca `DESPLEGAR` para una corrida completa. Configura un disparador Git o la opción **Poll SCM** si necesitas demostrar revisión continua. Las solicitudes de terceros se revisan antes de ejecutar su código en este agente con acceso a Docker y credenciales.
5. En Jenkins captura la vista de etapas, el número de build y la lista de artefactos. Si una compuerta falla, registra la etapa y su resultado. Corrige en otro commit y conserva ambas ejecuciones. ZAP se ejecuta únicamente en el staging desechable del build, en una red Docker interna. Las reglas CSP, X-Frame-Options y X-Content-Type-Options pueden bloquear la promoción. Las demás advertencias deben revisarse en el informe.
6. Captura la lectura del `app_image_id` en `trazabilidad.txt` y `despliegue.txt`. Deben coincidir. Promoción usa la imagen aprobada del build. Conserva la etiqueta del último build sano. Una recuperación se puede hacer con esa etiqueta y `docker compose -p securedev-prod up -d --no-build --wait` desde la revisión de configuración que corresponda. La recuperación requiere la misma credencial de Grafana en el entorno.

Un build de Jenkins puede fallar si un proveedor de imágenes o el registro de npm no responde. Los informes de auditoría inválidos también detienen la promoción. Semgrep aplica dos reglas locales al archivo `server.js`. Para el código docente revisa la cobertura de sus archivos y ajusta los lenguajes, las rutas, los tests y el gestor de dependencias.

## 3. Monitorización y ejercicio de disponibilidad

Accede desde el host del agente a Grafana en `http://127.0.0.1:3000` y abre **SecureDev | Operación**. Prometheus queda en `http://127.0.0.1:9090`. Comprueba **Status → Target health** o `/targets`. El objetivo `securedev` debe aparecer sano. El dashboard se actualiza cada 10 segundos. Una consulta normal y una visita a una ruta inexistente permiten observar tráfico 2xx y 4xx. La salud de Docker añade peticiones 2xx y el contador de 4xx por sí solo no identifica un ataque.

Para la prueba de disponibilidad, usa únicamente tu producción simulada. Guarda la hora de inicio y el valor de `up`. Desde el workspace donde está el Compose, define `APP_IMAGE` con la etiqueta que figura en `trazabilidad.txt` y `GRAFANA_ADMIN_PASSWORD` en el entorno de tu terminal. Evita registrar la contraseña. En Bash puedes usar `read -rs GRAFANA_ADMIN_PASSWORD; export GRAFANA_ADMIN_PASSWORD`.

```sh
docker compose -p securedev-prod stop app
# Comprueba up=0 y espera aproximadamente 1 minuto para ver la alerta en firing.
docker compose -p securedev-prod start --wait app
curl -fsS http://127.0.0.1:8080/health
```

Captura Grafana antes, durante y después, y Prometheus en `/alerts` mientras **SecureDevNoDisponible** aparece activa. Registra la hora, la acción de recuperación y el retorno a `up=1`. Usa `docker compose -p securedev-prod ps` y `docker compose -p securedev-prod logs --since 5m app` para diagnosticar si el contenedor no vuelve. La alerta se basa en fallos de recolección, que también pueden deberse a red o métricas. El ejercicio es una interrupción controlada del laboratorio.

## 4. Dependencias y evidencia del parcheo

En GitHub habilita el gráfico de dependencias, Dependabot alerts y Dependabot security updates, según los permisos del repositorio. `.github/dependabot.yml` programa revisiones semanales para npm y la imagen base del Dockerfile. Las demás imágenes de herramientas y monitoreo se revisan por separado. Evita aprobar automáticamente cambios de versión mayor. Para cada alerta real, registra paquete, versión, aviso GHSA o CVE confirmado, impacto, PR, versión corregida, resultado de pruebas y resolución. Deja en blanco los campos que sigan pendientes. Un bloqueante alto o crítico impide la promoción de esta implementación. Los hallazgos de menor severidad se registran para revisión.

## 5. Orden de las evidencias

| Evidencia | Qué debe verse |
|---|---|
| E01 Jenkins | Configuración SCM, diagrama de etapas, número de build y estado |
| E02 Revisión y mitigación | Archivo y línea, diff, commit correctivo, informe SAST y regresión |
| E03 ZAP | Etapa y artefacto HTML, alerta con regla, riesgo y ruta, comparación entre builds cuando exista una línea base del curso |
| E04 Monitorización | Objetivo Prometheus, dashboard Grafana, alerta del ejercicio controlado y recuperación |
| E05 Dependencias | Configuración de Dependabot, PR real si existe, cambios de lockfile e informe de auditoría |
| E06 Auditoría | Artefactos archivados, commit, identificación de imagen y resultado de despliegue |

Para una comparación del curso, asigna una referencia a su código inicial y otra al commit corregido. Usa el mismo alcance de rutas y guarda los reportes separados. Vincula cada hallazgo con su evidencia y evita inferir que una alerta está resuelta si el recurso dejó de ser alcanzable. El análisis pasivo revisa las respuestas que pudo observar. Complementa con revisión de código y pruebas defensivas específicas de cada control.
