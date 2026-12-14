const { normalizeText, tokenize } = require('./normalize');
const { rankProducts, attachFrequency } = require('./ranking');
const {
  MIN_TYPO_QUERY_LENGTH,
  MAX_EDIT_DISTANCE,
  matchesPrefixWithOneEdit,
  extractDidYouMean,
} = require('./typoTolerance');

/**
 * Linear prefix search aligned with the Trie's index.
 * Iterates through the entire product array on every query and matches a
 * product when its compact name starts with the query, or when every query
 * word starts a word inside the name. The word check mirrors the Trie's
 * word-level index so brand-first names such as "India Gate Basmati Rice" are
 * findable by "basmati", "rice", or "basmati rice".
 *
 * Time Complexity:
 * - O(N * L) worst-case per query, where N is the number of products and L is average name length.
 *
 * @param {object[]} products - Array of product objects.
 * @param {string} prefix - Search query prefix.
 * @returns {object[]} All matching products.
 */
function linearPrefixSearch(products, prefix) {
  return linearIndexedPrefixSearch(products, prefix, false);
}

/**
 * Word-aware linear prefix search used by the ranked API path.
 * Behaves like `linearPrefixSearch`, but keeps only full-name prefix matches
 * for multi-word queries when any exist, mirroring the Trie's ranked search.
 *
 * @param {object[]} products
 * @param {string} prefix
 * @returns {object[]}
 */
function linearWordAwarePrefixSearch(products, prefix) {
  return linearIndexedPrefixSearch(products, prefix, true);
}

/**
 * Shared linear scan for both the raw and ranked prefix searches.
 *
 * @param {object[]} products
 * @param {string} prefix
 * @param {boolean} restrictMultiWord - Prefer full-name prefix matches for multi-word queries.
 * @returns {object[]}
 * @private
 */
function linearIndexedPrefixSearch(products, prefix, restrictMultiWord) {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const normalizedPrefix = normalizeText(prefix);
  if (!normalizedPrefix) {
    return [];
  }

  const queryTokens = tokenize(prefix);
  const fullNameMatches = [];
  const tokenMatches = [];

  for (let i = 0; i < products.length; i += 1) {
    const product = products[i];
    if (!product) {
      continue;
    }

    const normalizedName = normalizeText(product.name);
    if (normalizedName.startsWith(normalizedPrefix)) {
      fullNameMatches.push(product);
      continue;
    }

    if (queryTokens.length === 0) {
      continue;
    }

    const words = tokenize(product.name);
    const wordMatched =
      queryTokens.length === 1
        ? words.some((word) => word.startsWith(queryTokens[0]))
        : queryTokens.every((token) => words.some((word) => word.startsWith(token)));

    if (wordMatched) {
      tokenMatches.push(product);
    }
  }

  // If the query already matches the start of some names, keep that focused
  // result set for multi-word queries (mirrors Trie.searchPrefixWithMeta).
  if (fullNameMatches.length > 0 && queryTokens.length > 1) {
    return fullNameMatches;
  }
  if (fullNameMatches.length > 0) {
    // Single-token case: include full-name and token matches, no duplicates.
    const seen = new Set(fullNameMatches.map((p) => p.id));
    const merged = fullNameMatches.slice();
    for (const p of tokenMatches) {
      if (!seen.has(p.id)) merged.push(p);
    }
    return merged;
  }
  return tokenMatches;
}

/**
 * Linear scan typo-tolerant prefix search (max edit distance = 1, min length = 4).
 * Uses the exact same bounded DP check as the Trie's typo traversal so both
 * search modes produce identical results.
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
    if (matchesPrefixWithOneEdit(normalizedName, normalizedPrefix, maxDistance)) {
      matches.push(product);
      continue;
    }

    // Typo fallback also checks individual words, matching the Trie's
    // word-level index so "basmat" can still correct to "basmati".
    const words = tokenize(product.name);
    if (words.some((word) => matchesPrefixWithOneEdit(word, normalizedPrefix, maxDistance))) {
      matches.push(product);
    }
  }

  return matches;
}

/**
 * Linear prefix search returning a limited slice alongside total match metadata,
 * frequency-based ranking, and 1-edit typo fallback when exact matching finds nothing.
 *
 * @param {object[]} products
 * @param {string} prefix
 * @param {number} [limit]
 * @param {{
 *   rank?: boolean,
 *   allowTypoTolerance?: boolean,
 *   getFrequency?: (id: string|number) => number
 * }} [options]
 * @returns {{
 *   results: object[],
 *   totalMatches: number,
 *   normalizedPrefix: string,
 *   matchType: 'exact'|'typo'|'none',
 *   typoCorrected: boolean,
 *   didYouMean: string|null
 * }}
 */
function linearSearchWithMeta(products, prefix, limit, options = {}) {
  const shouldRank = options.rank !== false;
  const allowTypoTolerance = options.allowTypoTolerance !== false;
  const getFrequency = typeof options.getFrequency === 'function' ? options.getFrequency : () => 0;

  const normalizedPrefix = normalizeText(prefix);
  if (!normalizedPrefix || !Array.isArray(products) || products.length === 0) {
    return {
      results: [],
      totalMatches: 0,
      normalizedPrefix,
      matchType: 'none',
      typoCorrected: false,
      didYouMean: null,
    };
  }

  // Pass the raw prefix so multi-word queries keep their word boundaries for
  // the token-aware matching inside both helpers.
  let allMatches = linearWordAwarePrefixSearch(products, prefix);
  let matchType = allMatches.length > 0 ? 'exact' : 'none';
  let typoCorrected = false;

  if (
    allMatches.length === 0 &&
    allowTypoTolerance &&
    normalizedPrefix.length >= MIN_TYPO_QUERY_LENGTH
  ) {
    allMatches = linearTypoSearch(products, prefix, MAX_EDIT_DISTANCE);
    if (allMatches.length > 0) {
      matchType = 'typo';
      typoCorrected = true;
    }
  }

  const totalMatches = allMatches.length;
  if (totalMatches === 0) {
    return {
      results: [],
      totalMatches: 0,
      normalizedPrefix,
      matchType: 'none',
      typoCorrected: false,
      didYouMean: null,
    };
  }

  const ordered = shouldRank ? rankProducts(allMatches, getFrequency) : allMatches;
  const didYouMean = typoCorrected
    ? extractDidYouMean(ordered[0].name, normalizedPrefix, MAX_EDIT_DISTANCE)
    : null;

  const maxItems = typeof limit === 'number' && limit > 0 ? limit : totalMatches;
  const sliced = ordered.slice(0, maxItems);
  const results = attachFrequency(sliced, getFrequency);

  return {
    results,
    totalMatches,
    normalizedPrefix,
    matchType,
    typoCorrected,
    didYouMean,
  };
}

module.exports = {
  linearPrefixSearch,
  linearWordAwarePrefixSearch,
  linearTypoSearch,
  linearSearchWithMeta,
};
