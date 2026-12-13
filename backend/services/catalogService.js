const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { Trie } = require('../algorithms/Trie');
const {
  CATEGORIES,
  CATEGORY_IMAGES,
  CATALOG_AISLES,
  CATALOG_DEPARTMENTS,
  CATEGORY_DEPARTMENTS,
  CATEGORY_AISLES,
} = require('../scripts/generateDataset');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DEFAULT_DATA_PATH = path.join(DATA_DIR, 'products.json.gz');
const LEGACY_DATA_PATH = path.join(DATA_DIR, 'products.json');

/**
 * Reads the bundled catalog. The gzip file keeps the repository small while
 * producing exactly the same product array in memory as the plain JSON file.
 */
function readCatalogFile() {
  if (fs.existsSync(DEFAULT_DATA_PATH)) {
    return zlib.gunzipSync(fs.readFileSync(DEFAULT_DATA_PATH)).toString('utf8');
  }
  if (fs.existsSync(LEGACY_DATA_PATH)) {
    return fs.readFileSync(LEGACY_DATA_PATH, 'utf8');
  }
  throw new Error(
    `Product dataset not found in ${DATA_DIR}. Run "npm run generate-data" first.`
  );
}

/**
 * Loads the product catalog, indexes it into a manual Trie once at initialization,
 * and prepares O(1) ID, category, and in-memory frequency lookups.
 */
function createCatalogService(initialProducts) {
  let products = initialProducts;

  if (!Array.isArray(products)) {
    products = JSON.parse(readCatalogFile());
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
    department: CATEGORY_DEPARTMENTS[name] || 'Other',
    aisle: CATEGORY_AISLES[name] || 'Other',
  }));

  const departments = CATALOG_DEPARTMENTS.map((dept) => {
    const categoryItems = dept.categories
      .map((name) => ({
        name,
        count: categoryCounts.get(name) || 0,
        image: CATEGORY_IMAGES[name] || dept.image,
      }))
      .filter((category) => category.count > 0);

    return {
      name: dept.department,
      image: dept.image,
      aisle: dept.aisle,
      count: categoryItems.reduce((sum, category) => sum + category.count, 0),
      categoryCount: categoryItems.length,
      categories: categoryItems,
    };
  }).filter((dept) => dept.count > 0);

  const aisles = CATALOG_AISLES.map((aisle) => {
    const aisleDepartments = departments.filter((dept) => dept.aisle === aisle.name);
    return {
      name: aisle.name,
      image: aisle.image,
      count: aisleDepartments.reduce((sum, dept) => sum + dept.count, 0),
      departmentCount: aisleDepartments.length,
      categoryCount: aisleDepartments.reduce((sum, dept) => sum + dept.categoryCount, 0),
      departments: aisleDepartments.map((dept) => dept.name),
    };
  }).filter((aisle) => aisle.count > 0);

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
    departments,
    aisles,
    categoryDepartments: CATEGORY_DEPARTMENTS,
    categoryAisles: CATEGORY_AISLES,
    updateFrequency,
    getFrequency,
    frequencyPersistence: 'in-memory',
    indexStats: {
      ...trie.getStats(),
      trieBuildTimeMs,
      trieIndexBytes: trie.getMemoryUsage().bytes,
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
