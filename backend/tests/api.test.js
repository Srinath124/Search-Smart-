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

test('GET /api/search/trie and /api/search/linear return equivalent ranked matches and timing', async () => {
  for (const prefix of ['app', 'sam', 'dell', 'sony', 'appleiphone', 'samsunggalaxy', 'applemacbook']) {
    const trieRes = await fetch(`${baseUrl}/api/search/trie?prefix=${encodeURIComponent(prefix)}&limit=10`);
    const linearRes = await fetch(`${baseUrl}/api/search/linear?prefix=${encodeURIComponent(prefix)}&limit=10`);
    assert.equal(trieRes.status, 200);
    assert.equal(linearRes.status, 200);

    const trieData = await trieRes.json();
    const linearData = await linearRes.json();

    assert.equal(trieData.algorithm, 'trie');
    assert.equal(linearData.algorithm, 'linear');
    assert.equal(trieData.totalMatches, linearData.totalMatches);
    assert.ok(trieData.totalMatches > 0, `Expected matches for "${prefix}"`);
    assert.equal(typeof trieData.executionTimeMs, 'number');
    assert.equal(typeof linearData.executionTimeMs, 'number');
    assert.ok(trieData.executionTimeMs >= 0);
    assert.ok(linearData.executionTimeMs >= 0);

    assert.deepEqual(
      trieData.results.map((p) => p.id),
      linearData.results.map((p) => p.id)
    );
  }
});

test('GET /api/search/trie and /api/search/linear support category and substring queries equivalently', async () => {
  const categoriesRes = await (await fetch(`${baseUrl}/api/categories`)).json();
  const electronicsCat = categoriesRes.categories.find((c) => c.name === 'Electronics');
  const fashionCat = categoriesRes.categories.find((c) => c.name === 'Fashion');

  for (const { query, expectedMinTotal, expectCategory } of [
    { query: 'electronics', expectedMinTotal: electronicsCat.count, expectCategory: 'Electronics' },
    { query: 'elect', expectedMinTotal: electronicsCat.count, expectCategory: 'Electronics' },
    { query: 'fashion', expectedMinTotal: fashionCat.count, expectCategory: 'Fashion' },
    { query: 'fash', expectedMinTotal: fashionCat.count, expectCategory: 'Fashion' },
    { query: 'phone', expectedMinTotal: 10 },
    { query: 'galaxy', expectedMinTotal: 10 },
  ]) {
    const trieData = await (
      await fetch(`${baseUrl}/api/search/trie?prefix=${encodeURIComponent(query)}&limit=10`)
    ).json();
    const linearData = await (
      await fetch(`${baseUrl}/api/search/linear?prefix=${encodeURIComponent(query)}&limit=10`)
    ).json();

    assert.equal(trieData.totalMatches, linearData.totalMatches);
    assert.ok(trieData.totalMatches >= expectedMinTotal, `Expected matches for "${query}"`);
    assert.deepEqual(
      trieData.results.map((p) => p.id),
      linearData.results.map((p) => p.id)
    );
    if (expectCategory) {
      assert.ok(trieData.results.some((p) => p.category === expectCategory));
    }
  }
});

test('GET /api/search/trie and /api/search/linear support typo tolerance (sumsung, applr, samsng)', async () => {
  for (const typo of ['sumsung', 'applr', 'samsng']) {
    const trieRes = await fetch(`${baseUrl}/api/search/trie?prefix=${typo}&limit=8`);
    const linearRes = await fetch(`${baseUrl}/api/search/linear?prefix=${typo}&limit=8`);
    const trieData = await trieRes.json();
    const linearData = await linearRes.json();

    assert.equal(trieData.matchType, 'typo');
    assert.equal(trieData.typoCorrected, true);
    assert.ok(trieData.totalMatches > 0, `Expected typo matches for "${typo}"`);
    assert.equal(linearData.matchType, 'typo');
    assert.equal(trieData.totalMatches, linearData.totalMatches);
    assert.deepEqual(
      trieData.results.map((p) => p.id),
      linearData.results.map((p) => p.id)
    );
  }
});

test('POST /api/products/:id/select increments frequency and updates ranking without keystroke inflation', async () => {
  const isolatedApp = createApp();
  let localServer;
  let localUrl;

  await new Promise((resolve) => {
    localServer = isolatedApp.listen(0, '127.0.0.1', () => {
      localUrl = `http://127.0.0.1:${localServer.address().port}`;
      resolve();
    });
  });

  try {
    // Searching does not increment frequency
    const initialSearch = await (await fetch(`${localUrl}/api/search/trie?prefix=sam&limit=5`)).json();
    const targetProduct = initialSearch.results[initialSearch.results.length - 1];
    assert.equal(targetProduct.frequency, 0);

    // Selecting product twice increments its frequency to 2 and promotes it to rank #1
    const sel1 = await (await fetch(`${localUrl}/api/products/${targetProduct.id}/select`, { method: 'POST' })).json();
    const sel2 = await (await fetch(`${localUrl}/api/products/${targetProduct.id}/select`, { method: 'POST' })).json();
    assert.equal(sel1.frequency, 1);
    assert.equal(sel2.frequency, 2);
    assert.equal(sel2.persisted, false);

    const rankedTrie = await (await fetch(`${localUrl}/api/search/trie?prefix=sam&limit=5`)).json();
    const rankedLinear = await (await fetch(`${localUrl}/api/search/linear?prefix=sam&limit=5`)).json();
    assert.equal(rankedTrie.results[0].id, targetProduct.id);
    assert.equal(rankedTrie.results[0].frequency, 2);
    assert.equal(rankedLinear.results[0].id, targetProduct.id);

    // Invalid selection IDs return 400 / 404
    const badRes = await fetch(`${localUrl}/api/products/abc/select`, { method: 'POST' });
    assert.equal(badRes.status, 400);
    const missingRes = await fetch(`${localUrl}/api/products/9999999/select`, { method: 'POST' });
    assert.equal(missingRes.status, 404);
  } finally {
    await new Promise((resolve) => localServer.close(resolve));
  }
});

test('GET /api/search/trie handles non-existent, whitespace, and empty prefixes cleanly', async () => {
  const emptyRes = await fetch(`${baseUrl}/api/search/trie?prefix=`);
  const emptyData = await emptyRes.json();
  assert.equal(emptyData.totalMatches, 0);
  assert.deepEqual(emptyData.results, []);

  const spaceRes = await fetch(`${baseUrl}/api/search/trie?prefix=${encodeURIComponent('   ')}`);
  const spaceData = await spaceRes.json();
  assert.equal(spaceData.totalMatches, 0);
  assert.deepEqual(spaceData.results, []);

  const missingRes = await fetch(`${baseUrl}/api/search/trie?prefix=zzznotfound`);
  const missingData = await missingRes.json();
  assert.equal(missingData.totalMatches, 0);
  assert.deepEqual(missingData.results, []);
});

test('GET /api/benchmark/compare returns real paired live comparison metrics', async () => {
  const res = await fetch(`${baseUrl}/api/benchmark/compare`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.datasetSize >= 10000);
  assert.ok(data.measuredIterationsPerQuery > 0);
  assert.equal(typeof data.avgTrieMs, 'number');
  assert.equal(typeof data.avgLinearMs, 'number');
  assert.equal(data.equivalenceVerified, true);
  assert.ok(typeof data.comparisonSummary === 'string' && data.comparisonSummary.length > 0);

  // Subsequent call uses cache unless refreshed
  const cachedRes = await fetch(`${baseUrl}/api/benchmark/compare`);
  const cachedData = await cachedRes.json();
  assert.equal(cachedData.cached, true);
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
