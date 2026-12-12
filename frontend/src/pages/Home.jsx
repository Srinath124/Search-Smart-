import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SearchBar from '../components/SearchBar';
import PerformanceComparisonPanel from '../components/PerformanceComparisonPanel';
import ProductCard from '../components/ProductCard';
import { fetchCategories, fetchHealth, fetchProducts } from '../services/api';

const QUICK_EXAMPLES = ['app', 'sam', 'appleiphone', 'sumsung', 'dell'];

export default function Home() {
  const [health, setHealth] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [algorithm, setAlgorithm] = useState('trie');
  const [exampleQuery, setExampleQuery] = useState(undefined);
  const [liveTelemetry, setLiveTelemetry] = useState({
    executionTimeMs: null,
    isLoading: false,
  });

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchHealth().catch(() => null),
      fetchCategories().catch(() => ({ categories: [] })),
      fetchProducts({ page: 1, limit: 8 }).catch(() => ({ products: [] })),
    ]).then(([healthData, catData, prodData]) => {
      if (!active) return;
      setHealth(healthData);
      setCategories(catData.categories || []);
      setProducts(prodData.products || []);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Centered Minimal Search Workspace */}
      <section className="max-w-3xl mx-auto pt-4 sm:pt-8 space-y-5">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            SmartSearch
          </h1>
          <p className="text-sm text-slate-500">
            Search across{' '}
            {health?.indexedProducts ? health.indexedProducts.toLocaleString() : '12,000'}{' '}
            products using Trie Search or Linear Search
          </p>
        </div>

        <SearchBar
          externalQuery={exampleQuery}
          algorithm={algorithm}
          onAlgorithmChange={setAlgorithm}
          onSearchResult={(telemetry) =>
            setLiveTelemetry({
              executionTimeMs: telemetry.executionTimeMs,
              isLoading: telemetry.isLoading,
            })
          }
          autoFocus
        />

        <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500">
          <span>Try:</span>
          {QUICK_EXAMPLES.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setExampleQuery(term)}
              className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 font-mono text-slate-700 transition-colors"
            >
              {term}
            </button>
          ))}
        </div>

        <PerformanceComparisonPanel
          activeAlgorithm={algorithm}
          liveExecutionTimeMs={liveTelemetry.executionTimeMs}
          isLiveLoading={liveTelemetry.isLoading}
        />
      </section>

      {/* Simple Category Links & Compact Product Catalog Preview */}
      <section className="space-y-4 pt-2 border-t border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Product Catalog</h2>
            <p className="text-xs text-slate-500">
              Browse by department or search above for instant autocomplete
            </p>
          </div>
          <Link
            to="/products"
            className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
          >
            View all products →
          </Link>
        </div>

        {categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <Link
                key={cat.name}
                to={`/products?category=${encodeURIComponent(cat.name)}`}
                className="px-3 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-xs text-slate-700 transition-colors"
              >
                {cat.name}{' '}
                <span className="text-slate-400">({cat.count.toLocaleString()})</span>
              </Link>
            ))}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="h-64 rounded-lg bg-slate-200/70" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
