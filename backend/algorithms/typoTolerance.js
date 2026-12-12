const { normalizeCompact } = require('./normalize');

const MIN_TYPO_QUERY_LENGTH = 4;
const MAX_EDIT_DISTANCE = 1;

/**
 * Computes standard Levenshtein edit distance between two short strings.
 * Used for extracting the best "Did you mean?" prefix label from the top match.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function levenshteinDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array(n + 1);
  let curr = new Array(n + 1);

  for (let j = 0; j <= n; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

/**
 * Checks whether `normalizedName` has any prefix within `maxDistance` (default 1)
 * edits of `normalizedQuery` using bounded dynamic programming.
 *
 * Mathematically equivalent to the Trie's bounded Levenshtein traversal so
 * Trie and Linear Search typo modes return identical product sets.
 *
 * @param {string} normalizedName
 * @param {string} normalizedQuery
 * @param {number} [maxDistance=1]
 * @returns {boolean}
 */
function matchesPrefixWithOneEdit(
  normalizedName,
  normalizedQuery,
  maxDistance = MAX_EDIT_DISTANCE
) {
  if (
    !normalizedName ||
    !normalizedQuery ||
    normalizedQuery.length < MIN_TYPO_QUERY_LENGTH
  ) {
    return false;
  }

  const m = normalizedQuery.length;
  if (normalizedName.length < m - maxDistance) {
    return false;
  }

  const maxPrefixLen = Math.min(normalizedName.length, m + maxDistance);

  let prevRow = new Array(m + 1);
  for (let j = 0; j <= m; j += 1) {
    prevRow[j] = j;
  }

  let currentRow = new Array(m + 1);

  for (let i = 1; i <= maxPrefixLen; i += 1) {
    const ch = normalizedName[i - 1];
    currentRow[0] = i;
    let minInRow = i;

    for (let j = 1; j <= m; j += 1) {
      const cost = normalizedQuery[j - 1] === ch ? 0 : 1;
      const val = Math.min(
        currentRow[j - 1] + 1, // insertion into prefix
        prevRow[j] + 1, // deletion from prefix
        prevRow[j - 1] + cost // substitution or match
      );
      currentRow[j] = val;
      if (val < minInRow) {
        minInRow = val;
      }
    }

    if (currentRow[m] <= maxDistance) {
      return true;
    }

    // Because minimum row value is monotonically non-decreasing, no longer prefix can match
    if (minInRow > maxDistance) {
      return false;
    }

    const tmp = prevRow;
    prevRow = currentRow;
    currentRow = tmp;
  }

  return false;
}

/**
 * Bounded Levenshtein traversal over a Trie root (max edit distance 1).
 * Prunes any branch whose minimum DP row value exceeds `maxDistance`.
 * Because every TrieNode stores all descendant productIds, traversal stops
 * along a branch as soon as a prefix achieves edit distance <= maxDistance.
 *
 * @param {import('./Trie').TrieNode} root
 * @param {string} normalizedQuery
 * @param {number} [maxDistance=1]
 * @returns {Set<string|number>} Unique matching product IDs.
 */
function traverseTrieWithEditDistance(
  root,
  normalizedQuery,
  maxDistance = MAX_EDIT_DISTANCE
) {
  const matchedIds = new Set();
  if (!root || !normalizedQuery || normalizedQuery.length < MIN_TYPO_QUERY_LENGTH) {
    return matchedIds;
  }

  const m = normalizedQuery.length;
  const initialRow = new Array(m + 1);
  for (let j = 0; j <= m; j += 1) {
    initialRow[j] = j;
  }

  function dfs(node, prevRow) {
    for (const [char, childNode] of node.children.entries()) {
      const currentRow = new Array(m + 1);
      currentRow[0] = prevRow[0] + 1;
      let minInRow = currentRow[0];

      for (let col = 1; col <= m; col += 1) {
        const cost = normalizedQuery[col - 1] === char ? 0 : 1;
        const val = Math.min(
          currentRow[col - 1] + 1,
          prevRow[col] + 1,
          prevRow[col - 1] + cost
        );
        currentRow[col] = val;
        if (val < minInRow) {
          minInRow = val;
        }
      }

      if (currentRow[m] <= maxDistance) {
        // Every descendant product ID is already included in childNode.productIds
        for (const productId of childNode.productIds) {
          matchedIds.add(productId);
        }
        continue;
      }

      if (minInRow <= maxDistance) {
        dfs(childNode, currentRow);
      }
    }
  }

  dfs(root, initialRow);
  return matchedIds;
}

/**
 * Extracts a clean, original-cased "Did you mean?" prefix from a matched text
 * (e.g., "sumsung" + "Samsung Galaxy S25" -> "Samsung").
 *
 * @param {string} rawText
 * @param {string} normalizedQuery
 * @param {number} [maxDistance=1]
 * @returns {string|null}
 */
function extractDidYouMean(
  rawText,
  normalizedQuery,
  maxDistance = MAX_EDIT_DISTANCE
) {
  if (typeof rawText !== 'string' || !normalizedQuery) {
    return null;
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return null;
  }

  const charIndices = [];
  for (let i = 0; i < trimmed.length; i += 1) {
    if (!/\s/.test(trimmed[i])) {
      charIndices.push(i);
    }
  }

  const compactText = normalizeCompact(trimmed);
  const m = normalizedQuery.length;
  const minK = Math.max(1, m - maxDistance);
  const maxK = Math.min(compactText.length, m + maxDistance);

  let bestCandidate = null;

  for (let k = minK; k <= maxK; k += 1) {
    const candidate = compactText.slice(0, k);
    const dist = levenshteinDistance(normalizedQuery, candidate);
    if (dist > maxDistance) {
      continue;
    }

    const endOrigIdx = charIndices[k - 1] + 1;
    const isWordBoundary =
      endOrigIdx === trimmed.length || /\s/.test(trimmed[endOrigIdx]);

    if (
      !bestCandidate ||
      dist < bestCandidate.dist ||
      (dist === bestCandidate.dist &&
        (Number(isWordBoundary) > Number(bestCandidate.isWordBoundary) ||
          (isWordBoundary === bestCandidate.isWordBoundary && k > bestCandidate.k)))
    ) {
      bestCandidate = { k, dist, isWordBoundary, endOrigIdx };
    }
  }

  if (!bestCandidate) {
    return null;
  }

  return trimmed.slice(0, bestCandidate.endOrigIdx);
}

/**
 * Extracts the best "Did you mean?" label from either the product's name
 * or category when a typo-tolerant match succeeds.
 *
 * @param {object} product
 * @param {string} normalizedQuery
 * @param {number} [maxDistance=1]
 * @returns {string|null}
 */
function extractDidYouMeanForProduct(
  product,
  normalizedQuery,
  maxDistance = MAX_EDIT_DISTANCE
) {
  if (!product || !normalizedQuery) {
    return null;
  }

  const nameMatch = extractDidYouMean(product.name, normalizedQuery, maxDistance);
  if (nameMatch) {
    return nameMatch;
  }

  if (product.category) {
    const categoryMatch = extractDidYouMean(
      product.category,
      normalizedQuery,
      maxDistance
    );
    if (categoryMatch) {
      return categoryMatch;
    }
  }

  return typeof product.name === 'string' ? product.name.trim() : null;
}

module.exports = {
  MIN_TYPO_QUERY_LENGTH,
  MAX_EDIT_DISTANCE,
  levenshteinDistance,
  matchesPrefixWithOneEdit,
  traverseTrieWithEditDistance,
  extractDidYouMean,
  extractDidYouMeanForProduct,
};
