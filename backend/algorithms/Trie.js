const { normalizeText, extractTokens } = require('./normalize');
const { MATCH_PRIORITY, rankProducts, attachFrequency } = require('./ranking');
const {
  MIN_TYPO_QUERY_LENGTH,
  MAX_EDIT_DISTANCE,
  traverseTrieWithEditDistance,
  extractDidYouMeanForProduct,
} = require('./typoTolerance');

const MIN_SUBSTRING_LENGTH = 3;

/**
 * Represents a single node in the Prefix Tree (Trie).
 *
 * Uses an ES6 Map for `children` instead of a fixed 26-letter array so that
 * product names and categories containing digits, hyphens, and punctuation
 * are supported naturally without wasting memory on unused character slots.
 *
 * Stores product IDs in Sets rather than duplicating full product objects
 * across the tree, preventing duplicates and keeping memory usage bounded.
 */
class TrieNode {
  constructor() {
    /** @type {Map<string, TrieNode>} Child character -> TrieNode */
    this.children = new Map();

    /** @type {Set<string|number>} Unique product IDs sharing this prefix */
    this.productIds = new Set();

    /** @type {Set<string|number>} Product IDs whose full indexed string ends exactly here */
    this.endProductIds = new Set();

    /** @type {boolean} Marks whether a complete indexed string terminates here */
    this.isEndOfWord = false;
  }
}

/**
 * Manual Trie (Prefix Tree) implementation supporting:
 * 1. Exact product-name matching
 * 2. Full product-name prefix matching
 * 3. Word/token prefix matching (`tokenRoot`)
 * 4. Category exact and prefix matching (`categoryRoot`)
 * 5. Substring matching (`trigramIndex` for queries >= 3 chars)
 * 6. Bounded 1-edit typo tolerance when exact/prefix/token/category/substring yield 0 results
 */
class Trie {
  constructor() {
    this.root = new TrieNode();
    this.tokenRoot = new TrieNode();
    this.categoryRoot = new TrieNode();

    /** @type {Map<string, Set<string|number>>} 3-gram substring index over compact product names */
    this.trigramIndex = new Map();

    /** @type {Map<string|number, object>} Central lookup table of product ID -> product object */
    this.productsById = new Map();
    /** @type {Map<string|number, string>} Cached compact normalized product names */
    this.normalizedNamesById = new Map();
    /** @type {Map<string|number, string>} Cached compact normalized categories */
    this.normalizedCategoriesById = new Map();
    /** @type {Map<string|number, number>} In-memory selection frequency per product ID */
    this.frequenciesById = new Map();

    /** @type {number} Total distinct nodes allocated in the main product-name Trie */
    this.nodeCount = 1;
    /** @type {number} Total distinct nodes allocated in the token Trie */
    this.tokenNodeCount = 1;
    /** @type {number} Total distinct nodes allocated in the category Trie */
    this.categoryNodeCount = 1;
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
   * Inserts an indexed string into a specified Trie root and associates `productId`
   * with every visited prefix node without creating duplicate IDs.
   *
   * @param {TrieNode} rootNode
   * @param {string} text
   * @param {string|number} productId
   * @returns {number} Number of newly allocated Trie nodes.
   */
  _insertIntoTrie(rootNode, text, productId) {
    let createdNodes = 0;
    let currentNode = rootNode;

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      let nextNode = currentNode.children.get(char);
      if (!nextNode) {
        nextNode = new TrieNode();
        currentNode.children.set(char, nextNode);
        createdNodes += 1;
      }
      currentNode = nextNode;
      currentNode.productIds.add(productId);
    }

    currentNode.isEndOfWord = true;
    currentNode.endProductIds.add(productId);
    return createdNodes;
  }

