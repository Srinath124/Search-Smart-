/**
 * Modular priority- and frequency-based ranking utilities separated from Trie traversal logic.
 *
 * Priority order:
 * 1. Exact product-name match
 * 2. Product-name prefix match
 * 3. Token prefix match
 * 4. Category exact/prefix match
 * 5. Substring match
 * 6. Typo-tolerant match
 *
 * Within the same match priority, products are ranked by search selection frequency
 * in descending order, with case-insensitive alphabetical ordering for ties.
 */

const MATCH_PRIORITY = {
  exact: 1,
  prefix: 2,
  token: 3,
  category: 4,
  substring: 5,
  typo: 6,
};

/**
 * Sorts matching products by match priority (ascending), frequency (descending),
 * and alphabetically by name. Does not mutate the input array or product objects.
 *
 * @param {Array<object>} products
 * @param {(id: string|number) => number} getFrequency
 * @param {(id: string|number) => number} [getPriority]
 * @returns {Array<object>}
 */
function rankProducts(products, getFrequency, getPriority) {
  if (!Array.isArray(products) || products.length <= 1) {
    return Array.isArray(products) ? [...products] : [];
  }

  const readFrequency = typeof getFrequency === 'function' ? getFrequency : () => 0;
  const readPriority = typeof getPriority === 'function' ? getPriority : () => 0;

  // Pre-extract priority, frequency, and lowercase name once per item to avoid
  // repeated allocations inside O(K log K) sort comparisons.
  const decorated = new Array(products.length);
  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    decorated[i] = {
      product,
      priority: readPriority(product.id),
      freq: readFrequency(product.id),
      sortName: typeof product.name === 'string' ? product.name.trim().toLowerCase() : '',
    };
  }

  decorated.sort((a, b) => {
    const priorityDiff = a.priority - b.priority;
    if (priorityDiff !== 0) {
      return priorityDiff;
    }

    const freqDiff = b.freq - a.freq;
    if (freqDiff !== 0) {
      return freqDiff;
    }

    if (a.sortName < b.sortName) return -1;
    if (a.sortName > b.sortName) return 1;
    return Number(a.product.id) - Number(b.product.id);
  });

  const sorted = new Array(decorated.length);
  for (let i = 0; i < decorated.length; i += 1) {
    sorted[i] = decorated[i].product;
  }
  return sorted;
}

/**
 * Returns shallow copies of products enriched with their current in-memory frequency
 * and optional match source label (e.g., 'category', 'prefix', 'token', etc.).
 *
 * @param {Array<object>} products
 * @param {(id: string|number) => number} getFrequency
 * @param {(id: string|number) => string|null} [getMatchSource]
 * @returns {Array<object>}
 */
function attachFrequency(products, getFrequency, getMatchSource) {
  if (!Array.isArray(products)) {
    return [];
  }
  const readFrequency = typeof getFrequency === 'function' ? getFrequency : () => 0;
  const readMatchSource =
    typeof getMatchSource === 'function' ? getMatchSource : null;

  return products.map((product) => {
    const enriched = {
      ...product,
      frequency: readFrequency(product.id),
    };
    if (readMatchSource) {
      enriched.matchSource = readMatchSource(product.id);
    }
    return enriched;
  });
}

module.exports = {
  MATCH_PRIORITY,
  rankProducts,
  attachFrequency,
};
