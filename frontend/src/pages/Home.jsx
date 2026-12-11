import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { fetchCategories, fetchHealth, fetchProducts } from '../services/api';

const QUICK_PREFIXES = ['app', 'apple mac', 'sam', 'samsung', 'dell', 'hp', 'sony'];

export default function Home() {
  const [health, setHealth] = useState(null);
  const [categories, setCategories] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [trending, setTrending] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchHealth().catch(() => null),
      fetchCategories().catch(() => ({ categories: [] })),
      fetchProducts({ section: 'featured', limit: 8 }).catch(() => ({ products: [] })),
      fetchProducts({ section: 'trending', limit: 8 }).catch(() => ({ products: [] })),
      fetchProducts({ section: 'recent', limit: 8 }).catch(() => ({ products: [] })),
    ]).then(([healthData, catData, featData, trendData, recData]) => {
      if (!active) return;
      setHealth(healthData);
      setCategories(catData.categories || []);
      setFeatured(featData.products || []);
      setTrending(trendData.products || []);
      setRecent(recData.products || []);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-800/80 border border-indigo-600/60 text-xs font-semibold text-amber-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Powered by Custom JavaScript Prefix Tree (Trie)
            </span>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
              Instant Product Discovery Across{' '}
              <span className="text-amber-400">
                {health?.indexedProducts ? health.indexedProducts.toLocaleString() : '12,000'}+
              </span>{' '}
              Items
            </h1>

            <p className="text-indigo-100 text-base sm:text-lg max-w-2xl">
              SearchSmart replaces slow linear catalog scanning with a manually engineered
              Trie (Prefix Tree) delivering sub-millisecond real-time autocomplete.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/products"
                className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition-colors shadow"
              >
                Explore Full Catalog
              </Link>
              <Link
                to="/performance"
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm transition-colors"
              >
                View Trie vs Linear Benchmark →
              </Link>
            </div>

            <div className="pt-2">
              <div className="text-xs font-medium text-indigo-300 mb-2">
                Try instant prefix searches:
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_PREFIXES.map((prefix) => (
                  <button
                    key={prefix}
                    type="button"
                    onClick={() => navigate(`/products?prefix=${encodeURIComponent(prefix)}`)}
                    className="px-3 py-1 rounded-lg bg-indigo-900/90 hover:bg-indigo-700 border border-indigo-700 text-xs font-mono text-indigo-100 transition-colors"
                  >
                    "{prefix}"
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Index Summary Card */}
          <div className="lg:col-span-5">
            <div className="bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Live Search Engine Telemetry
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                  Index Active
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-950/50 rounded-xl p-3.5 border border-white/10">
                  <div className="text-xs text-indigo-200">Products Indexed</div>
                  <div className="text-2xl font-black text-white mt-1">
                    {health?.indexedProducts ? health.indexedProducts.toLocaleString() : '—'}
                  </div>
                </div>
                <div className="bg-slate-950/50 rounded-xl p-3.5 border border-white/10">
                  <div className="text-xs text-indigo-200">Trie Build Time</div>
                  <div className="text-2xl font-black text-amber-400 mt-1">
                    {health?.trieBuildTimeMs !== undefined ? `${health.trieBuildTimeMs} ms` : '—'}
                  </div>
                </div>
                <div className="bg-slate-950/50 rounded-xl p-3.5 border border-white/10">
                  <div className="text-xs text-indigo-200">Trie Nodes</div>
                  <div className="text-xl font-bold text-white mt-1">
                    {health?.trieNodes ? health.trieNodes.toLocaleString() : '—'}
                  </div>
                </div>
                <div className="bg-slate-950/50 rounded-xl p-3.5 border border-white/10">
                  <div className="text-xs text-indigo-200">Lookup Complexity</div>
                  <div className="text-xl font-bold text-emerald-300 font-mono mt-1">
                    O(P + K)
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Promotional Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-orange-300 text-slate-950 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider bg-slate-950 text-amber-300 px-2.5 py-1 rounded-md">
              Smart Tech & Lifestyle Deals
            </span>
            <h2 className="text-xl sm:text-2xl font-black mt-2">
              Up to 30% Off Flagship Smartphones, Laptops & Audio Gear
            </h2>
            <p className="text-sm text-slate-800 mt-1">
              Browse 7 curated departments or type in the search bar above to see Trie prefix matching live.
            </p>
          </div>
          <Link
            to="/products?sort=discount_desc"
            className="shrink-0 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
          >
            Shop Top Discounts
          </Link>
        </div>
      </section>

      {/* Popular Categories */}
      <section id="categories" className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-900">Popular Categories</h2>
            <p className="text-sm text-slate-500 mt-1">
              Explore every department in the SearchSmart catalog
            </p>
          </div>
          <Link to="/products" className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
            View all →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.name}
              to={`/products?category=${encodeURIComponent(cat.name)}`}
              className="bg-white rounded-2xl border border-slate-200 p-4 text-center hover:border-indigo-400 hover:shadow-md transition-all group"
            >
              <img
                src={cat.image}
                alt={cat.name}
                className="w-16 h-14 mx-auto object-contain group-hover:scale-105 transition-transform"
              />
              <div className="mt-3 text-sm font-bold text-slate-900">{cat.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {cat.count.toLocaleString()} items
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <ProductSection
        title="Featured Products"
        subtitle="Top flagship releases and customer favorites"
        viewAllTo="/products"
        products={featured}
        loading={loading}
      />

      {/* Trending Products */}
      <ProductSection
        title="Trending Products"
        subtitle="Highest-rated products with strong demand"
        viewAllTo="/products?sort=rating_desc"
        products={trending}
        loading={loading}
      />

      {/* Recently Added Products */}
      <ProductSection
        title="Recently Added Products"
        subtitle="Latest additions indexed into the SearchSmart Trie"
        viewAllTo="/products"
        products={recent}
        loading={loading}
      />
    </div>
  );
}

function ProductSection({ title, subtitle, viewAllTo, products, loading }) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6">
      <div className="flex items-end justify-between mb-6">
        <div>
          <h2 className="text-2xl font-black text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
        </div>
        <Link to={viewAllTo} className="text-sm font-semibold text-indigo-600 hover:text-indigo-700">
          See more →
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-80 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
