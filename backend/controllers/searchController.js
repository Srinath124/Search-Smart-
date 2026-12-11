const { linearSearchWithMeta } = require('../algorithms/linearSearch');

/**
 * Parses optional result limit for search endpoints.
 * Defaults to no limit (or explicit numeric cap when supplied by autocomplete).
 */
function parseLimit(rawLimit) {
  if (rawLimit === undefined || rawLimit === null || rawLimit === '') {
    return undefined;
  }
  const parsed = Number.parseInt(rawLimit, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return undefined;
  }
  return Math.min(parsed, 500);
}

/**
 * Factory creating Trie and Linear Search API controllers.
 * Measures actual per-request algorithm execution time using process.hrtime.bigint().
 */
function createSearchController(catalog) {
  function searchByTrie(req, res) {
    const prefix = typeof req.query.prefix === 'string' ? req.query.prefix : '';
    const limit = parseLimit(req.query.limit);

    const startNs = process.hrtime.bigint();
    const { results, totalMatches, normalizedPrefix } = catalog.trie.searchPrefixWithMeta(
      prefix,
      limit
    );
    const elapsedNs = process.hrtime.bigint() - startNs;
    const executionTimeMs = Number((Number(elapsedNs) / 1e6).toFixed(5));

    res.json({
      algorithm: 'trie',
      query: prefix,
      normalizedPrefix,
      totalMatches,
      returnedCount: results.length,
      executionTimeMs,
      results,
    });
  }

  function searchByLinear(req, res) {
    const prefix = typeof req.query.prefix === 'string' ? req.query.prefix : '';
    const limit = parseLimit(req.query.limit);

    const startNs = process.hrtime.bigint();
    const { results, totalMatches, normalizedPrefix } = linearSearchWithMeta(
      catalog.products,
      prefix,
      limit
    );
    const elapsedNs = process.hrtime.bigint() - startNs;
    const executionTimeMs = Number((Number(elapsedNs) / 1e6).toFixed(5));

    res.json({
      algorithm: 'linear',
      query: prefix,
      normalizedPrefix,
      totalMatches,
      returnedCount: results.length,
      executionTimeMs,
      results,
    });
  }

  return {
    searchByTrie,
    searchByLinear,
  };
}

module.exports = { createSearchController };
