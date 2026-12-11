const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createApp } = require('../app');

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('GET /api/health reports indexed products >= 10000', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.ok(data.indexedProducts >= 10000);
  assert.ok(data.trieBuildTimeMs >= 0);
});

test('GET /api/products supports pagination and category filtering', async () => {
  const res = await fetch(`${baseUrl}/api/products?page=1&limit=10&category=Smartphones`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.pagination.page, 1);
  assert.equal(data.pagination.limit, 10);
  assert.equal(data.products.length, 10);
  assert.ok(data.pagination.totalItems > 1000);
  assert.ok(data.products.every((p) => p.category === 'Smartphones'));
});

test('GET /api/products/:id returns product details and 404 for missing ID', async () => {
  const res = await fetch(`${baseUrl}/api/products/1`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.product.id, 1);
  assert.equal(data.product.name, 'Apple iPhone 15');

  const missing = await fetch(`${baseUrl}/api/products/9999999`);
  assert.equal(missing.status, 404);
});

test('GET /api/categories returns all 7 categories', async () => {
  const res = await fetch(`${baseUrl}/api/categories`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.categories.length, 7);
});

test('GET /api/search/trie and /api/search/linear return equivalent matches', async () => {
  const trieRes = await fetch(`${baseUrl}/api/search/trie?prefix=app&limit=15`);
  const linearRes = await fetch(`${baseUrl}/api/search/linear?prefix=app&limit=15`);
  assert.equal(trieRes.status, 200);
  assert.equal(linearRes.status, 200);

  const trieData = await trieRes.json();
  const linearData = await linearRes.json();

  assert.equal(trieData.algorithm, 'trie');
  assert.equal(linearData.algorithm, 'linear');
  assert.equal(trieData.totalMatches, linearData.totalMatches);
  assert.ok(trieData.totalMatches > 0);

  const trieIds = trieData.results.map((p) => p.id).sort((a, b) => a - b);
  const linearIds = linearData.results.map((p) => p.id).sort((a, b) => a - b);
  assert.deepEqual(trieIds, linearIds);
});

test('GET /api/search/trie handles non-existent and empty prefixes cleanly', async () => {
  const emptyRes = await fetch(`${baseUrl}/api/search/trie?prefix=`);
  const emptyData = await emptyRes.json();
  assert.equal(emptyData.totalMatches, 0);
  assert.deepEqual(emptyData.results, []);

  const missingRes = await fetch(`${baseUrl}/api/search/trie?prefix=zzznotfound`);
  const missingData = await missingRes.json();
  assert.equal(missingData.totalMatches, 0);
  assert.deepEqual(missingData.results, []);
});

test('GET /api/benchmark returns real benchmark measurements', async () => {
  const res = await fetch(`${baseUrl}/api/benchmark`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.generated, true);
  assert.ok(Array.isArray(data.datasets));
  assert.ok(data.datasets.length >= 5);
  assert.ok(data.primarySummary.overallSpeedup > 1);
});

test('GET /api/benchmark reports generated: false when benchmark file is absent', async () => {
  const missingBenchmarkApp = createApp({
    benchmarkPath: path.join(__dirname, 'does-not-exist-benchmark.json'),
  });

  let localServer;
  let localUrl;
  await new Promise((resolve) => {
    localServer = missingBenchmarkApp.listen(0, '127.0.0.1', () => {
      localUrl = `http://127.0.0.1:${localServer.address().port}`;
      resolve();
    });
  });

  try {
    const res = await fetch(`${localUrl}/api/benchmark`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.generated, false);
    assert.match(data.message, /Benchmarking has not been run yet/i);
  } finally {
    await new Promise((resolve) => localServer.close(resolve));
  }
});
