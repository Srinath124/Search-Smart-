const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error) {
        message = errBody.error;
      }
    } catch {
      // Ignore JSON parse failure on non-JSON error responses
    }
    throw new Error(message);
  }
  return response.json();
}

export function getDiscountedPrice(price, discount = 0) {
  if (!discount || discount <= 0) {
    return price;
  }
  return Number((price * (1 - discount / 100)).toFixed(2));
}

export function fetchHealth() {
  return requestJson(`${API_BASE}/health`);
}

export function fetchCategories() {
  return requestJson(`${API_BASE}/categories`);
}

export function fetchProducts(params = {}) {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.category && params.category !== 'All') qs.set('category', params.category);
  if (params.sort) qs.set('sort', params.sort);
  if (params.section) qs.set('section', params.section);
  if (params.prefix) qs.set('prefix', params.prefix);

  return requestJson(`${API_BASE}/products?${qs.toString()}`);
}

export function fetchProductById(id) {
  return requestJson(`${API_BASE}/products/${encodeURIComponent(id)}`);
}

export function recordProductSelection(id) {
  return requestJson(`${API_BASE}/products/${encodeURIComponent(id)}/select`, {
    method: 'POST',
  });
}

export function searchTrie(prefix, limit = 8, signal) {
  const qs = new URLSearchParams({ prefix });
  if (limit) qs.set('limit', String(limit));
  return requestJson(`${API_BASE}/search/trie?${qs.toString()}`, { signal });
}

export function searchLinear(prefix, limit = 8, signal) {
  const qs = new URLSearchParams({ prefix });
  if (limit) qs.set('limit', String(limit));
  return requestJson(`${API_BASE}/search/linear?${qs.toString()}`, { signal });
}

export function fetchBenchmarkReport() {
  return requestJson(`${API_BASE}/benchmark`);
}

export function fetchLiveBenchmarkComparison(refresh = false) {
  const suffix = refresh ? '?refresh=true' : '';
  return requestJson(`${API_BASE}/benchmark/compare${suffix}`);
}
