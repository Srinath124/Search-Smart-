import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import SearchBar from '../components/SearchBar';
import { fetchCategories, fetchProducts } from '../services/api';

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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="max-w-3xl">
        <SearchBar initialQuery={prefix} />
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-2 border-t border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            {prefix ? `Results for "${prefix}"` : 'Product Catalog'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {pagination.totalItems.toLocaleString()} matching products
            {category !== 'All' ? ` in ${category}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {prefix && (
            <button
              type="button"
              onClick={() => updateParam({ prefix: '' })}
              className="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear "{prefix}" ×
            </button>
          )}

          <select
            value={sort}
            onChange={(e) => updateParam({ sort: e.target.value })}
            aria-label="Sort products"
            className="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-900"
          >
            <option value="default">Sort: Relevance / Default</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating_desc">Highest Rated</option>
            <option value="discount_desc">Biggest Discount</option>
          </select>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => updateParam({ category: 'All' })}
          className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
            category === 'All'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat.name}
            type="button"
            onClick={() => updateParam({ category: cat.name })}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              category === cat.name
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-64 rounded-lg bg-slate-200/70" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-lg border border-slate-200 p-10 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            No matching products found
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Try clearing your search filter or choosing another category.
          </p>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50"
          >
            ← Previous
          </button>
          <span className="px-3 py-1.5 text-xs text-slate-600">
            Page <strong>{pagination.page}</strong> of {pagination.totalPages.toLocaleString()}
          </span>
          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() => updateParam({ page: pagination.page + 1 })}
            className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
