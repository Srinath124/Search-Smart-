const test = require('node:test');
const assert = require('node:assert/strict');
const { Trie } = require('../algorithms/Trie');
const { linearPrefixSearch, linearSearch, linearSearchWithMeta } = require('../algorithms/linearSearch');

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

test('Trie search: case-insensitive, whitespace-trimmed, and handles non-existing or empty prefixes', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  assert.deepEqual(
    trie.searchPrefix('  APPLE IPHONE  ').map((p) => p.id).sort((a, b) => a - b),
    [1, 2]
  );
  assert.deepEqual(
    trie.searchPrefix('ONEPLUS 13').map((p) => p.id),
    [10]
  );
  assert.deepEqual(trie.searchPrefix('xyz-nonexistent'), []);
  assert.deepEqual(trie.searchPrefix(''), []);
  assert.deepEqual(trie.searchPrefix('    '), []);
  assert.deepEqual(trie.searchPrefix(null), []);
});

test('Equivalence: Trie search and Linear search return identical product sets', () => {
  const trie = new Trie();
  sampleProducts.forEach((p) => trie.insert(p));

  const testPrefixes = [
    'a',
    'ap',
    'app',
    'apple',
    'apple mac',
    'sam',
    'SAMSUNG',
    '  oneplus ',
    'sony wh-',
    'lg 4k',
    'nonexistent',
    '',
    '   ',
  ];

  for (const prefix of testPrefixes) {
    const trieIds = trie.searchPrefix(prefix).map((p) => p.id).sort((a, b) => a - b);
    const linearIds = linearPrefixSearch(sampleProducts, prefix)
      .map((p) => p.id)
      .sort((a, b) => a - b);

    assert.deepEqual(
      trieIds,
      linearIds,
      `Mismatch for prefix "${prefix}": trie=${JSON.stringify(trieIds)} linear=${JSON.stringify(linearIds)}`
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