  /**
   * Inserts a product into the main name Trie, token Trie, category Trie,
   * and 3-gram substring index.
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
    this.normalizedNamesById.set(product.id, normalizedName);

    if (!this.frequenciesById.has(product.id)) {
      const initialFreq = Number.isFinite(Number(product.frequency))
        ? Math.max(0, Number(product.frequency))
        : 0;
      this.frequenciesById.set(product.id, initialFreq);
    }

    // 1. Index full compact product name
    this.nodeCount += this._insertIntoTrie(this.root, normalizedName, product.id);

    // 2. Index word/alphanumeric tokens from product name
    const tokens = extractTokens(product.name);
    for (let i = 0; i < tokens.length; i += 1) {
      this.tokenNodeCount += this._insertIntoTrie(
        this.tokenRoot,
        tokens[i],
        product.id
      );
    }

    // 3. Index normalized product category
    const normalizedCategory = normalizeText(product.category || '');
    if (normalizedCategory) {
      this.normalizedCategoriesById.set(product.id, normalizedCategory);
      this.categoryNodeCount += this._insertIntoTrie(
        this.categoryRoot,
        normalizedCategory,
        product.id
      );
    }

    // 4. Index 3-character trigrams for fast substring candidate lookup
    if (normalizedName.length >= MIN_SUBSTRING_LENGTH) {
      for (let i = 0; i <= normalizedName.length - MIN_SUBSTRING_LENGTH; i += 1) {
        const trigram = normalizedName.slice(i, i + MIN_SUBSTRING_LENGTH);
        let bucket = this.trigramIndex.get(trigram);
        if (!bucket) {
          bucket = new Set();
          this.trigramIndex.set(trigram, bucket);
        }
        bucket.add(product.id);
      }
    }

    return true;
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
   * Traverses a Trie root character-by-character for a normalized prefix.
   *
   * @param {TrieNode} rootNode
   * @param {string} prefix
   * @returns {{ node: TrieNode|null, normalizedPrefix: string }}
   */
  _findPrefixNodeIn(rootNode, prefix) {
    const normalizedPrefix = normalizeText(prefix);
    if (!normalizedPrefix) {
      return { node: null, normalizedPrefix: '' };
    }

    let currentNode = rootNode;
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
   * Traverses the main product-name Trie for the normalized prefix.
   *
   * @param {string} prefix
   * @returns {{ node: TrieNode|null, normalizedPrefix: string }}
   */
  _findPrefixNode(prefix) {
    return this._findPrefixNodeIn(this.root, prefix);
  }

  /**
   * Raw exact product-name prefix search returning all matching products without
   * ranking, category matching, substring matching, or typo fallback.
   * Kept lightweight so raw Trie lookup benchmarks measure pure O(P + K) traversal.
   *
   * @param {string} prefix - Search prefix entered by the user.
   * @returns {Array<object>} All matching product objects.
   */
  searchPrefix(prefix) {
    const { node } = this._findPrefixNode(prefix);
    if (!node) {
      return [];
    }

    const matches = [];
    for (const productId of node.productIds) {
      const product = this.productsById.get(productId);
      if (product) {
        matches.push(product);
      }
    }
    return matches;
  }

  /**
   * Category-only Trie prefix search returning all products whose normalized
   * category begins with the normalized query (O(P + K)).
   *
   * @param {string} categoryPrefix
   * @returns {Array<object>}
   */
  searchCategory(categoryPrefix) {
    const { node } = this._findPrefixNodeIn(this.categoryRoot, categoryPrefix);
    if (!node) {
      return [];
    }

    const matches = [];
    for (const productId of node.productIds) {
      const product = this.productsById.get(productId);
      if (product) {
        matches.push(product);
      }
    }
    return matches;
  }

  /**
   * Finds product IDs whose compact normalized name contains `normalizedQuery`
   * as a substring (for queries of length >= 3), using the trigram index to
   * restrict checks to candidate products.
   *
   * @param {string} normalizedQuery
   * @param {Map<string|number, string>} [skipIds]
   * @returns {Array<string|number>}
   */
  _findSubstringMatches(normalizedQuery, skipIds) {
    if (!normalizedQuery || normalizedQuery.length < MIN_SUBSTRING_LENGTH) {
      return [];
    }

    let smallestBucket = null;
    for (let i = 0; i <= normalizedQuery.length - MIN_SUBSTRING_LENGTH; i += 1) {
      const trigram = normalizedQuery.slice(i, i + MIN_SUBSTRING_LENGTH);
      const bucket = this.trigramIndex.get(trigram);
      if (!bucket || bucket.size === 0) {
        return [];
      }
      if (!smallestBucket || bucket.size < smallestBucket.size) {
        smallestBucket = bucket;
      }
    }

    if (!smallestBucket) {
      return [];
    }

    const matched = [];
    for (const productId of smallestBucket) {
      if (skipIds && skipIds.has(productId)) {
        continue;
      }
      const normalizedName = this.normalizedNamesById.get(productId);
      if (normalizedName && normalizedName.includes(normalizedQuery)) {
        matched.push(productId);
      }
    }
    return matched;
  }

  /**
   * Bounded Levenshtein-distance (max 1 edit) search over the main name Trie
   * and category Trie. Requires normalized query length >= 4 characters.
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
    const categoryTypoIds = traverseTrieWithEditDistance(
      this.categoryRoot,
      normalizedPrefix,
      maxDistance
    );
    for (const id of categoryTypoIds) {
      matchedIds.add(id);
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
   * Unified search combining all matching strategies with strict priority ordering:
   * 1. Exact product-name match
   * 2. Full product-name prefix match
   * 3. Token prefix match
   * 4. Category exact/prefix match
   * 5. Substring match (length >= 3)
   * 6. Typo-tolerant match (edit distance <= 1, length >= 4, only if 1–5 return 0)
   *
   * Within each priority tier, products are ranked by selection frequency (descending)
   * and alphabetically by product name.
   *
   * @param {string} prefix
   * @param {number} [limit]
   * @param {{ rank?: boolean, allowTypoTolerance?: boolean }} [options]
   */
  searchPrefixWithMeta(prefix, limit, options = {}) {
    const shouldRank = options.rank !== false;
    const allowTypoTolerance = options.allowTypoTolerance !== false;

    const normalizedPrefix = normalizeText(prefix);
    if (!normalizedPrefix) {
      return {
        results: [],
        totalMatches: 0,
        normalizedPrefix: '',
        matchType: 'none',
        primaryMatchSource: 'none',
        typoCorrected: false,
        didYouMean: null,
      };
    }

    // Maps productId -> highest-priority matchSource without duplicates
    const matchSourceById = new Map();

    // Priority 1 (exact) & Priority 2 (full name prefix)
    const { node: nameNode } = this._findPrefixNodeIn(this.root, normalizedPrefix);
    if (nameNode) {
      for (const productId of nameNode.endProductIds) {
        matchSourceById.set(productId, 'exact');
      }
      for (const productId of nameNode.productIds) {
        if (!matchSourceById.has(productId)) {
          matchSourceById.set(productId, 'prefix');
        }
      }
    }

    // Priority 3: Word/token prefix match
    const { node: tokenNode } = this._findPrefixNodeIn(
      this.tokenRoot,
      normalizedPrefix
    );
    if (tokenNode) {
      for (const productId of tokenNode.productIds) {
        if (!matchSourceById.has(productId)) {
          matchSourceById.set(productId, 'token');
        }
      }
    }

    // Priority 4: Category exact/prefix match
    const { node: categoryNode } = this._findPrefixNodeIn(
      this.categoryRoot,
      normalizedPrefix
    );
    if (categoryNode) {
      for (const productId of categoryNode.productIds) {
        if (!matchSourceById.has(productId)) {
          matchSourceById.set(productId, 'category');
        }
      }
    }

    // Priority 5: Substring match (for queries >= 3 chars)
    if (normalizedPrefix.length >= MIN_SUBSTRING_LENGTH) {
      const substringIds = this._findSubstringMatches(
        normalizedPrefix,
        matchSourceById
      );
      for (let i = 0; i < substringIds.length; i += 1) {
        const productId = substringIds[i];
        if (!matchSourceById.has(productId)) {
          matchSourceById.set(productId, 'substring');
        }
      }
    }

    let typoCorrected = false;

    // Priority 6: Bounded 1-edit typo tolerance fallback
    if (
      matchSourceById.size === 0 &&
      allowTypoTolerance &&
      normalizedPrefix.length >= MIN_TYPO_QUERY_LENGTH
    ) {
      const typoMatches = this.searchPrefixWithTypo(
        normalizedPrefix,
        MAX_EDIT_DISTANCE
      );
      for (let i = 0; i < typoMatches.length; i += 1) {
        matchSourceById.set(typoMatches[i].id, 'typo');
      }
      if (matchSourceById.size > 0) {
        typoCorrected = true;
      }
    }

    const totalMatches = matchSourceById.size;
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

    const matches = [];
    for (const productId of matchSourceById.keys()) {
      const product = this.productsById.get(productId);
      if (product) {
        matches.push(product);
      }
    }

    const ordered = shouldRank
      ? rankProducts(
          matches,
          (id) => this.getFrequency(id),
          (id) => MATCH_PRIORITY[matchSourceById.get(id)] || 99
        )
      : matches;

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
      (id) => this.getFrequency(id),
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

  /**
   * Returns structural statistics useful for benchmarking and explanation.
   */
  getStats() {
    return {
      indexedProducts: this.productsById.size,
      totalProducts: this.productsById.size,
      totalNodes: this.nodeCount,
      tokenNodes: this.tokenNodeCount,
      categoryNodes: this.categoryNodeCount,
      trigramBuckets: this.trigramIndex.size,
    };
  }
}

module.exports = { Trie, TrieNode, MIN_SUBSTRING_LENGTH };
