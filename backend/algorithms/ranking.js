/**
 * Modular frequency-based ranking utilities separated from Trie traversal logic.
 *
 * Products are ranked by search selection frequency in descending order,
 * with case-insensitive alphabetical ordering as the deterministic tie-breaker.
 */

/**
 * Sorts matching products by frequency (descending) and then alphabetically by name.
 * Does not mutate the input array or original product objects.
 *
 * @param {Array<object>} products
 * @param {(id: string|number) => number} getFrequency
 * @returns {Array<object>}
 */
function rankProducts(products, getFrequency) {
  if (!Array.isArray(products) || products.length <= 1) {
    return Array.isArray(products) ? [...products] : [];
  }

  const readFrequency = typeof getFrequency === 'function' ? getFrequency : () => 0;

  // Pre-extract frequency and lowercase name once per item to avoid repeated
  // string allocations inside O(K log K) sort comparisons.
  const decorated = new Array(products.length);
  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    decorated[i] = {
      product,
      freq: readFrequency(product.id),
      sortName: typeof product.name === 'string' ? product.name.trim().toLowerCase() : '',
    };
  }

  decorated.sort((a, b) => {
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
 * Returns shallow copies of products enriched with their current in-memory frequency.
 *
 * @param {Array<object>} products
 * @param {(id: string|number) => number} getFrequency
 * @returns {Array<object>}
 */
function attachFrequency(products, getFrequency) {
  if (!Array.isArray(products)) {
    return [];
  }
  const readFrequency = typeof getFrequency === 'function' ? getFrequency : () => 0;
  return products.map((product) => ({
    ...product,
    frequency: readFrequency(product.id),
  }));
}

module.exports = {
  rankProducts,
  attachFrequency,
};
