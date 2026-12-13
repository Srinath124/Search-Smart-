const test = require('node:test');
const assert = require('node:assert/strict');
const { Trie } = require('../algorithms/Trie');
const {
  linearPrefixSearch,
  linearTypoSearch,
  linearSearchWithMeta,
} = require('../algorithms/linearSearch');
const { normalizeCompact } = require('../algorithms/normalize');

const sampleProducts = [
  { id: 1, name: 'Apple iPhone 15', category: 'Smartphones', price: 799 },
  { id: 2, name: 'Apple iPhone 16', category: 'Smartphones', price: 899 },
  { id: 3, name: 'Apple MacBook Air', category: 'Laptops', price: 1099 },
  { id: 4, name: 'Apple MacBook Pro', category: 'Laptops', price: 1999 },
  { id: 5, name: 'Acer Aspire 5', category: 'Laptops', price: 549 },
  { id: 6, name: 'Samsung Galaxy S24', category: 'Smartphones', price: 799 },
  { id: 7, name: 'Samsung Galaxy S25', category: 'Smartphones', price: 899 },
  { id: 8, name: 'Sony WH-1000XM5 Headphones', category: 'Accessories', price: 349 },
  { id: 9, name: 'LG 4K OLED TV - 55"', category: 'Electronics', price: 1299 },
  { id: 10, name: '  OnePlus 13 Pro  ', category: 'Smartphones', price: 749 },
  { id: 11, name: 'Samsung TV', category: 'Electronics', price: 999 },
  { id: 12, name: 'Samsung Watch', category: 'Accessories', price: 299 },
  { id: 13, name: 'Samsung Charger', category: 'Accessories', price: 39 },
  { id: 14, name: 'Dell Inspiron Laptop', category: 'Laptops', price: 699 },
  { id: 15, name: 'Sony Headphones', category: 'Accessories', price: 199 },
];

test('Trie insertion: insert one product and retrieve it', () => {
  const trie = new Trie();
  const inserted = trie.insert(sampleProducts[0]);

  assert.equal(inserted, true);
  assert.equal(trie.getStats().indexedProducts, 1);
  assert.deepEqual(
    trie.searchPrefix('app').map((p) => p.id),
    [1]
  );
});

test('Trie insertion: insert multiple products and products sharing prefixes', () => {
  const trie = new Trie();
  for (const product of sampleProducts) {
    trie.insert(product);
  }

  assert.equal(trie.getStats().indexedProducts, sampleProducts.length);

  const aIds = trie.searchPrefix('a').map((p) => p.id).sort((a, b) => a - b);
  assert.deepEqual(aIds, [1, 2, 3, 4, 5]);

  const apIds = trie.searchPrefix('ap').map((p) => p.id).sort((a, b) => a - b);
  assert.deepEqual(apIds, [1, 2, 3, 4]);

  const appIds = trie.searchPrefix('app').map((p) => p.id).sort((a, b) => a - b);
  assert.deepEqual(appIds, [1, 2, 3, 4]);
});

test('Trie insertion: handles products with numbers, spaces, punctuation, and avoids duplicate IDs', () => {
  const trie = new Trie();
  trie.insert(sampleProducts[0]); // Apple iPhone 15
  trie.insert(sampleProducts[0]); // Duplicate insert of same ID
  trie.insert(sampleProducts[7]); // Sony WH-1000XM5 Headphones
  trie.insert(sampleProducts[8]); // LG 4K OLED TV - 55"

  assert.deepEqual(
    trie.searchPrefix('apple iphone 15').map((p) => p.id),
    [1]
  );
  assert.deepEqual(
    trie.searchPrefix('sony wh-1000').map((p) => p.id),
    [8]
  );
  assert.deepEqual(
    trie.searchPrefix('lg 4k oled tv - 55"').map((p) => p.id),
    [9]
  );
});

test('Trie insertion: ignores invalid products safely', () => {
  const trie = new Trie();
  assert.equal(trie.insert(null), false);
  assert.equal(trie.insert({ name: 'No ID' }), false);
  assert.equal(trie.insert({ id: 99, name: '   ' }), false);
  assert.equal(trie.getStats().indexedProducts, 0);
});

