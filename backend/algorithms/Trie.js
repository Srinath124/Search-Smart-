const { normalizeText, tokenize } = require('./normalize');
const { rankProducts, attachFrequency } = require('./ranking');
const {
  MIN_TYPO_QUERY_LENGTH,
  MAX_EDIT_DISTANCE,
  traverseTrieWithEditDistance,
  extractDidYouMean,
} = require('./typoTolerance');

/**
 * Manual Trie (Prefix Tree) implementation for fast prefix-based product search.
 *
 * Storage layout:
 * - `_firstEdge[node]` points to that node's first child edge in a sibling list.
 * - Edges are three flat columns (`_edgeChar`, `_edgeTo`, `_edgeNext`) instead of
 *   one Map per node. A 20k-product catalog has ~305k characters/nodes, so flat
 *   arrays avoid allocating a Map and a Set per character.
 * - Product IDs are stored once per node in a single `_idData` column, with
 *   `_idOffsets` giving each node's slice. This keeps every prefix node's full
 *   descendant ID list for O(1) broad-prefix lookups without per-node objects.
 *
 * The index is rebuilt from the inserted product list on the first search after
 * a change, so `insert()` stays cheap and memory stays compact.
 *
 * Time Complexity:
 * - Insertion: O(1) bookkeeping; indexing happens once on build.
 * - Exact Prefix Search: O(P + K), where P is the normalized prefix length and K
 *   is the number of matching products for that prefix.
 * - Typo-tolerant fallback: Bounded Levenshtein traversal (max edit distance = 1)
 *   invoked only when exact prefix search returns zero results and query length >= 4.
 */
