# SearchSmart — Intelligent Trie-Powered E-Commerce Search Engine

SearchSmart is a full-stack e-commerce web application built to demonstrate and empirically benchmark **Trie (Prefix Tree)** autocomplete against a **Linear Search** baseline across large product catalogs.

The catalog uses three simple levels: 8 shopping aisles, 37 departments, and 1,278 searchable categories. The home page shows the aisles, and the products page narrows from aisle to department to category instead of showing a flat wall of categories.

---

## 1. Architecture Overview

```text
SearchSmart/
├── backend/
│   ├── algorithms/
│   │   ├── normalize.js          # Shared normalization and word tokenization
│   │   ├── ranking.js            # Frequency-first ranking and frequency attachment
│   │   ├── typoTolerance.js      # Edit-distance helpers shared by both search paths
│   │   ├── Trie.js               # Manual Trie & TrieNode implementation (ES6 Map + Set)
│   │   └── linearSearch.js       # Independent naive O(N * L) linear prefix search
│   ├── controllers/
│   │   ├── benchmarkController.js
│   │   ├── productController.js
│   │   └── searchController.js
│   ├── data/
│   │   ├── products.json.gz      # 110,000 products, 1,278 categories (gzip, ~3.5 MB)
│   │   └── benchmark-results.json
│   ├── routes/
│   │   ├── benchmarkRoutes.js
│   │   ├── productRoutes.js
│   │   └── searchRoutes.js
│   ├── scripts/
│   │   └── generateDataset.js    # Deterministic 110,000-product catalog generator
│   ├── services/
│   │   └── catalogService.js     # Startup Trie indexing & O(1) product ID map
│   ├── tests/
│   │   ├── search.test.js        # Trie insertion, search, and equivalence tests
│   │   └── api.test.js           # REST API integration tests
│   ├── app.js
│   ├── benchmark.js              # High-resolution benchmark suite (hrtime.bigint)
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── css/
│   │   └── styles.css            # Standalone CSS (zero build step / no node_modules)
│   ├── images/categories/        # Local SVG category illustrations
│   ├── js/
│   │   ├── components/
│   │   │   ├── performancePanel.js
│   │   │   ├── productCard.js
│   │   │   └── searchBar.js
│   │   ├── pages/
│   │   │   ├── home.js
│   │   │   ├── performance.js    # Search Performance dashboard & live comparator
│   │   │   ├── productDetails.js
│   │   │   └── products.js
│   │   ├── api.js
│   │   ├── cart.js
│   │   ├── main.js
│   │   ├── router.js
│   │   └── utils.js
│   └── index.html
│
└── README.md
```

---

## 2. Trie Data Structure & Complexity

### `TrieNode` Design (`backend/algorithms/Trie.js`)

Each `TrieNode` stores:
- `children`: an ES6 `Map<string, TrieNode>` keyed by character rather than a fixed 26-letter array so product names containing digits (`15`, `S24`), spaces, hyphens (`WH-1000XM5`), and punctuation (`55"`) are indexed cleanly.
- `productIds`: a `Set<string|number>` storing only unique product IDs matching that prefix (instead of duplicating full product objects at every node).
- `isEndOfWord`: boolean marker for complete product names.

### Operations

1. **Normalization (`normalizeText`)**: Trims leading/trailing spaces, removes internal whitespace, and lowercases strings identically across both Trie and Linear Search. Product names and queries are also split into word tokens with `tokenize`.
2. **Insertion (`insert(product)`)**: Walks each character of `normalizeText(product.name)` in `O(L)` time (`L` = name length), creating child nodes on demand and adding `product.id` to `node.productIds`. Each word of the name is indexed the same way, so brand-first names such as `India Gate Basmati Rice` match `basmati` and `rice`.
3. **Prefix Search (`searchPrefix(prefix)`)**: Traverses `P` characters from the root in `O(P)` time to locate the prefix node, then maps the `K` stored product IDs from `productsById` in `O(K)` time. Multi-word queries also intersect the per-word prefix sets. Total lookup cost: **`O(P + K)`**.
4. **Linear Search (`linearPrefixSearch(products, prefix)`)**: Scans all `N` products on every query, normalizes each name, and checks the compact `startsWith(normalizedPrefix)` match plus the same per-word prefix rule in **`O(N × L)`** worst-case time.
5. **Memory Tradeoff**: The Trie requires extra memory for character nodes and ID sets (`173,068` nodes at `10,000` products; `199,896` nodes at `12,000` products) in exchange for constant-depth prefix traversal independent of catalog size `N`.