test('Compact normalization: space-omitted and spaced queries match identically while preserving original names', () => {
  assert.equal(normalizeCompact('  Apple iPhone 15  '), 'appleiphone15');
  assert.equal(normalizeCompact('appleiphone'), 'appleiphone');

  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  const cases = [
    { query: 'appleiphone', expectedIds: [1, 2] },
    { query: 'apple iphone', expectedIds: [1, 2] },
    { query: '  APPLE IPHONE  ', expectedIds: [1, 2] },
    { query: 'samsunggalaxy', expectedIds: [6, 7] },
    { query: 'applemacbook', expectedIds: [3, 4] },
    { query: 'sonyheadphones', expectedIds: [15] },
    { query: 'oneplus13', expectedIds: [10] },
  ];

  for (const { query, expectedIds } of cases) {
    const trieResults = trie.searchPrefix(query);
    const linearResults = linearPrefixSearch(sampleProducts, query);

    assert.deepEqual(
      trieResults.map((p) => p.id).sort((a, b) => a - b),
      expectedIds,
      `Trie compact search failed for "${query}"`
    );
    assert.deepEqual(
      linearResults.map((p) => p.id).sort((a, b) => a - b),
      expectedIds,
      `Linear compact search failed for "${query}"`
    );
  }

  // Original product names are untouched
  assert.equal(sampleProducts[0].name, 'Apple iPhone 15');
  assert.equal(sampleProducts[6].name, 'Samsung Galaxy S25');
});

test('Trie search: handles non-existing, short, and empty prefixes cleanly', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  assert.deepEqual(trie.searchPrefix('xyz-nonexistent'), []);
  assert.deepEqual(trie.searchPrefix(''), []);
  assert.deepEqual(trie.searchPrefix('    '), []);
  assert.deepEqual(trie.searchPrefix(null), []);
});

test('Frequency ranking: orders by descending frequency and alphabetical tie-breaker', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  // Set distinct frequencies matching Task 4 example:
  // Samsung Galaxy S25 (950), Samsung TV (600), Samsung Watch (300), Samsung Charger (50)
  trie.updateFrequency(7, 950);
  trie.updateFrequency(11, 600);
  trie.updateFrequency(12, 300);
  trie.updateFrequency(13, 50);

  const meta = trie.searchPrefixWithMeta('sam', 4);
  assert.equal(meta.matchType, 'exact');
  assert.deepEqual(
    meta.results.map((p) => p.name),
    ['Samsung Galaxy S25', 'Samsung TV', 'Samsung Watch', 'Samsung Charger']
  );

  // Equal frequencies fall back to alphabetical order
  const freshTrie = new Trie();
  freshTrie.insert({ id: 101, name: 'Samsung Watch' });
  freshTrie.insert({ id: 102, name: 'Samsung Charger' });
  freshTrie.updateFrequency(101, 10);
  freshTrie.updateFrequency(102, 10);

  const tieRes = freshTrie.searchPrefixWithMeta('sam', 5);
  assert.deepEqual(
    tieRes.results.map((p) => p.name),
    ['Samsung Charger', 'Samsung Watch']
  );

  // Frequency updates do not duplicate products or alter node count
  const nodesBefore = freshTrie.getStats().totalNodes;
  freshTrie.updateFrequency(101, 1);
  assert.equal(freshTrie.getStats().indexedProducts, 2);
  assert.equal(freshTrie.getStats().totalNodes, nodesBefore);
  assert.equal(freshTrie.updateFrequency(999999), null);
});

