(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});
  const QUICK_EXAMPLES = ['rice', 'basmati', 'milk', 'diapers', 'shoes', 'pressure cooker'];

  function renderHomePage(mainEl) {
    const { escapeHtml, resolveAssetUrl, formatNumber } = SS.utils;
    const { fetchHealth, fetchCategories, fetchProducts } = SS.api;
    const { createSearchBar, createPerformanceComparisonPanel, renderProductGrid } = SS.components;

    let active = true;
    let currentAlgorithm = 'trie';

    const skeletonsHtml = Array.from({ length: 8 })
      .map(() => `<div class="h-64 rounded-lg bg-slate-200/70"></div>`)
      .join('');

    mainEl.innerHTML = `
      <div class="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-12">
        <section class="max-w-3xl mx-auto pt-4 sm:pt-8 space-y-5">
          <div class="text-center space-y-1.5">
            <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              SmartSearch
            </h1>
            <p class="text-sm text-slate-500">
              Search across
              <span id="home-product-count">110,000</span>
              products using Trie Search or Linear Search
            </p>
          </div>

          <div id="home-searchbar"></div>

          <div class="flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500">
            <span>Try:</span>
            ${QUICK_EXAMPLES.map(
              (term) => `
                <button
                  type="button"
                  data-quick-example="${escapeHtml(term)}"
                  class="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 font-mono text-slate-700 transition-colors"
                >
                  ${escapeHtml(term)}
                </button>
              `
            ).join('')}
          </div>

          <div id="home-perf-panel"></div>
        </section>

        <section class="space-y-4 pt-2 border-t border-slate-200">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="text-lg font-semibold text-slate-900">Shop by aisle</h2>
              <p class="text-xs text-slate-500">
                Pick a simple aisle, then narrow down by department and category
              </p>
            </div>
            <a
              href="#/products"
              class="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
            >
              View all products →
            </a>
          </div>

          <div id="home-categories" class="grid grid-cols-2 lg:grid-cols-4 gap-3 hidden"></div>

          <div id="home-products-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            ${skeletonsHtml}
          </div>
        </section>
      </div>
    `;

    const perfPanel = createPerformanceComparisonPanel(
      document.getElementById('home-perf-panel'),
      {
        activeAlgorithm: currentAlgorithm,
        liveExecutionTimeMs: null,
        isLiveLoading: false,
      }
    );

    const searchBar = createSearchBar(document.getElementById('home-searchbar'), {
      algorithm: currentAlgorithm,
      autoFocus: true,
      onAlgorithmChange(nextAlgo) {
        currentAlgorithm = nextAlgo;
        perfPanel?.updateTelemetry({ activeAlgorithm: nextAlgo });
      },
      onSearchResult(telemetry) {
        perfPanel?.updateTelemetry({
          activeAlgorithm: telemetry.algorithm,
          liveExecutionTimeMs: telemetry.executionTimeMs,
          isLiveLoading: telemetry.isLoading,
        });
      },
    });

    mainEl.querySelectorAll('button[data-quick-example]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const term = btn.getAttribute('data-quick-example');
        searchBar?.setExternalQuery(term);
      });
    });

    Promise.all([
      fetchHealth().catch(() => null),
      fetchCategories().catch(() => ({ aisles: [], departments: [], categories: [] })),
      fetchProducts({ page: 1, limit: 8 }).catch(() => ({ products: [] })),
    ]).then(([healthData, catData, prodData]) => {
      if (!active) return;

      const countEl = document.getElementById('home-product-count');
      if (countEl && healthData?.indexedProducts) {
        countEl.textContent = formatNumber(healthData.indexedProducts);
      }

      const aisles = catData.aisles || [];
      const catEl = document.getElementById('home-categories');
      if (catEl && aisles.length > 0) {
        catEl.classList.remove('hidden');
        catEl.innerHTML = aisles
          .map(
            (entry) => `
              <a
                href="#/products?aisle=${encodeURIComponent(entry.name)}"
                class="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-300 transition-all"
              >
                <img
                  src="${escapeHtml(resolveAssetUrl(entry.image))}"
                  alt=""
                  class="h-9 w-9 rounded-md bg-slate-50 border border-slate-100 shrink-0"
                />
                <span class="min-w-0">
                  <span class="block text-sm font-medium text-slate-900 truncate">
                    ${escapeHtml(entry.name)}
                  </span>
                  <span class="block text-xs text-slate-500">
                    ${formatNumber(entry.count)} products
                  </span>
                </span>
              </a>
            `
          )
          .join('');
      }

      const productsGridEl = document.getElementById('home-products-grid');
      if (productsGridEl) {
        renderProductGrid(productsGridEl, prodData.products || []);
      }
    });

    return () => {
      active = false;
      searchBar?.destroy();
      perfPanel?.destroy();
    };
  }

  SS.pages = SS.pages || {};
  SS.pages.renderHomePage = renderHomePage;
})(window);
