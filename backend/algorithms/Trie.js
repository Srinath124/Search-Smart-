const { normalizeText, tokenize } = require('./normalize');
const { rankProducts, attachFrequency } = require('./ranking');
const {
  MIN_TYPO_QUERY_LENGTH,
  MAX_EDIT_DISTANCE,
  traverseTrieWithEditDistance,
  extractDidYouMean,
} = require('./typoTolerance');

/**
 * Represents a single node in the Prefix Tree (Trie).
 *
 * Uses an ES6 Map for `children` instead of a fixed 26-letter array so that
 * product names containing spaces, digits, hyphens, and punctuation are
 * supported naturally without wasting memory on unused character slots.
 *
 * Stores product IDs in a Set at each prefix node rather than duplicating
 * full product objects across the tree, preventing duplicates and keeping
 * memory usage bounded while enabling O(1) ID deduplication.
 */
class TrieNode {
  constructor() {
    /** @type {Map<string, TrieNode>} Child character -> TrieNode */
    this.children = new Map();

    /** @type {Set<string|number>} Unique product IDs sharing this prefix */
    this.productIds = new Set();

    /** @type {boolean} Marks whether a complete product name terminates here */
    this.isEndOfWord = false;
  }
}

/**
 * Manual Trie (Prefix Tree) implementation for fast prefix-based product search.
 *
 * Time Complexity:
 * - Insertion: O(L), where L is the normalized length of the product name.
 * - Exact Prefix Search: O(P + K), where P is the normalized prefix length and K is
 *   the number of matching products for that prefix.
 * - Typo-tolerant fallback: Bounded Levenshtein traversal (max edit distance = 1)
 *   invoked only when exact prefix search returns zero results and query length >= 4.
 *
 * Space Complexity:
 * - Additional memory overhead compared to a flat product array because nodes
 *   are allocated along character paths and each prefix node stores matching IDs.
 */
class Trie {
  constructor() {
    this.root = new TrieNode();
    /** @type {Map<string|number, object>} Central lookup table of product ID -> product object */
    this.productsById = new Map();
    /** @type {Map<string|number, number>} In-memory selection frequency per product ID */
    this.frequenciesById = new Map();
    /** @type {number} Total distinct nodes allocated in the Trie (including root) */
    this.nodeCount = 1;
  }

  /**
   * Resolves the canonical product ID key stored in `productsById`.
   *
   * @param {string|number} productId
   * @returns {string|number|null}
   */
  _resolveProductKey(productId) {
    if (productId === undefined || productId === null) {
      return null;
    }
    if (this.productsById.has(productId)) {
      return productId;
    }
    const numericId = Number(productId);
    if (Number.isFinite(numericId) && this.productsById.has(numericId)) {
      return numericId;
    }
    return null;
  }

  /**
   * Inserts a product into the Trie by indexing each character of its
   * compact normalized name and recording the product ID at every visited prefix node.
   *
   * @param {object} product - Product object containing at least `id` and `name`.
   * @returns {boolean} True if inserted/indexed, false if input was invalid.
   */
  insert(product) {
    if (!product || product.id === undefined || product.id === null) {
      return false;
    }

    const normalizedName = normalizeText(product.name);
    if (!normalizedName) {
      return false;
    }

    this.productsById.set(product.id, product);
    if (!this.frequenciesById.has(product.id)) {
      const initialFreq = Number.isFinite(Number(product.frequency))
        ? Math.max(0, Number(product.frequency))
        : 0;
      this.frequenciesById.set(product.id, initialFreq);
    }

    this._insertIndexedPath(normalizedName, product.id);

    // Index each word separately so queries like "basmati" or "rice" also
    // reach brand-first names such as "India Gate Basmati Rice 1kg".
    for (const token of tokenize(product.name)) {
      this._insertIndexedPath(token, product.id);
    }

    return true;
  }