test('Typo tolerance: max edit distance 1 (substitution, insertion, deletion) with min length 4', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  // Exact prefixes still work without invoking typo tolerance
  const exactAppl = trie.searchPrefixWithMeta('appl', 10);
  assert.equal(exactAppl.matchType, 'exact');
  assert.equal(exactAppl.typoCorrected, false);
  assert.equal(exactAppl.didYouMean, null);
  assert.ok(exactAppl.results.length > 0);

  const exactSamsu = trie.searchPrefixWithMeta('samsu', 10);
  assert.equal(exactSamsu.matchType, 'exact');
  assert.equal(exactSamsu.typoCorrected, false);

  // Substitution: sumsung -> Samsung
  const sumsung = trie.searchPrefixWithMeta('sumsung', 10);
  assert.equal(sumsung.matchType, 'typo');
  assert.equal(sumsung.typoCorrected, true);
  assert.equal(sumsung.didYouMean, 'Samsung');
  assert.ok(sumsung.results.some((p) => p.name === 'Samsung Galaxy S25'));

  // Substitution: applr -> Apple
  const applr = trie.searchPrefixWithMeta('applr', 10);
  assert.equal(applr.matchType, 'typo');
  assert.equal(applr.typoCorrected, true);
  assert.equal(applr.didYouMean, 'Apple');
  assert.ok(applr.results.some((p) => p.name === 'Apple iPhone 15'));

  // Deletion in query (insertion needed): samsng -> Samsung
  const samsng = trie.searchPrefixWithMeta('samsng', 10);
  assert.equal(samsng.matchType, 'typo');
  assert.equal(samsng.typoCorrected, true);
  assert.ok(samsng.results.some((p) => p.name === 'Samsung Galaxy S25'));

  // Extra char in query (deletion needed): appple -> Apple
  const appple = trie.searchPrefixWithMeta('appple', 10);
  assert.equal(appple.matchType, 'typo');
  assert.equal(appple.typoCorrected, true);
  assert.ok(appple.results.some((p) => p.name === 'Apple iPhone 15'));

  // Short queries (< 4 chars) and 1-char incorrect queries must NOT trigger fuzzy matching
  const oneChar = trie.searchPrefixWithMeta('z', 10);
  assert.equal(oneChar.totalMatches, 0);
  assert.equal(oneChar.typoCorrected, false);

  const threeCharTypo = trie.searchPrefixWithMeta('apx', 10);
  assert.equal(threeCharTypo.totalMatches, 0);
  assert.equal(threeCharTypo.typoCorrected, false);

  // More than 1 edit distance must NOT match
  const twoEdits = trie.searchPrefixWithMeta('sunsng', 10);
  assert.equal(twoEdits.totalMatches, 0);
});

test('Equivalence: Trie search and Linear search return identical results for exact, compact, and typo queries', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));
  trie.updateFrequency(7, 25);
  trie.updateFrequency(2, 10);

  const testPrefixes = [
    'a',
    'ap',
    'app',
    'apple',
    'apple mac',
    'appleiphone',
    'samsunggalaxy',
    'applemacbook',
    'sam',
    'SAMSUNG',
    '  oneplus ',
    'sony wh-',
    'lg 4k',
    'sumsung',
    'applr',
    'samsng',
    'appple',
    'apx',
    'z',
    'nonexistent',
    '',
    '   ',
  ];

  for (const prefix of testPrefixes) {
    const trieMeta = trie.searchPrefixWithMeta(prefix, 20);
    const linearMeta = linearSearchWithMeta(sampleProducts, prefix, 20, {
      getFrequency: (id) => trie.getFrequency(id),
    });

    assert.equal(trieMeta.matchType, linearMeta.matchType, `matchType mismatch for "${prefix}"`);
    assert.equal(trieMeta.typoCorrected, linearMeta.typoCorrected);
    assert.equal(trieMeta.totalMatches, linearMeta.totalMatches);
    assert.deepEqual(
      trieMeta.results.map((p) => p.id),
      linearMeta.results.map((p) => p.id),
      `Ordered result IDs mismatch for "${prefix}"`
    );
  }
});

test('searchPrefixWithMeta and linearSearchWithMeta preserve totalMatches when limited', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  const trieMeta = trie.searchPrefixWithMeta('app', 2);
  const linearMeta = linearSearchWithMeta(sampleProducts, 'app', 2);

  assert.equal(trieMeta.totalMatches, 4);
  assert.equal(linearMeta.totalMatches, 4);
  assert.equal(trieMeta.results.length, 2);
  assert.equal(linearMeta.results.length, 2);
  assert.equal(trieMeta.normalizedPrefix, 'app');
  assert.equal(linearMeta.normalizedPrefix, 'app');
});