---

## 3. Measured Benchmark Results (`backend/benchmark.js`)

Executed on **Node v24.18.0 (`win32 x64`)** using `process.hrtime.bigint()` with warm-up iterations and equivalence assertions verified before timing. Prefixes tested: `a`, `ap`, `app`, `apple`, `sam`, `samsung`, `iph`, `dell`.

### Dataset Scaling Summary

| Products (`N`) | Trie Build (ms) | Trie Nodes | Avg Linear (ms) | Avg Trie (ms) | Speedup |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 41.797 | 26,769 | 0.80521 | 0.00221 | **364.80×** |
| 5,000 | 44.977 | 98,916 | 3.63197 | 0.00368 | **987.05×** |
| 10,000 | 206.356 | 173,068 | 9.83053 | 0.01103 | **891.25×** |
| 20,000 | 626.567 | 298,179 | 20.62066 | 0.03155 | **653.51×** |
| 50,000 | 1694.789 | 605,652 | 42.59188 | 0.09716 | **438.38×** |

### Per-Prefix Breakdown (10,000 Products)

| Prefix | Matches (`K`) | Linear Avg (ms) | Trie Avg (ms) | Speedup |
| :--- | ---: | ---: | ---: | ---: |
| `"a"` | 1,094 | 10.89522 | 0.02578 | 422.62× |
| `"ap"` | 423 | 8.93673 | 0.00709 | 1,260.11× |
| `"app"` | 423 | 8.52016 | 0.00650 | 1,311.60× |
| `"apple"` | 423 | 10.33880 | 0.01333 | 775.49× |
| `"sam"` | 654 | 6.49401 | 0.02044 | 317.71× |
| `"samsung"` | 654 | 7.77262 | 0.01198 | 648.69× |
| `"iph"` | 0 | 14.53921 | 0.00011 | 129,814.39× |
| `"dell"` | 177 | 11.14752 | 0.00301 | 3,708.42× |

---

## 4. Running the Project

### Backend

```bash
cd SearchSmart/backend
npm install
npm run generate-data   # Rebuilds backend/data/products.json.gz with 110,000 products
npm run benchmark       # Runs 1k..100k benchmark and writes data/benchmark-results.json
npm test                # Runs unit & API integration tests
npm start               # Starts Express API on http://localhost:5000
```

The catalog is stored gzip-compressed in `backend/data/products.json.gz` (about 3.5 MB instead of 35 MB). The server unpacks it once at startup, so the in-memory catalog is exactly the same and search processing is unchanged.

### Frontend (Static HTML / CSS / Vanilla JS — No `node_modules`)

Once the backend is running, open **http://localhost:5000** directly in your browser (Express serves the static `frontend/` files alongside `/api`), or open `frontend/index.html` with any static file server (e.g., VS Code Live Server or `python -m http.server`).

### REST API Endpoints

- `GET /api/health` — Backend status & live Trie index telemetry
- `GET /api/products?page=1&limit=24&aisle=All&department=All&category=All&sort=default&prefix=` — Paginated catalog & filtering
- `GET /api/products/:id` — Single product details
- `GET /api/categories` — 8 shopping aisles, 37 departments, and all 1,278 categories with counts
- `GET /api/search/trie?prefix=app&limit=8` — Trie prefix search with live execution time
- `GET /api/search/linear?prefix=app&limit=8` — Linear prefix search with live execution time
- `GET /api/benchmark` — Real benchmark report generated by `backend/benchmark.js`
