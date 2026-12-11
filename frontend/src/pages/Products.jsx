import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import {
  fetchCategories,
  fetchProducts,
  searchLinear,
  searchTrie,
} from '../services/api';

export default function Products() {
  const [searchParams, setSearchParams] = useSearchParams();
  const category = searchParams.get('category') || 'All';
  const sort = searchParams.get('sort') || 'default';
  const prefix = searchParams.get('prefix') || '';
  const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 24,
    totalItems: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [comparison, setComparison] = useState(null);

  useEffect(() => {
    fetchCategories()
      .then((data) => setCategories(data.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetchProducts({ page, limit: 24, category, sort, prefix })
      .then((data) => {
        if (!active) return;
        setProducts(data.products || []);
        setPagination(
          data.pagination || { page: 1, limit: 24, totalItems: 0, totalPages: 1 }
        );
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, category, sort, prefix]);

  // When a prefix query is active, also fetch live Trie vs Linear timings for educational comparison
  useEffect(() => {
    let active = true;
    if (!prefix.trim()) {
      setComparison(null);
      return undefined;
    }

    Promise.all([searchTrie(prefix, 10), searchLinear(prefix, 10)])
      .then(([trieRes, linearRes]) => {
        if (!active) return;
        setComparison({
          trieMs: trieRes.executionTimeMs,
          linearMs: linearRes.executionTimeMs,
          totalMatches: trieRes.totalMatches,
        });
      })
      .catch(() => {
        if (active) setComparison(null);
      });

    return () => {
      active = false;
    };
  }, [prefix]);

  const updateParam = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (!val || val === 'All' || val === 'default') {
        next.delete(key);
      } else {
        next.set(key, String(val));
      }
    });
    if (!('page' in updates)) {
      next.delete('page');
    }
    setSearchParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
            {prefix ? `Search Results for "${prefix}"` : 'Product Catalog'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Showing {pagination.totalItems.toLocaleString()} matching products
            {category !== 'All' ? ` in ${category}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {prefix && (
            <button
              type="button"
              onClick={() => updateParam({ prefix: '' })}
              className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
            >
              Clear Search "{prefix}" ×
            </button>
          )}

          <select
            value={sort}
            onChange={(e) => updateParam({ sort: e.target.value })}
            aria-label="Sort products"
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-sm font-medium text-slate-700 focus:outline-none focus:border-indigo-500"
          >
            <option value="default">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating_desc">Highest Rated</option>
            <option value="discount_desc">Biggest Discount</option>
          </select>
        </div>
      </div>

      {/* Live Trie vs Linear Banner when searching by prefix */}
      {comparison && (
        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-indigo-950">
            <span className="font-bold">Live Query Comparison:</span> Found{' '}
            <strong>{comparison.totalMatches.toLocaleString()}</strong> matches using both algorithms.
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
              Trie: {comparison.trieMs} ms
            </span>
            <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-800 font-bold">
              Linear: {comparison.linearMs} ms
            </span>
          </div>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => updateParam({ category: 'All' })}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            category === 'All'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.name}
            type="button"
            onClick={() => updateParam({ category: cat.name })}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              category === cat.name
                ? 'bg-indigo-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-80 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <h2 className="text-lg font-bold text-slate-900">No matching products found</h2>
          <p className="text-sm text-slate-500 mt-1">
            Try clearing your prefix filter or choosing another category.
          </p>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="mt-4 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="pt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => updateParam({ page: pagination.page - 1 })}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
          >
            ← Previous
          </button>
          <span className="px-4 py-2 text-sm font-medium text-slate-600">
            Page <strong>{pagination.page}</strong> of {pagination.totalPages.toLocaleString()}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => updateParam({ page: pagination.page + 1 })}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
