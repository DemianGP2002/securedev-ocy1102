const http = require('node:http');
const escapeHtml = require('escape-html');

const counters = new Map();
const securityHeaders = {
  'Content-Security-Policy': "default-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer'
};

function send(response, status, contentType, body) {
  const statusClass = `${Math.floor(status / 100)}xx`;
  counters.set(statusClass, (counters.get(statusClass) ?? 0) + 1);
  response.writeHead(status, { ...securityHeaders, 'Content-Type': contentType });
  response.end(body);
}

function handle(request, response) {
  let url;
  try {
    url = new URL(request.url, 'http://localhost');
  } catch {
    return send(response, 400, 'text/plain; charset=utf-8', 'URL inválida');
  }
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return send(response, 405, 'text/plain; charset=utf-8', 'Método no permitido');
  }

  if (url.pathname === '/metrics') {
    const lines = ['# HELP securedev_http_responses_total Respuestas HTTP por familia de estado.',
      '# TYPE securedev_http_responses_total counter'];
    for (const statusClass of ['2xx', '4xx', '5xx']) {
      lines.push(`securedev_http_responses_total{status_class="${statusClass}"} ${counters.get(statusClass) ?? 0}`);
    }
    response.writeHead(200, { ...securityHeaders, 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
    return response.end(`${lines.join('\n')}\n`);
  }
  if (url.pathname === '/health') {
    return send(response, 200, 'application/json', '{"status":"ok"}');
  }
  if (url.pathname !== '/') {
    return send(response, 404, 'text/plain; charset=utf-8', 'Ruta desconocida');
  }

  const query = url.searchParams.getAll('q');
  if (query.length > 1 || (query[0]?.length ?? 0) > 120) {
    return send(response, 400, 'text/plain; charset=utf-8', 'Consulta inválida');
  }

  const label = escapeHtml(query[0] ?? '');
  const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>SecureDev</title>
  <h1>SecureDev</h1><form method="get"><label>Consulta <input name="q" maxlength="120"></label>
  <button>Buscar</button></form><p>Consulta recibida: ${label}</p></html>`;
  return send(response, 200, 'text/html; charset=utf-8', html);
}

const server = http.createServer(handle);
if (require.main === module) {
  server.listen(Number(process.env.PORT ?? 8080), '0.0.0.0');
}
module.exports = server;
