(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  const API_BASE =
    global.location.protocol === 'file:' ||
    (global.location.hostname &&
      global.location.port !== '5000' &&
      !global.location.pathname.startsWith('/api'))
      ? 'http://localhost:5000/api'
      : '/api';

  async function requestJson(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const errBody = await response.json();
        if (errBody && errBody.error) {
          message = errBody.error;
        }
      } catch {
        // Ignore JSON parse failure on non-JSON error responses
      }
      throw new Error(message);
    }
    return response.json();
  }

  function getDiscountedPrice(price, discount = 0) {
    if (!discount || discount <= 0) {
      return price;
    }
    return Number((price * (1 - discount / 100)).toFixed(2));
  }

  function fetchHealth() {
    return requestJson(`${API_BASE}/health`);
  }

  function fetchCategories() {
    return requestJson(`${API_BASE}/categories`);
  }

  function fetchProducts(params = {}) {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.department && params.department !== 'All') qs.set('department', params.department);
    if (params.aisle && params.aisle !== 'All') qs.set('aisle', params.aisle);
    if (params.sort) qs.set('sort', params.sort);
    if (params.prefix) qs.set('prefix', params.prefix);

    return requestJson(`${API_BASE}/products?${qs.toString()}`);
  }

  function fetchProductById(id) {
    return requestJson(`${API_BASE}/products/${encodeURIComponent(id)}`);
  }

  function recordProductSelection(id) {
    return requestJson(`${API_BASE}/products/${encodeURIComponent(id)}/select`, {
      method: 'POST',
    });
  }

  function searchTrie(prefix, limit = 8, signal) {
    const qs = new URLSearchParams({ prefix });
    if (limit) qs.set('limit', String(limit));
    return requestJson(`${API_BASE}/search/trie?${qs.toString()}`, { signal });
  }

  function searchLinear(prefix, limit = 8, signal) {
    const qs = new URLSearchParams({ prefix });
    if (limit) qs.set('limit', String(limit));
    return requestJson(`${API_BASE}/search/linear?${qs.toString()}`, { signal });
  }

  function fetchBenchmarkReport() {
    return requestJson(`${API_BASE}/benchmark`);
  }

  function fetchLiveBenchmarkComparison(refresh = false) {
    const suffix = refresh ? '?refresh=true' : '';
    return requestJson(`${API_BASE}/benchmark/compare${suffix}`);
  }

  SS.api = {
    getDiscountedPrice,
    fetchHealth,
    fetchCategories,
    fetchProducts,
    fetchProductById,
    recordProductSelection,
    searchTrie,
    searchLinear,
    fetchBenchmarkReport,
    fetchLiveBenchmarkComparison,
  };
})(window);