class Trie {
  constructor() {
    /** @type {number} Root node index; kept for typo-traversal compatibility. */
    this.root = 0;
    /** @type {Map<string|number, object>} Central lookup table of product ID -> product object */
    this.productsById = new Map();
    /** @type {Map<string|number, number>} In-memory selection frequency per product ID */
    this.frequenciesById = new Map();
    /** @type {number} Total distinct nodes allocated in the Trie (including root) */
    this.nodeCount = 1;

    this._indexedProducts = [];
    this._dirty = true;
    this._firstEdge = null;
    this._edgeChar = null;
    this._edgeTo = null;
    this._edgeNext = null;
    this._idOffsets = null;
    this._idData = null;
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
   * Registers a product for indexing by every word in its name.
   *
   * @param {object} product - Product object containing at least `id` and `name`.
   * @returns {boolean} True if newly registered, false if invalid or already known.
   */
  insert(product) {
    if (!product || product.id === undefined || product.id === null) {
      return false;
    }

    const normalizedName = normalizeText(product.name);
    if (!normalizedName) {
      return false;
    }

    if (this.productsById.has(product.id)) {
      return false;
    }

    this.productsById.set(product.id, product);
    const initialFreq = Number.isFinite(Number(product.frequency))
      ? Math.max(0, Number(product.frequency))
      : 0;
    this.frequenciesById.set(product.id, initialFreq);

    this._indexedProducts.push(product);
    this._dirty = true;
    return true;
  }

  /**
   * Bulk-inserts an array of products and builds the compact index once.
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
    this._ensureBuilt();
    return count;
  }

  /**
   * Builds flat edge and product-ID columns from the registered product list.
   * Runs only when products changed since the last build.
   *
   * @private
   */
  _ensureBuilt() {
    if (!this._dirty) {
      return;
    }

    const products = this._indexedProducts;

    // Pass 1: allocate one edge per prefix character, without storing product IDs.
    const firstEdge = [-1];
    const edgeChar = [];
    const edgeNext = [];
    const edgeTo = [];

    const addPath = (text) => {
      let node = 0;
      for (let i = 0; i < text.length; i += 1) {
        const code = text.charCodeAt(i);
        let edge = firstEdge[node];
        while (edge !== -1 && edgeChar[edge] !== code) {
          edge = edgeNext[edge];
        }

        if (edge === -1) {
          const childNode = firstEdge.length;
          firstEdge.push(-1);
          const newEdge = edgeChar.length;
          edgeChar.push(code);
          edgeTo.push(childNode);
          edgeNext.push(firstEdge[node]);
          firstEdge[node] = newEdge;
          node = childNode;
        } else {
          node = edgeTo[edge];
        }
      }
    };

    for (const product of products) {
      addPath(normalizeText(product.name));
      for (const token of tokenize(product.name)) {
        addPath(token);
      }
    }

    const nodeCount = firstEdge.length;
    this._firstEdge = Int32Array.from(firstEdge);
    this._edgeChar = Uint16Array.from(edgeChar);
    this._edgeTo = Int32Array.from(edgeTo);
    this._edgeNext = Int32Array.from(edgeNext);
    this.nodeCount = nodeCount;

    // Pass 2: count unique product IDs per prefix node.
    const idCount = new Int32Array(nodeCount);
    const nodeLastProduct = new Int32Array(nodeCount).fill(-1);

    const visitPath = (text, visit) => {
      let node = 0;
      for (let i = 0; i < text.length; i += 1) {
        const code = text.charCodeAt(i);
        let edge = this._firstEdge[node];
        while (edge !== -1 && this._edgeChar[edge] !== code) {
          edge = this._edgeNext[edge];
        }
        if (edge === -1) {
          return;
        }
        node = this._edgeTo[edge];
        visit(node);
      }
    };

    for (const product of products) {
      const id = product.id;
      const visit = (node) => {
        if (nodeLastProduct[node] !== id) {
          nodeLastProduct[node] = id;
          idCount[node] += 1;
        }
      };
      visitPath(normalizeText(product.name), visit);
      for (const token of tokenize(product.name)) {
        visitPath(token, visit);
      }
    }

    // Prefix sums turn per-node counts into slice offsets.
    const idOffsets = new Int32Array(nodeCount + 1);
    let totalIds = 0;
    for (let i = 0; i < nodeCount; i += 1) {
      idOffsets[i] = totalIds;
      totalIds += idCount[i];
    }
    idOffsets[nodeCount] = totalIds;

    // Pass 3: fill the single flat ID column.
    const cursor = idOffsets.slice(0, nodeCount);
    const idData = new Int32Array(totalIds);
    nodeLastProduct.fill(-1);

    for (const product of products) {
      const id = product.id;
      const visit = (node) => {
        if (nodeLastProduct[node] !== id) {
          nodeLastProduct[node] = id;
          idData[cursor[node]] = id;
          cursor[node] += 1;
        }
      };
      visitPath(normalizeText(product.name), visit);
      for (const token of tokenize(product.name)) {
        visitPath(token, visit);
      }
    }

    this._idOffsets = idOffsets;
    this._idData = idData;
    this._dirty = false;
  }

  /**
   * Walks one normalized string and returns the node reached, or -1.
   *
   * @param {string} text
   * @returns {number}
   * @private
   */
  _walk(text) {
    let node = 0;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      let edge = this._firstEdge[node];
      while (edge !== -1 && this._edgeChar[edge] !== code) {
        edge = this._edgeNext[edge];
      }
      if (edge === -1) {
        return -1;
      }
      node = this._edgeTo[edge];
    }
    return node;
  }

  /**
   * Iterates child edges of a node. Used by the typo-tolerance traversal.
   *
   * @param {number} node
   * @param {(charCode: number, childNode: number) => void} callback
   */
  forEachChild(node, callback) {
    for (let edge = this._firstEdge[node]; edge !== -1; edge = this._edgeNext[edge]) {
      callback(this._edgeChar[edge], this._edgeTo[edge]);
    }
  }

