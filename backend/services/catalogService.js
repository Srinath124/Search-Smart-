const fs = require('node:fs');
const path = require('node:path');
const { Trie } = require('../algorithms/Trie');
const { CATEGORIES, CATEGORY_IMAGES } = require('../scripts/generateDataset');

const DEFAULT_DATA_PATH = path.join(__dirname, '..', 'data', 'products.json');

/**
 * Loads the product catalog, indexes it into a manual Trie once at initialization,
 * and prepares O(1) ID, category, and in-memory frequency lookups.
 */
function createCatalogService(initialProducts) {
  let products = initialProducts;

  if (!Array.isArray(products)) {
    const raw = fs.readFileSync(DEFAULT_DATA_PATH, 'utf8');
    products = JSON.parse(raw);
  }

  const productsById = new Map();
  const categoryCounts = new Map();

  for (const cat of CATEGORIES) {
    categoryCounts.set(cat, 0);
  }

  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    productsById.set(Number(product.id), product);
    categoryCounts.set(product.category, (categoryCounts.get(product.category) || 0) + 1);
  }

  const trieBuildStartNs = process.hrtime.bigint();
  const trie = new Trie();
  trie.buildFromProducts(products);
  const trieBuildTimeMs = Number(
    (Number(process.hrtime.bigint() - trieBuildStartNs) / 1e6).toFixed(3)
  );

  const categories = Array.from(categoryCounts.entries()).map(([name, count]) => ({
    name,
    count,
    image: CATEGORY_IMAGES[name] || '/images/categories/electronics.svg',
  }));

  function updateFrequency(productId, delta = 1) {
    return trie.updateFrequency(productId, delta);
  }

  function getFrequency(productId) {
    return trie.getFrequency(productId);
  }

  return {
    products,
    productsById,
    trie,
    categories,
    updateFrequency,
    getFrequency,
    frequencyPersistence: 'in-memory',
    indexStats: {
      ...trie.getStats(),
      trieBuildTimeMs,
    },
  };
}

let sharedCatalog = null;

function getCatalogService() {
  if (!sharedCatalog) {
    sharedCatalog = createCatalogService();
  }
  return sharedCatalog;
}

module.exports = {
  createCatalogService,
  getCatalogService,
};
