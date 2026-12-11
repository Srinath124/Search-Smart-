/**
 * Shared text normalization utility used consistently across both the Trie
 * and Linear Search implementations so both operate under identical matching rules.
 *
 * - Trims leading and trailing whitespace
 * - Converts text to lowercase for case-insensitive matching
 * - Collapses consecutive internal whitespace into a single space
 *
 * @param {string} value - Raw product name or search prefix.
 * @returns {string} Normalized string.
 */
function normalizeText(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

module.exports = { normalizeText };
