#!/bin/sh
set -eu

tool=ghcr.io/zaproxy/zaproxy:stable
docker pull "$tool"
docker image inspect --format 'zap_image_id={{.Id}}' "$tool" >> reports/trazabilidad.txt
mkdir -p reports/zap
cp security/zap.conf reports/zap/reglas.conf
# El contenedor ZAP escribe con un UID distinto al de Jenkins.
chmod 1777 reports/zap

result=0
docker run --rm --network "sd-net-$DOCKER_RUN_ID" -v "$PWD/reports/zap:/zap/wrk:rw" "$tool" \
    zap-baseline.py -t http://staging:8080/ -m 1 -T 5 -c reglas.conf -r zap.html -J zap.json || result=$?
printf 'zap_exit=%s\n' "$result" >> reports/trazabilidad.txt
case "$result" in
    0|2)
        test -s reports/zap/zap.html
        test -s reports/zap/zap.json
        if [ "$result" = 2 ]; then
            echo 'ZAP reportó advertencias para revisión. No hubo reglas FAIL.'
        fi
        ;;
    *)
        exit "$result"
        ;;
esac