  /**
   * Walks one normalized string into the Trie, recording the product ID at
   * every visited prefix node.
   *
   * @param {string} text
   * @param {string|number} productId
   * @private
   */
  _insertIndexedPath(text, productId) {
    let currentNode = this.root;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      let nextNode = currentNode.children.get(char);
      if (!nextNode) {
        nextNode = new TrieNode();
        currentNode.children.set(char, nextNode);
        this.nodeCount += 1;
      }
      currentNode = nextNode;
      currentNode.productIds.add(productId);
    }
    currentNode.isEndOfWord = true;
  }

  /**
   * Bulk-inserts an array of products into the Trie.
   *
   * @param {Array<object>} products
   * @returns {number} Number of products indexed.
   */
  buildFromProducts(products) {
    if (!Array.isArray(products)) {
      return 0;
    }
    let count = 0;
    for (let i = 0; i < products.length; i += 1) {
      if (this.insert(products[i])) {
        count += 1;
      }
    }
    return count;
  }

  /**
   * Increments the in-memory popularity/selection frequency for a product ID.
   * Does not mutate Trie nodes or create duplicate entries.
   *
   * @param {string|number} productId
   * @param {number} [delta=1]
   * @returns {number|null} Updated frequency or null if product ID is unknown.
   */
  updateFrequency(productId, delta = 1) {
    const key = this._resolveProductKey(productId);
    if (key === null || typeof delta !== 'number' || !Number.isFinite(delta) || delta <= 0) {
      return null;
    }
    const nextFreq = (this.frequenciesById.get(key) || 0) + delta;
    this.frequenciesById.set(key, nextFreq);
    return nextFreq;
  }

  /**
   * Reads the current in-memory search frequency for a product ID.
   *
   * @param {string|number} productId
   * @returns {number}
   */
  getFrequency(productId) {
    const key = this._resolveProductKey(productId);
    if (key === null) {
      return 0;
    }
    return this.frequenciesById.get(key) || 0;
  }

  /**
   * Traverses the Trie character-by-character for the normalized prefix.
   *
   * @param {string} prefix
   * @returns {{ node: TrieNode|null, normalizedPrefix: string }}
   */
  _findPrefixNode(prefix) {
    const normalizedPrefix = normalizeText(prefix);
    if (!normalizedPrefix) {
      return { node: null, normalizedPrefix: '' };
    }

    let currentNode = this.root;
    for (let i = 0; i < normalizedPrefix.length; i += 1) {
      const char = normalizedPrefix[i];
      const nextNode = currentNode.children.get(char);
      if (!nextNode) {
        return { node: null, normalizedPrefix };
      }
      currentNode = nextNode;
    }

    return { node: currentNode, normalizedPrefix };
  }

  /**
   * Collects product IDs where every query word starts a word in the name.
   * Used as an extra match path so category words are searchable even when the
   * product name begins with a brand.
   *
   * @param {string[]} queryTokens
   * @returns {Set<string|number>}
   * @private
   */
  _collectTokenMatches(queryTokens) {
    let intersection = null;

    for (const token of queryTokens) {
      const { node } = this._findPrefixNode(token);
      if (!node || node.productIds.size === 0) {
        return new Set();
      }

      if (intersection === null) {
        intersection = new Set(node.productIds);
      } else {
        for (const productId of intersection) {
          if (!node.productIds.has(productId)) {
            intersection.delete(productId);
          }
        }
      }

      if (intersection.size === 0) {
        return intersection;
      }
    }

    return intersection || new Set();
  }

  /**
   * Raw exact prefix search returning all matching products without ranking or typo fallback.
   * Kept lightweight so raw Trie lookup benchmarks measure pure O(P + K) traversal.
   *
   * @param {string} prefix - Search prefix entered by the user.
   * @returns {Array<object>} All matching product objects.
   */
  searchPrefix(prefix) {
    const { node } = this._findPrefixNode(prefix);
    const matchedIds = new Set(node ? node.productIds : []);

    for (const productId of this._collectTokenMatches(tokenize(prefix))) {
      matchedIds.add(productId);
    }

    if (matchedIds.size === 0) {
      return [];
    }

    const matches = [];
    for (const productId of matchedIds) {
      const product = this.productsById.get(productId);
      if (product) {
        matches.push(product);
      }
    }
    return matches;
  }

  /**
   * Bounded Levenshtein-distance (max 1 edit) search over the Trie.
   * Requires normalized query length >= 4 characters.
   *
   * @param {string} prefix
   * @param {number} [maxDistance=1]
   * @returns {Array<object>}
   */
  searchPrefixWithTypo(prefix, maxDistance = MAX_EDIT_DISTANCE) {
    const normalizedPrefix = normalizeText(prefix);
    if (!normalizedPrefix || normalizedPrefix.length < MIN_TYPO_QUERY_LENGTH) {
      return [];
    }

    const matchedIds = traverseTrieWithEditDistance(
      this.root,
      normalizedPrefix,
      maxDistance
    );

    const matches = [];
    for (const productId of matchedIds) {
      const product = this.productsById.get(productId);
      if (product) {
        matches.push(product);
      }
    }
    return matches;
  }

  /**
   * Searches for matching products with frequency ranking, optional result limit,
   * and bounded 1-edit typo fallback when exact prefix matching finds nothing.
   *
   * @param {string} prefix
   * @param {number} [limit]
   * @param {{ rank?: boolean, allowTypoTolerance?: boolean }} [options]
   * @returns {{
   *   results: Array<object>,
   *   totalMatches: number,
   *   normalizedPrefix: string,
   *   matchType: 'exact'|'typo'|'none',
   *   typoCorrected: boolean,
   *   didYouMean: string|null
   * }}
   */
  searchPrefixWithMeta(prefix, limit, options = {}) {
    const shouldRank = options.rank !== false;
    const allowTypoTolerance = options.allowTypoTolerance !== false;

    const { node, normalizedPrefix } = this._findPrefixNode(prefix);
    if (!normalizedPrefix) {
      return {
        results: [],
        totalMatches: 0,
        normalizedPrefix: '',
        matchType: 'none',
        typoCorrected: false,
        didYouMean: null,
      };
    }

    let matches = [];
    let matchType = 'none';
    let typoCorrected = false;

    const queryTokens = tokenize(prefix);
    const fullNameMatches = node ? node.productIds : new Set();
    let matchedIds = new Set(fullNameMatches);

    // For multi-word queries that already match from the start of the name,
    // keep the focused result set. Otherwise also allow every query word to
    // match a word inside the name, which makes brand-first products findable
    // by their category (for example "basmati rice").
    if (queryTokens.length <= 1 || fullNameMatches.size === 0) {
      for (const productId of this._collectTokenMatches(queryTokens)) {
        matchedIds.add(productId);
      }
    }

    if (matchedIds.size > 0) {
      matchType = 'exact';
      for (const productId of matchedIds) {
        const product = this.productsById.get(productId);
        if (product) {
          matches.push(product);
        }
      }
    } else if (allowTypoTolerance && normalizedPrefix.length >= MIN_TYPO_QUERY_LENGTH) {
      matches = this.searchPrefixWithTypo(normalizedPrefix, MAX_EDIT_DISTANCE);
      if (matches.length > 0) {
        matchType = 'typo';
        typoCorrected = true;
      }
    }

    const totalMatches = matches.length;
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

    const ordered = shouldRank
      ? rankProducts(matches, (id) => this.getFrequency(id))
      : matches;

    const didYouMean = typoCorrected
      ? extractDidYouMean(ordered[0].name, normalizedPrefix, MAX_EDIT_DISTANCE)
      : null;

    const maxItems = typeof limit === 'number' && limit > 0 ? limit : totalMatches;
    const sliced = ordered.slice(0, maxItems);
    const results = attachFrequency(sliced, (id) => this.getFrequency(id));

    return {
      results,
      totalMatches,
      normalizedPrefix,
      matchType,
      typoCorrected,
      didYouMean,
    };
  }

  /**
   * Returns structural statistics useful for benchmarking and explanation.
   */
  getStats() {
    return {
      indexedProducts: this.productsById.size,
      totalProducts: this.productsById.size,
      totalNodes: this.nodeCount,
    };
  }
}

module.exports = { Trie, TrieNode };
