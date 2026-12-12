# SearchSmart

An interactive e-commerce search engine built to compare **Trie (Prefix Tree) Search** against **Linear Search** in real time—complete with instant autocomplete, typo recovery, popularity ranking, and live performance benchmarks.

## What Makes It Interesting

Most store demos hardcode a handful of items where any search feels fast. SearchSmart runs on a **100k+ product catalog** (spanning electronics, smartphones, laptops, fashion, books, groceries, and home essentials) so you can actually **see and measure** how Linear Search slows down as the catalog grows while Trie Search stays sub-millisecond.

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
The built-in benchmark suite warms up the JavaScript engine, verifies that both algorithms return the exact same matching IDs, and times repeated runs using Node's high-resolution monotonic timer—measuring lookup speed separately from ranking and typo-correction overhead:

| Catalog Size | Linear Search Avg | Trie Search Avg | Speedup |
| ---: | ---: | ---: | ---: |
| 1,000 products | 1.02 ms | 0.002 ms | **540× faster** |
| 10,000 products | 10.45 ms | 0.008 ms | **1,327× faster** |
| 50,000 products | 51.68 ms | 0.068 ms | **759× faster** |
| 100,000 products | 105.21 ms | 0.158 ms | **667× faster** |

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
- **Catalog Storage**: Gzip-compressed JSON (~3.5 MB on disk, unpacked in memory at startup)
