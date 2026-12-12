/**
 * Shared compact text normalization and tokenization utilities used consistently
 * across both the Trie and Linear Search implementations so both operate under
 * identical matching rules.
 *
 * - Trims leading and trailing whitespace
 * - Converts text to lowercase for case-insensitive matching
 * - Removes internal whitespace so space-omitted queries (e.g., "appleiphone")
 *   match multi-word product names (e.g., "Apple iPhone 15") while remaining
 *   compatible with queries containing spaces (e.g., "apple iphone")
 *
 * @param {string} value - Raw product name, category, or search prefix.
 * @returns {string} Compact normalized string.
 */
function normalizeCompact(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Extracts normalized word and alphanumeric sub-tokens from a product name
 * so individual words (e.g., "galaxy", "iphone", "1000xm5") can be matched
 * via token-prefix search identically by Trie and Linear Search.
 *
 * @param {string} value
 * @returns {string[]} Unique lowercase tokens.
 */
function extractTokens(value) {
  if (typeof value !== 'string') {
    return [];
  }
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) {
    return [];
  }

  const tokens = new Set();
  const whitespaceParts = trimmed.split(/\s+/);
  for (let i = 0; i < whitespaceParts.length; i += 1) {
    const part = whitespaceParts[i];
    if (part && /[a-z0-9]/.test(part)) {
      tokens.add(part);
    }
    const subParts = part.split(/[^a-z0-9]+/);
    for (let j = 0; j < subParts.length; j += 1) {
      if (subParts[j]) {
        tokens.add(subParts[j]);
      }
    }
  }

  return Array.from(tokens);
}

module.exports = {
  normalizeCompact,
  normalizeText: normalizeCompact,
  extractTokens,
};
