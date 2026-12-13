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
  assert.ok(data.pagination.totalItems >= 50);
  assert.ok(data.products.every((p) => p.category === 'Smartphones'));
});

test('GET /api/products filters by simple aisle and department', async () => {
  const aisleName = 'Food & Grocery';
  const aisleRes = await fetch(
    `${baseUrl}/api/products?page=1&limit=10&aisle=${encodeURIComponent(aisleName)}`
  );
  const aisleData = await aisleRes.json();
  assert.equal(aisleRes.status, 200);
  assert.ok(aisleData.pagination.totalItems > 30000);
  assert.equal(aisleData.filters.aisle, aisleName);

  const categoryRes = await fetch(`${baseUrl}/api/categories`);
  const categoryData = await categoryRes.json();
  const foodCategories = new Set(
    categoryData.categories.filter((entry) => entry.aisle === aisleName).map((entry) => entry.name)
  );
  assert.ok(
    aisleData.products.every((product) => foodCategories.has(product.category)),
    'Aisle filter returned a product outside the aisle'
  );

  const departmentName = 'Personal Care & Bath';
  const departmentRes = await fetch(
    `${baseUrl}/api/products?page=1&limit=10&department=${encodeURIComponent(departmentName)}`
  );
  const departmentData = await departmentRes.json();
  assert.equal(departmentRes.status, 200);
  assert.ok(departmentData.pagination.totalItems > 1000);
  assert.equal(departmentData.filters.department, departmentName);
  const departmentCategories = new Set(
    categoryData.categories
      .filter((entry) => entry.department === departmentName)
      .map((entry) => entry.name)
  );
  assert.ok(
    departmentData.products.every((product) => departmentCategories.has(product.category)),
    'Department filter returned a product outside the department'
  );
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

test('GET /api/categories returns grouped aisles, departments, and 1,000+ categories', async () => {
  const res = await fetch(`${baseUrl}/api/categories`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.aisles.length, 8);
  assert.ok(data.departments.length >= 30);
  assert.ok(data.categories.length >= 1000, `Expected 1,000+ categories, got ${data.categories.length}`);
  assert.ok(data.categories.every((cat) => cat.count > 0));
  assert.ok(data.categories.every((cat) => cat.department && cat.aisle));
  assert.ok(data.categories.some((cat) => cat.name === 'Smartphones'));
  assert.ok(data.categories.some((cat) => cat.name === 'Basmati Rice'));
  assert.ok(data.categories.some((cat) => cat.name === 'Baby Diapers'));
  assert.ok(data.aisles.some((aisle) => aisle.name === 'Food & Grocery'));
  assert.equal(
    data.aisles.reduce((sum, aisle) => sum + aisle.count, 0),
    data.totalProducts,
    'Aisle product counts should add up to the full catalog'
  );
  assert.equal(
    data.departments.reduce((sum, dept) => sum + dept.count, 0),
    data.totalProducts,
    'Department product counts should add up to the full catalog'
  );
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

test('GET /api/search finds necessity products by words inside brand-first names', async () => {
  const queries = ['rice', 'basmati', 'basmati rice', 'diapers', 'running shoes', 'pressure cooker'];

  for (const query of queries) {
    const encoded = encodeURIComponent(query);
    const trieData = await (await fetch(`${baseUrl}/api/search/trie?prefix=${encoded}&limit=10`)).json();
    const linearData = await (await fetch(`${baseUrl}/api/search/linear?prefix=${encoded}&limit=10`)).json();
    const productData = await (await fetch(`${baseUrl}/api/products?prefix=${encoded}&limit=10`)).json();

    assert.ok(trieData.totalMatches > 0, `Expected trie matches for "${query}"`);
    assert.equal(trieData.totalMatches, linearData.totalMatches, `Match count mismatch for "${query}"`);
    assert.equal(productData.pagination.totalItems, trieData.totalMatches, `Catalog filter mismatch for "${query}"`);
    assert.deepEqual(
      trieData.results.map((p) => p.id),
      linearData.results.map((p) => p.id),
      `Ranked order mismatch for "${query}"`
    );

    const tokens = query.toLowerCase().split(/\s+/);
    const everyResultMatchesWords = trieData.results.every((product) => {
      const words = product.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return tokens.every((token) => words.some((word) => word.startsWith(token)));
    });
    assert.ok(everyResultMatchesWords, `Result names do not contain "${query}" as word prefixes`);
  }

  const basmati = await (await fetch(`${baseUrl}/api/search/trie?prefix=basmati&limit=10`)).json();
  assert.ok(
    basmati.results.some((product) => product.name.includes('Basmati Rice')),
    'Expected basmati to return basmati rice products'
  );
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
