(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  function renderProductsPage(mainEl, loc) {
    const { escapeHtml, formatNumber } = SS.utils;
    const { fetchCategories, fetchProducts } = SS.api;
    const { createSearchBar, renderProductGrid } = SS.components;

    const searchParams = loc.searchParams;
    const category = searchParams.get('category') || 'All';
    const department = searchParams.get('department') || 'All';
    const aisle = searchParams.get('aisle') || 'All';
    const sort = searchParams.get('sort') || 'default';
    const prefix = searchParams.get('prefix') || '';
    const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);

    let active = true;
    let aisles = [];
    let departments = [];
    let categories = [];

    const skeletonsHtml = Array.from({ length: 8 })
      .map(() => `<div class="h-64 rounded-lg bg-slate-200/70"></div>`)
      .join('');

    mainEl.innerHTML = `
      <div class="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div class="max-w-3xl" id="products-searchbar"></div>

        <div class="flex flex-col md:flex-row md:items-end justify-between gap-4 pt-2 border-t border-slate-200">
          <div>
            <h1 class="text-xl sm:text-2xl font-bold text-slate-900">
              ${
                prefix
                  ? `Results for "${escapeHtml(prefix)}"`
                  : category !== 'All'
                    ? escapeHtml(category)
                    : department !== 'All'
                      ? escapeHtml(department)
                      : aisle !== 'All'
                        ? escapeHtml(aisle)
                        : 'Product Catalog'
              }
            </h1>
            <p id="products-count-subtitle" class="text-xs text-slate-500 mt-1">
              0 matching products${
                category !== 'All'
                  ? ` in ${escapeHtml(category)}`
                  : department !== 'All'
                    ? ` in ${escapeHtml(department)}`
                    : aisle !== 'All'
                      ? ` in ${escapeHtml(aisle)}`
                      : ''
              }
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${
              prefix
                ? `
                  <button
                    type="button"
                    id="clear-prefix-btn"
                    class="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Clear "${escapeHtml(prefix)}" ×
                  </button>
                `
                : ''
            }

            <select
              id="products-sort-select"
              aria-label="Sort products"
              class="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-900"
            >
              <option value="default">Sort: Relevance / Default</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating_desc">Highest Rated</option>
              <option value="discount_desc">Biggest Discount</option>
            </select>
          </div>
        </div>

        <div id="products-category-pills" class="flex flex-wrap gap-1.5"></div>

        <div class="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <label class="text-xs font-medium text-slate-600" for="products-department-select">
            Department
          </label>
          <select
            id="products-department-select"
            class="w-full sm:w-44 px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-900"
          ></select>

          <label class="text-xs font-medium text-slate-600 ml-2" for="products-category-select">
            Category
          </label>
          <select
            id="products-category-select"
            class="w-full sm:w-44 px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none focus:border-slate-900 disabled:bg-slate-300 disabled:opacity-50"
            disabled
          ></select>
        </div>

        <div id="products-content">
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            ${skeletonsHtml}
          </div>
        </div>

        <div id="products-pagination"></div>
      </div>
    `;

    const searchBar = createSearchBar(document.getElementById('products-searchbar'), {
      initialQuery: prefix,
    });

    const sortSelect = document.getElementById('products-sort-select');
    if (sortSelect) {
      sortSelect.value = sort;
      sortSelect.addEventListener('change', (event) => {
        updateParam({ sort: event.target.value });
      });
    }

    document.getElementById('clear-prefix-btn')?.addEventListener('click', () => {
      updateParam({ prefix: '' });
    });

    function updateParam(updates) {
      const next = new URLSearchParams(searchParams.toString());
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
      const qs = next.toString();
      SS.router.navigate(`/products${qs ? `?${qs}` : ''}`);
    }

    function currentDepartment() {
      if (department !== 'All') {
        return department;
      }
      if (category !== 'All') {
        const match = categories.find((entry) => entry.name === category);
        return match ? match.department : 'All';
      }
      return 'All';
    }

    function renderAislePills() {
      const pillsEl = document.getElementById('products-category-pills');
      if (!pillsEl) return;

      const pills = [
        { name: 'All', count: null },
        ...aisles.map((entry) => ({ name: entry.name, count: entry.count })),
      ];

      pillsEl.innerHTML = pills
        .map((entry) => {
          const isActive = aisle === entry.name;
          return `
            <button
              type="button"
              data-aisle-pill="${escapeHtml(entry.name)}"
              class="px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }"
            >
              ${entry.name === 'All' ? 'All Aisles' : escapeHtml(entry.name)}
              ${
                entry.count !== null
                  ? `<span class="${isActive ? 'text-slate-300' : 'text-slate-400'}">(${formatNumber(
                      entry.count
                    )})</span>`
                  : ''
              }
            </button>
          `;
        })
        .join('');

      pillsEl.onclick = (event) => {
        const btn = event.target.closest('button[data-aisle-pill]');
        if (!btn) return;
        updateParam({ aisle: btn.getAttribute('data-aisle-pill'), department: '', category: '' });
      };
    }

    function renderTaxonomySelects() {
      const deptSelect = document.getElementById('products-department-select');
      const catSelect = document.getElementById('products-category-select');
      if (!deptSelect || !catSelect) return;

      const effectiveDepartment = currentDepartment();
      const departmentChoices = departments.filter(
        (entry) => aisle === 'All' || entry.aisle === aisle || entry.name === effectiveDepartment
      );

      deptSelect.innerHTML = [
        `<option value="All">All departments</option>`,
        ...departmentChoices.map(
          (entry) =>
            `<option value="${escapeHtml(entry.name)}">${escapeHtml(entry.name)} (${formatNumber(
              entry.count
            )})</option>`
        ),
      ].join('');
      deptSelect.value =
        effectiveDepartment !== 'All' &&
        departmentChoices.some((entry) => entry.name === effectiveDepartment)
          ? effectiveDepartment
          : 'All';

      const categoryChoices =
        effectiveDepartment === 'All'
          ? []
          : categories.filter((entry) => entry.department === effectiveDepartment);

      catSelect.disabled = categoryChoices.length === 0;
      catSelect.innerHTML = [
        `<option value="All">${
          effectiveDepartment === 'All' ? 'Choose a department first' : 'All categories'
        }</option>`,
        ...categoryChoices.map(
          (entry) =>
            `<option value="${escapeHtml(entry.name)}">${escapeHtml(entry.name)} (${formatNumber(
              entry.count
            )})</option>`
        ),
      ].join('');
      catSelect.value =
        category !== 'All' && categoryChoices.some((entry) => entry.name === category)
          ? category
          : 'All';

      deptSelect.onchange = (event) => {
        updateParam({ department: event.target.value, category: '' });
      };

      catSelect.onchange = (event) => {
        updateParam({ category: event.target.value });
      };
    }

    renderAislePills();
    renderTaxonomySelects();

    fetchCategories()
      .then((data) => {
        if (!active) return;
        aisles = data.aisles || [];
        departments = data.departments || [];
        categories = data.categories || [];
        renderAislePills();
        renderTaxonomySelects();
      })
      .catch(() => {});

    fetchProducts({ page, limit: 24, category, department, aisle, sort, prefix })
      .then((data) => {
        if (!active) return;
        const products = data.products || [];
        const pagination = data.pagination || {
          page: 1,
          limit: 24,
          totalItems: 0,
          totalPages: 1,
        };

        const subtitleEl = document.getElementById('products-count-subtitle');
        if (subtitleEl) {
          const activeFilter =
            category !== 'All'
              ? category
              : department !== 'All'
                ? department
                : aisle !== 'All'
                  ? aisle
                  : '';
          subtitleEl.textContent = `${formatNumber(pagination.totalItems)} matching products${
            activeFilter ? ` in ${activeFilter}` : ''
          }`;
        }

        const contentEl = document.getElementById('products-content');
        if (contentEl) {
          if (products.length === 0) {
            contentEl.innerHTML = `
              <div class="bg-white rounded-lg border border-slate-200 p-10 text-center">
                <h2 class="text-base font-semibold text-slate-900">
                  No matching products found
                </h2>
                <p class="text-xs text-slate-500 mt-1">
                  Try clearing your search filter or choosing another category.
                </p>
                <button
                  type="button"
                  id="reset-filters-btn"
                  class="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-md hover:bg-slate-800"
                >
                  Reset Filters
                </button>
              </div>
            `;
            document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
              SS.router.navigate('/products');
            });
          } else {
            const gridEl = document.createElement('div');
            contentEl.innerHTML = '';
            contentEl.appendChild(gridEl);
            renderProductGrid(gridEl, products);
          }
        }

        const paginationEl = document.getElementById('products-pagination');
        if (paginationEl) {
          if (pagination.totalPages > 1) {
            paginationEl.innerHTML = `
              <div class="pt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  id="prev-page-btn"
                  ${pagination.page <= 1 ? 'disabled' : ''}
                  class="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  ← Previous
                </button>
                <span class="px-3 py-1.5 text-xs text-slate-600">
                  Page <strong>${pagination.page}</strong> of ${formatNumber(pagination.totalPages)}
                </span>
                <button
                  type="button"
                  id="next-page-btn"
                  ${pagination.page >= pagination.totalPages ? 'disabled' : ''}
                  class="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 disabled:opacity-40 hover:bg-slate-50"
                >
                  Next →
                </button>
              </div>
            `;
            document.getElementById('prev-page-btn')?.addEventListener('click', () => {
              updateParam({ page: pagination.page - 1 });
            });
            document.getElementById('next-page-btn')?.addEventListener('click', () => {
              updateParam({ page: pagination.page + 1 });
            });
          } else {
            paginationEl.innerHTML = '';
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        const contentEl = document.getElementById('products-content');
        if (contentEl) {
          contentEl.innerHTML = `
            <div class="bg-white rounded-lg border border-slate-200 p-10 text-center">
              <h2 class="text-base font-semibold text-slate-900">Unable to load products</h2>
              <p class="text-xs text-slate-500 mt-1">${escapeHtml(
                err?.message || 'Make sure the backend server is running on port 5000.'
              )}</p>
            </div>
          `;
        }
      });

    return () => {
      active = false;
      searchBar?.destroy();
    };
  }

  SS.pages = SS.pages || {};
  SS.pages.renderProductsPage = renderProductsPage;
})(window);
