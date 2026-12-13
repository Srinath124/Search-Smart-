# SearchSmart

An interactive e-commerce search engine built to compare **Trie (Prefix Tree) Search** against **Linear Search** in real time—complete with instant autocomplete, typo recovery, popularity ranking, and live performance benchmarks.

## What Makes It Interesting

Most store demos hardcode a handful of items where any search feels fast. SearchSmart runs on a **20,000-product catalog** (1,278 categories across groceries, personal care, health, home, tech, fashion, tools, and pet supplies) so you can actually **see and measure** how Linear Search slows down as the catalog grows while Trie Search stays sub-millisecond.

- **Live Algorithm Switcher**: Flip between **Trie Search** and **Linear Search** right inside the search bar and watch the server execution time change on every keystroke.
- **Smart Query Matching**: Handles missing spaces (`appleiphone` → *Apple iPhone*), words inside names (`basmati rice`, `running shoes`), and single-character typos (`sumsung` → *Did you mean "Samsung"?*).
- **Click-Driven Ranking**: Selecting a product boosts its rank in future searches (keystrokes alone never skew results).
- **Clean Storefront & Cart**: Browse by **8 shopping aisles**, filter by department and category, sort results, view product details, and manage a persistent shopping cart.
- **No Frontend Build Tools**: Built with plain HTML, CSS, and Vanilla JavaScript—no React, no bundler, and no frontend dependencies.

---

## How the Search & Benchmarks Work

### Search Techniques
- **Trie Search (Prefix Tree)**: At startup, every product name—along with each individual word inside it—is indexed character-by-character into a tree. When you type, the server walks only the characters of your query instead of scanning the entire catalog, keeping lookups under **0.2 ms**.
- **Linear Search (Baseline)**: Scans every product in the catalog on every query using the exact same matching rules, giving an honest apples-to-apples speed comparison.
- **Typo Tolerance**: When an exact prefix returns no results (for queries of 4+ characters), both engines fall back to a bounded 1-edit distance check so small spelling mistakes still surface the right products.

### Benchmarking
The built-in benchmark suite warms up the JavaScript engine, verifies that both algorithms return the exact same matching IDs, and times repeated runs using Node's high-resolution monotonic timer—measuring lookup speed separately from ranking and typo-correction overhead. The deployed catalog is 20,000 products; the larger rows below come from the offline suite, which generates extra products in memory and never ships them to disk.

| Catalog Size | Linear Search Avg | Trie Search Avg | Trie Index | Speedup |
| ---: | ---: | ---: | ---: | ---: |
| 1,000 products | 1.11 ms | 0.001 ms | 0.7 MB | **746× faster** |
| 10,000 products | 11.76 ms | 0.003 ms | 5.2 MB | **3,434× faster** |
| 20,000 products (deployed) | 24.95 ms | 0.008 ms | 9.4 MB | **3,238× faster** |
| 50,000 products | 63.82 ms | 0.022 ms | 20.0 MB | **2,941× faster** |
| 100,000 products | 135.61 ms | 0.056 ms | 35.3 MB | **2,402× faster** |

The **Trie Index** column is the exact size of the compact index's typed-array columns, so it does not fluctuate with garbage-collection timing.

You can also trigger a live paired comparison directly on the **Home** or **Benchmark** page at any time.

---

## Run Locally

```bash
cd SearchSmart/backend
npm install
npm start
```

Then open **http://localhost:5000** in your browser.

To re-run the benchmark suite or tests:

```bash
npm run benchmark
npm test
```

## Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Node.js, Express (serves both the REST API and static frontend)
- **Catalog Storage**: Gzip-compressed JSON (~0.64 MB on disk, unpacked in memory at startup)
- **Search Index**: Flat typed-array Trie with no per-node Map or Set objects. The index itself is ~9.4 MB for the 20,000-product catalog, and the whole process idles around 30 MB of live heap
