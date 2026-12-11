const { normalizeText } = require('./normalize');

/**
 * Naive baseline linear prefix search.
 * Iterates through the entire product array on every query, normalizes each product name,
 * and checks whether it starts with the normalized prefix.
 *
 * Time Complexity:
 * - O(N * L) worst-case per query, where N is the number of products and L is average name length.
 *
 * @param {object[]} products - Array of product objects.
 * @param {string} prefix - Search query prefix.
 * @returns {object[]} All matching products.
 */
function linearPrefixSearch(products, prefix) {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const normalizedPrefix = normalizeText(prefix);
  if (!normalizedPrefix) {
    return [];
  }

  const matches = [];
  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    if (!product) {
      continue;
    }

    const normalizedName = normalizeText(product.name);
    if (normalizedName.startsWith(normalizedPrefix)) {
      matches.push(product);
    }
  }

  return matches;
}

/**
 * Linear prefix search returning a limited slice alongside total match metadata.
 * Still scans the full array (O(N * L)) to identify all matching products.
 *
 * @param {object[]} products
 * @param {string} prefix
 * @param {number} [limit]
 * @returns {{ results: object[], totalMatches: number, normalizedPrefix: string }}
 */
function linearSearchWithMeta(products, prefix, limit) {
  const normalizedPrefix = normalizeText(prefix);
  if (!normalizedPrefix || !Array.isArray(products) || products.length === 0) {
    return { results: [], totalMatches: 0, normalizedPrefix };
  }

  const allMatches = linearPrefixSearch(products, normalizedPrefix);
  const totalMatches = allMatches.length;
  const maxItems = typeof limit === 'number' && limit > 0 ? limit : totalMatches;

  return {
    results: allMatches.slice(0, maxItems),
    totalMatches,
    normalizedPrefix,
  };
}

module.exports = {
  linearPrefixSearch,
  linearSearch: linearPrefixSearch,
  linearSearchWithMeta,
};
