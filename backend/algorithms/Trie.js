const { normalizeText } = require('./normalize');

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
 * - Prefix Search: O(P + K), where P is the normalized prefix length and K is
 *   the number of matching products for that prefix.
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
    /** @type {number} Total distinct nodes allocated in the Trie (including root) */
    this.nodeCount = 1;
  }

  /**
   * Inserts a product into the Trie by indexing each character of its
   * normalized name and recording the product ID at every visited prefix node.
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

    let currentNode = this.root;
    for (let i = 0; i < normalizedName.length; i += 1) {
      const char = normalizedName[i];
      let nextNode = currentNode.children.get(char);
      if (!nextNode) {
        nextNode = new TrieNode();
        currentNode.children.set(char, nextNode);
        this.nodeCount += 1;
      }
      currentNode = nextNode;
      currentNode.productIds.add(product.id);
    }

    currentNode.isEndOfWord = true;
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
   * Searches for all products whose names begin with the given prefix.
   * Returns an empty array if the prefix is empty or does not exist in the Trie.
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
   * Searches for matching products and supports an optional result limit
   * while still reporting the complete match count.
   *
   * @param {string} prefix
   * @param {number} [limit]
   * @returns {{ results: Array<object>, totalMatches: number, normalizedPrefix: string }}
   */
  searchPrefixWithMeta(prefix, limit) {
    const { node, normalizedPrefix } = this._findPrefixNode(prefix);
    if (!node) {
      return { results: [], totalMatches: 0, normalizedPrefix };
    }

    const totalMatches = node.productIds.size;
    const maxItems = typeof limit === 'number' && limit > 0 ? limit : totalMatches;
    const results = [];

    for (const productId of node.productIds) {
      if (results.length >= maxItems) {
        break;
      }
      const product = this.productsById.get(productId);
      if (product) {
        results.push(product);
      }
    }

    return { results, totalMatches, normalizedPrefix };
  }

  /**
   * Returns structural statistics useful for benchmarking and explanation.
   */
  getStats() {
    return {
      indexedProducts: this.productsById.size,
      totalProducts: this.productsById.size,
      totalNodes: this.nodeCount
    };
  }
}

module.exports = { Trie, TrieNode };
