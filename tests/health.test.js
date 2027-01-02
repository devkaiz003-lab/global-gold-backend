import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { app } from '../src/app.js';

async function withServer(run) {
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  try {
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
    server.closeAllConnections?.();
  }
}

test('GET /health returns process liveness and a request id', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.ok(Number.isNaN(Date.parse(body.timestamp)) === false);
    assert.ok(response.headers.get('x-request-id'));
  });
});

test('GET / returns service identity', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.service, 'Global Gold Market API');
    assert.equal(body.status, 'running');
    assert.equal(body.version, '1.2.0');
  });
});

test('unknown routes return JSON 404', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/not-a-real-route`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error, 'Route not found');
  });
});

test('invalid JSON is rejected with a safe 400 response', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{invalid'
    });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'Invalid request');
  });
});

test('published XAU market prices fail closed when database is unavailable', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/api/v1/market/prices`);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'Database is not configured');
  });
});

test('financial endpoints require authentication before disabled handler', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/api/v1/orders`, { method: 'POST' });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error, 'Bearer access token required');
  });
});

test('unknown methods are safely handled', async () => {
  await withServer(async baseUrl => {
    const response = await fetch(`${baseUrl}/health`, { method: 'POST' });
    assert.equal(response.status, 404);
  });
});
