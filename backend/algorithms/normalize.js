/**
 * Shared compact text normalization utility used consistently across both the Trie
 * and Linear Search implementations so both operate under identical matching rules.
 *
 * - Trims leading and trailing whitespace
 * - Converts text to lowercase for case-insensitive matching
 * - Removes internal whitespace so space-omitted queries (e.g., "appleiphone")
 *   match multi-word product names (e.g., "Apple iPhone 15") while remaining
 *   compatible with queries containing spaces (e.g., "apple iphone")
 *
 * @param {string} value - Raw product name or search prefix.
 * @returns {string} Compact normalized string.
 */
function normalizeCompact(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Splits a name or query into normalized word tokens.
 * Punctuation and repeated separators are treated as word boundaries, so
 * "India Gate Basmati Rice (Family Pack)" becomes
 * ["india", "gate", "basmati", "rice", "family", "pack"].
 *
 * @param {string} value - Raw product name or search query.
 * @returns {string[]} Lowercase alphanumeric word tokens.
 */
function tokenize(value) {
  if (typeof value !== 'string') {
    return [];
  }
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

module.exports = {
  normalizeCompact,
  normalizeText: normalizeCompact,
  tokenize,
};
