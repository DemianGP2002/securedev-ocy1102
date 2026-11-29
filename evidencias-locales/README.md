# Verificaciones locales de la aplicación de referencia

Se ejecutaron cinco pruebas de regresión con Node.js. Semgrep 1.125.0 analizó server.js con dos reglas de security/semgrep.yml y devolvió cero hallazgos. npm audit consultó el registro para las dependencias de producción del lockfile y devolvió cero avisos en la revisión. Las salidas adjuntas corresponden a esas corridas locales. Jenkins, ZAP, Docker Compose, Grafana y los PR de Dependabot requieren evidencia de su ejecución en el entorno del curso.