  /**
   * Iterates the product IDs stored at a prefix node.
   *
   * @param {number} node
   * @param {(productId: string|number) => void} callback
   */
  forEachProductId(node, callback) {
    const end = this._idOffsets[node + 1];
    for (let i = this._idOffsets[node]; i < end; i += 1) {
      callback(this._idData[i]);
    }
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
   * Traverses the compact edge columns for the normalized prefix.
   *
   * @param {string} prefix
   * @returns {{ node: number, normalizedPrefix: string }}
   */
  _findPrefixNode(prefix) {
    this._ensureBuilt();
    const normalizedPrefix = normalizeText(prefix);
    if (!normalizedPrefix) {
      return { node: -1, normalizedPrefix: '' };
    }
    return { node: this._walk(normalizedPrefix), normalizedPrefix };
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
      if (node < 0) {
        return new Set();
      }

      const start = this._idOffsets[node];
      const end = this._idOffsets[node + 1];
      if (start === end) {
        return new Set();
      }

      const nodeIds = new Set();
      for (let i = start; i < end; i += 1) {
        nodeIds.add(this._idData[i]);
      }

      if (intersection === null) {
        intersection = nodeIds;
      } else {
        for (const productId of intersection) {
          if (!nodeIds.has(productId)) {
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
    const { node, normalizedPrefix } = this._findPrefixNode(prefix);
    const queryTokens = tokenize(prefix);
    const isSingleExactToken =
      queryTokens.length === 1 && queryTokens[0] === normalizedPrefix;

    // Fast path: a single word maps to the same node for the full name and the
    // token index, so the stored ID slice is already the exact result set.
    if (isSingleExactToken) {
      if (node < 0) {
        return [];
      }
      const start = this._idOffsets[node];
      const end = this._idOffsets[node + 1];
      const matches = new Array(end - start);
      let count = 0;
      for (let i = start; i < end; i += 1) {
        const product = this.productsById.get(this._idData[i]);
        if (product) {
          matches[count] = product;
          count += 1;
        }
      }
      matches.length = count;
      return matches;
    }

    const matchedIds = new Set();

    if (node >= 0) {
      const end = this._idOffsets[node + 1];
      for (let i = this._idOffsets[node]; i < end; i += 1) {
        matchedIds.add(this._idData[i]);
      }
    }

    for (const productId of this._collectTokenMatches(queryTokens)) {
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
    this._ensureBuilt();

    const matchedIds = traverseTrieWithEditDistance(
      this,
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
    const fullNameStart = node >= 0 ? this._idOffsets[node] : 0;
    const fullNameEnd = node >= 0 ? this._idOffsets[node + 1] : 0;
    const fullNameCount = fullNameEnd - fullNameStart;
    const isSingleExactToken =
      queryTokens.length === 1 && queryTokens[0] === normalizedPrefix;

    const matchedIds = new Set();
    for (let i = fullNameStart; i < fullNameEnd; i += 1) {
      matchedIds.add(this._idData[i]);
    }

    // For multi-word queries that already match from the start of the name,
    // keep the focused result set. Otherwise also allow every query word to
    // match a word inside the name, which makes brand-first products findable
    // by their category (for example "basmati rice"). A single word already
    // points at the same node in both indexes, so that union is redundant.
    if (!isSingleExactToken && (queryTokens.length <= 1 || fullNameCount === 0)) {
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
    this._ensureBuilt();
    return {
      indexedProducts: this.productsById.size,
      totalProducts: this.productsById.size,
      totalNodes: this.nodeCount,
    };
  }

  /**
   * Reports the exact byte size of the compact index columns.
   *
   * Unlike `process.memoryUsage()` deltas, this is deterministic: it counts the
   * typed-array backing stores only, so benchmark memory figures do not depend
   * on when the garbage collector happens to run.
   *
   * @returns {{
   *   bytes: number,
   *   firstEdgeBytes: number,
   *   edgeBytes: number,
   *   idBytes: number,
   *   edgeCount: number,
   *   productIdCount: number,
   *   totalNodes: number
   * }}
   */
  getMemoryUsage() {
    this._ensureBuilt();
    const firstEdgeBytes = this._firstEdge.byteLength;
    const edgeBytes =
      this._edgeChar.byteLength + this._edgeTo.byteLength + this._edgeNext.byteLength;
    const idBytes = this._idOffsets.byteLength + this._idData.byteLength;
    return {
      bytes: firstEdgeBytes + edgeBytes + idBytes,
      firstEdgeBytes,
      edgeBytes,
      idBytes,
      edgeCount: this._edgeChar.length,
      productIdCount: this._idData.length,
      totalNodes: this.nodeCount,
    };
  }
}

module.exports = { Trie };
