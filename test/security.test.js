const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const server = require('../server');

let origin;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test('publica las cabeceras del control preventivo', async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  await response.text();
});

test('escapa caracteres de una consulta de texto', async () => {
  const query = new URLSearchParams({ q: 'A & B < C > D' });
  const response = await fetch(`${origin}/?${query}`);
  assert.match(await response.text(), /A &amp; B &lt; C &gt; D/);
});

test('rechaza entradas repetidas y que exceden el máximo', async () => {
  for (const query of ['q=uno&q=dos', `q=${'a'.repeat(121)}`]) {
    const response = await fetch(`${origin}/?${query}`);
    assert.equal(response.status, 400);
    await response.text();
  }
});

test('publica la salud y un contador de respuestas', async () => {
  const health = await fetch(`${origin}/health`);
  assert.deepEqual(await health.json(), { status: 'ok' });
  const missing = await fetch(`${origin}/ruta-inexistente`);
  assert.equal(missing.status, 404);
  await missing.text();
  const metrics = await fetch(`${origin}/metrics`);
  assert.match(await metrics.text(), /securedev_http_responses_total\{status_class="4xx"\} [1-9][0-9]*/);
});

test('limita los métodos HTTP al alcance de la aplicación', async () => {
  const response = await fetch(origin, { method: 'POST' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET');
  await response.text();
});
