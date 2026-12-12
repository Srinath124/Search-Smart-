const { normalizeText, extractTokens } = require('./normalize');
const { MATCH_PRIORITY, rankProducts, attachFrequency } = require('./ranking');
const {
  MIN_TYPO_QUERY_LENGTH,
  MAX_EDIT_DISTANCE,
  matchesPrefixWithOneEdit,
  extractDidYouMeanForProduct,
} = require('./typoTolerance');

const MIN_SUBSTRING_LENGTH = 3;

/**
 * Naive baseline linear prefix search over product names.
 * Iterates through the entire product array on every query, normalizes each product name,
 * and checks whether it starts with the compact normalized prefix.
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
    if (normalizedName && normalizedName.startsWith(normalizedPrefix)) {
      matches.push(product);
    }
  }

  return matches;
}

/**
 * Linear scan category prefix search checking every product's normalized category.
 *
 * @param {object[]} products
 * @param {string} categoryPrefix
 * @returns {object[]}
 */
function linearCategorySearch(products, categoryPrefix) {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const normalizedPrefix = normalizeText(categoryPrefix);
  if (!normalizedPrefix) {
    return [];
  }

  const matches = [];
  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    if (!product) {
      continue;
    }

    const normalizedCategory = normalizeText(product.category || '');
    if (normalizedCategory && normalizedCategory.startsWith(normalizedPrefix)) {
      matches.push(product);
    }
  }

  return matches;
}

/**
 * Linear scan typo-tolerant search (max edit distance = 1, min length = 4).
 * Checks both compact normalized product names and categories using the exact
 * same bounded DP check as the Trie's typo traversal.
 *
 * @param {object[]} products
 * @param {string} prefix
 * @param {number} [maxDistance=1]
 * @returns {object[]}
 */
function linearTypoSearch(products, prefix, maxDistance = MAX_EDIT_DISTANCE) {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const normalizedPrefix = normalizeText(prefix);
  if (!normalizedPrefix || normalizedPrefix.length < MIN_TYPO_QUERY_LENGTH) {
    return [];
  }

  const matches = [];
  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    if (!product) {
      continue;
    }

    const normalizedName = normalizeText(product.name);
    if (!normalizedName) {
      continue;
    }

    const normalizedCategory = normalizeText(product.category || '');
    if (
      matchesPrefixWithOneEdit(normalizedName, normalizedPrefix, maxDistance) ||
      (normalizedCategory &&
        matchesPrefixWithOneEdit(normalizedCategory, normalizedPrefix, maxDistance))
    ) {
      matches.push(product);
    }
  }

  return matches;
}

/**
 * Full-featured Linear Search baseline matching the Trie's exact priority rules:
 * 1. Exact product-name match
 * 2. Product-name prefix match
 * 3. Token prefix match
 * 4. Category exact/prefix match
 * 5. Substring match (length >= 3)
 * 6. Typo-tolerant match (edit distance <= 1, length >= 4, only if 1–5 return 0)
 *
 * @param {object[]} products
 * @param {string} prefix
 * @param {number} [limit]
 * @param {{
 *   rank?: boolean,
 *   allowTypoTolerance?: boolean,
 *   getFrequency?: (id: string|number) => number
 * }} [options]
 */
function linearSearchWithMeta(products, prefix, limit, options = {}) {
  const shouldRank = options.rank !== false;
  const allowTypoTolerance = options.allowTypoTolerance !== false;
  const getFrequency =
    typeof options.getFrequency === 'function' ? options.getFrequency : () => 0;

  const normalizedPrefix = normalizeText(prefix);
  if (!normalizedPrefix || !Array.isArray(products) || products.length === 0) {
    return {
      results: [],
      totalMatches: 0,
      normalizedPrefix,
      matchType: 'none',
      primaryMatchSource: 'none',
      typoCorrected: false,
      didYouMean: null,
    };
  }

  const matchSourceById = new Map();
  const matchedProducts = [];
  const seenIds = new Set();

  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    if (!product || product.id === undefined || product.id === null) {
      continue;
    }

    const normalizedName = normalizeText(product.name);
    if (!normalizedName) {
      continue;
    }

    let source = null;

    if (normalizedName === normalizedPrefix) {
      source = 'exact';
    } else if (normalizedName.startsWith(normalizedPrefix)) {
      source = 'prefix';
    } else {
      const tokens = extractTokens(product.name);
      for (let t = 0; t < tokens.length; t += 1) {
        if (tokens[t].startsWith(normalizedPrefix)) {
          source = 'token';
          break;
        }
      }

      if (!source) {
        const normalizedCategory = normalizeText(product.category || '');
        if (normalizedCategory && normalizedCategory.startsWith(normalizedPrefix)) {
          source = 'category';
        }
      }

      if (
        !source &&
        normalizedPrefix.length >= MIN_SUBSTRING_LENGTH &&
        normalizedName.includes(normalizedPrefix)
      ) {
        source = 'substring';
      }
    }

    if (source && !seenIds.has(product.id)) {
      seenIds.add(product.id);
      matchSourceById.set(product.id, source);
      matchedProducts.push(product);
    }
  }

  let typoCorrected = false;

  if (
    matchedProducts.length === 0 &&
    allowTypoTolerance &&
    normalizedPrefix.length >= MIN_TYPO_QUERY_LENGTH
  ) {
    const typoMatches = linearTypoSearch(
      products,
      normalizedPrefix,
      MAX_EDIT_DISTANCE
    );
    for (let i = 0; i < typoMatches.length; i += 1) {
      const product = typoMatches[i];
      if (!seenIds.has(product.id)) {
        seenIds.add(product.id);
        matchSourceById.set(product.id, 'typo');
        matchedProducts.push(product);
      }
    }
    if (matchedProducts.length > 0) {
      typoCorrected = true;
    }
  }

  const totalMatches = matchedProducts.length;
  if (totalMatches === 0) {
    return {
      results: [],
      totalMatches: 0,
      normalizedPrefix,
      matchType: 'none',
      primaryMatchSource: 'none',
      typoCorrected: false,
      didYouMean: null,
    };
  }

  const ordered = shouldRank
    ? rankProducts(
        matchedProducts,
        getFrequency,
        (id) => MATCH_PRIORITY[matchSourceById.get(id)] || 99
      )
    : matchedProducts;

  const primaryMatchSource = matchSourceById.get(ordered[0].id) || 'exact';
  const matchType = typoCorrected ? 'typo' : 'exact';
  const didYouMean = typoCorrected
    ? extractDidYouMeanForProduct(
        ordered[0],
        normalizedPrefix,
        MAX_EDIT_DISTANCE
      )
    : null;

  const maxItems = typeof limit === 'number' && limit > 0 ? limit : totalMatches;
  const sliced = ordered.slice(0, maxItems);
  const results = attachFrequency(
    sliced,
    getFrequency,
    (id) => matchSourceById.get(id) || 'exact'
  );

  return {
    results,
    totalMatches,
    normalizedPrefix,
    matchType,
    primaryMatchSource,
    typoCorrected,
    didYouMean,
  };
}

module.exports = {
  linearPrefixSearch,
  linearCategorySearch,
  linearTypoSearch,
  linearSearch: linearPrefixSearch,
  linearSearchWithMeta,
};
