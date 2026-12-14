(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  const ALGORITHM_LABELS = {
    trie: 'Trie Search',
    linear: 'Linear Search',
  };

  function compactString(value) {
    return typeof value === 'string'
      ? value.trim().toLowerCase().replace(/\s+/g, '')
      : '';
  }

  function highlightPrefixHtml(name, normalizedPrefix, isExactMatch) {
    const { escapeHtml } = SS.utils;
    if (!isExactMatch || !normalizedPrefix) {
      return escapeHtml(name);
    }

    const trimmedName = String(name || '').trim();
    if (!compactString(trimmedName).startsWith(normalizedPrefix)) {
      return escapeHtml(trimmedName);
    }

    let matchedChars = 0;
    let splitIndex = 0;
    for (let i = 0; i < trimmedName.length; i += 1) {
      if (!/\s/.test(trimmedName[i])) {
        matchedChars += 1;
      }
      if (matchedChars === normalizedPrefix.length) {
        splitIndex = i + 1;
        break;
      }
    }

    if (splitIndex <= 0) {
      return escapeHtml(trimmedName);
    }

    return `<span class="font-semibold text-slate-950 bg-slate-100 rounded px-0.5">${escapeHtml(
      trimmedName.slice(0, splitIndex)
    )}</span><span>${escapeHtml(trimmedName.slice(splitIndex))}</span>`;
  }

  function createSearchBar(container, options = {}) {
    if (!container) return null;

    const { escapeHtml, resolveAssetUrl, formatNumber } = SS.utils;
    const { getDiscountedPrice, searchTrie, searchLinear, recordProductSelection } = SS.api;

    const state = {
      query: options.initialQuery || '',
      algorithm: options.algorithm || 'trie',
      suggestions: [],
      normalizedPrefix: '',
      totalMatches: 0,
      matchType: 'none',
      typoCorrected: false,
      didYouMean: null,
      executionTimeMs: null,
      roundTripTimeMs: null,
      isLoading: false,
      error: '',
      isOpen: false,
      activeIndex: -1,
    };

    let abortController = null;
    let destroyed = false;

    container.innerHTML = `
      <div class="relative w-full" data-search-root>
        <div class="flex flex-col sm:flex-row gap-2">
          <div class="relative flex-1 flex items-center">
            <span class="absolute left-3.5 text-slate-400 pointer-events-none">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>

            <input
              type="text"
              data-search-input
              value="${escapeHtml(state.query)}"
              placeholder="Search products (e.g. rice, basmati, milk, diapers, shoes)..."
              aria-label="Search products"
              aria-expanded="false"
              aria-autocomplete="list"
              class="w-full pl-10 pr-24 py-2.5 rounded-lg bg-white text-slate-900 placeholder-slate-400 border border-slate-300 focus:border-slate-900 focus:outline-none text-sm"
            />

            <div class="absolute right-1.5 flex items-center gap-1">
              <button
                type="button"
                data-search-clear
                aria-label="Clear search"
                class="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 ${
                  state.query ? '' : 'hidden'
                }"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <button
                type="button"
                data-search-submit
                class="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs rounded-md transition-colors"
              >
                Search
              </button>
            </div>
          </div>

          <div class="sm:w-44 shrink-0">
            <label for="search-algorithm-select" class="sr-only">Search Algorithm</label>
            <select
              id="search-algorithm-select"
              data-search-algo
              aria-label="Search Algorithm"
              class="w-full h-full px-3 py-2.5 rounded-lg bg-white border border-slate-300 text-sm font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
            >
              <option value="trie">Trie Search</option>
              <option value="linear">Linear Search</option>
            </select>
          </div>
        </div>

        <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-0.5">
          <div>
            Algorithm: <strong class="text-slate-900" data-search-algo-label>Trie Search</strong>
          </div>
          <div class="flex items-center gap-3 font-mono" data-search-timing>
            <span class="text-slate-400">Search execution time: --</span>
          </div>
        </div>

        <div data-search-dropdown class="hidden"></div>
      </div>
    `;

    const rootEl = container.querySelector('[data-search-root]');
    const inputEl = container.querySelector('[data-search-input]');
    const clearBtn = container.querySelector('[data-search-clear]');
    const submitBtn = container.querySelector('[data-search-submit]');
    const algoSelect = container.querySelector('[data-search-algo]');
    const algoLabelEl = container.querySelector('[data-search-algo-label]');
    const timingEl = container.querySelector('[data-search-timing]');
    const dropdownEl = container.querySelector('[data-search-dropdown]');

    algoSelect.value = state.algorithm;

    function getAlgorithmLabel() {
      return ALGORITHM_LABELS[state.algorithm] || 'Trie Search';
    }

    function emitTelemetry(payload) {
      if (typeof options.onSearchResult === 'function') {
        options.onSearchResult(payload);
      }
    }

    function renderMeta() {
      const algoLabel = getAlgorithmLabel();
      algoLabelEl.textContent = algoLabel;
      clearBtn.classList.toggle('hidden', !state.query);
      inputEl.setAttribute('aria-expanded', String(state.isOpen && Boolean(state.query.trim())));

      if (state.isLoading) {
        timingEl.innerHTML = `<span class="text-slate-500">Measuring algorithm execution...</span>`;
      } else if (state.executionTimeMs !== null) {
        timingEl.innerHTML = `
          <span>
            Search execution time:
            <strong class="text-slate-900">${escapeHtml(state.executionTimeMs)} ms</strong>
          </span>
          ${
            state.roundTripTimeMs !== null
              ? `<span class="text-slate-400">(Round-trip: ${escapeHtml(
                  state.roundTripTimeMs
                )} ms)</span>`
              : ''
          }
        `;
      } else {
        timingEl.innerHTML = `<span class="text-slate-400">Search execution time: --</span>`;
      }
    }

    function updateDropdownActiveHighlight() {
      const optionEls = dropdownEl.querySelectorAll('li[role="option"]');
      optionEls.forEach((li, index) => {
        const isActive = index === state.activeIndex;
        li.setAttribute('aria-selected', String(isActive));
        li.className = `px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
          isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
        }`;
      });
    }

    function renderDropdown() {
      const trimmedQuery = state.query.trim();
      if (!state.isOpen || !trimmedQuery) {
        dropdownEl.className = 'hidden';
        dropdownEl.innerHTML = '';
        return;
      }

      const algorithmLabel = getAlgorithmLabel();
      dropdownEl.className =
        'absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden';
      dropdownEl.setAttribute('role', 'listbox');
      dropdownEl.setAttribute('aria-label', 'Search suggestions');

      let headerLeftHtml = '';
      if (state.isLoading) {
        headerLeftHtml = `Searching with ${escapeHtml(algorithmLabel)}...`;
      } else if (state.error) {
        headerLeftHtml = `<span class="text-rose-600">${escapeHtml(state.error)}</span>`;
      } else {
        headerLeftHtml = `
          <strong class="text-slate-900">${escapeHtml(algorithmLabel)}</strong>
          ·
          <span>${formatNumber(state.totalMatches)} ${
          state.totalMatches === 1 ? 'match' : 'matches'
        }</span>
        `;
      }

      const executionBadgeHtml =
        state.executionTimeMs !== null && !state.isLoading
          ? `<span class="font-mono text-[11px] text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">Execution: ${escapeHtml(
              state.executionTimeMs
            )} ms</span>`
          : '';

      let typoHtml = '';
      if (!state.isLoading && !state.error && state.typoCorrected && state.suggestions.length > 0) {
        const didYouMeanHtml = state.didYouMean
          ? `<span class="font-semibold">"${escapeHtml(state.didYouMean)}"</span>`
          : 'these results';
        typoHtml = `
          <div class="px-3.5 py-1.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
            <span>
              <strong>Did you mean</strong> ${didYouMeanHtml}? Showing closest matches for "${escapeHtml(
                trimmedQuery
              )}".
            </span>
            <span class="text-[11px] text-amber-700 shrink-0">1-typo match</span>
          </div>
        `;
      }

      let bodyHtml = '';
      if (!state.isLoading && !state.error && state.suggestions.length === 0) {
        bodyHtml = `
          <div class="px-4 py-5 text-center">
            <p class="text-sm font-medium text-slate-800">
              No products found matching "${escapeHtml(trimmedQuery)}"
            </p>
            <p class="text-xs text-slate-500 mt-1">
              Try a word from the product name such as "rice", "milk", "shoes", or "diapers".
            </p>
          </div>
        `;
      } else {
        const rowsHtml = state.suggestions
          .map((product, index) => {
            const isActive = index === state.activeIndex;
            const finalPrice = getDiscountedPrice(product.price, product.discount);
            const safeImg = escapeHtml(resolveAssetUrl(product.image));
            const safeCategory = escapeHtml(product.category);
            const safeBrand = escapeHtml(product.brand);

            return `
              <li
                role="option"
                data-suggestion-index="${index}"
                aria-selected="${isActive}"
                class="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                }"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <img
                    src="${safeImg}"
                    alt="${safeCategory}"
                    class="w-9 h-9 rounded object-cover bg-slate-50 shrink-0 border border-slate-200"
                  />
                  <div class="min-w-0">
                    <div class="text-sm text-slate-900 truncate">
                      ${highlightPrefixHtml(
                        product.name,
                        state.normalizedPrefix,
                        state.matchType === 'exact'
                      )}
                    </div>
                    <div class="text-xs text-slate-500 flex items-center gap-1.5">
                      <span>${safeCategory}</span>
                      <span>·</span>
                      <span>${safeBrand}</span>
                      ${
                        product.frequency > 0
                          ? `
                            <span>·</span>
                            <span class="text-slate-600">
                              ${product.frequency} ${product.frequency === 1 ? 'select' : 'selects'}
                            </span>
                          `
                          : ''
                      }
                    </div>
                  </div>
                </div>

                <div class="text-right shrink-0">
                  <div class="text-sm font-semibold text-slate-900">$${finalPrice}</div>
                  ${
                    product.discount > 0
                      ? `<div class="text-[11px] text-slate-500">${product.discount}% off</div>`
                      : ''
                  }
                </div>
              </li>
            `;
          })
          .join('');

        bodyHtml = `<ul class="divide-y divide-slate-100 max-h-80 overflow-y-auto">${rowsHtml}</ul>`;
      }

      const footerHtml =
        !state.isLoading && !state.error && state.totalMatches > 0
          ? `
            <button
              type="button"
              data-view-all-results
              class="w-full px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between border-t border-slate-200 transition-colors"
            >
              <span>View all ${formatNumber(state.totalMatches)} results for "${escapeHtml(
                trimmedQuery
              )}"</span>
              <span>Enter -></span>
            </button>
          `
          : '';

      dropdownEl.innerHTML = `
        <div class="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>${headerLeftHtml}</span>
          ${executionBadgeHtml}
        </div>
        ${typoHtml}
        ${bodyHtml}
        ${footerHtml}
      `;
    }

    function executeSearch() {
      if (abortController) {
        abortController.abort();
        abortController = null;
      }

      const trimmed = state.query.trim();
      if (!trimmed) {
        state.suggestions = [];
        state.totalMatches = 0;
        state.normalizedPrefix = '';
        state.matchType = 'none';
        state.typoCorrected = false;
        state.didYouMean = null;
        state.executionTimeMs = null;
        state.roundTripTimeMs = null;
        state.isLoading = false;
        state.error = '';
        state.activeIndex = -1;

        renderMeta();
        renderDropdown();
        emitTelemetry({
          algorithm: state.algorithm,
          query: '',
          executionTimeMs: null,
          roundTripTimeMs: null,
          isLoading: false,
        });
        return;
      }

      abortController = new AbortController();
      const currentController = abortController;

      state.isLoading = true;
      state.executionTimeMs = null;
      state.roundTripTimeMs = null;
      state.error = '';

      renderMeta();
      renderDropdown();
      emitTelemetry({
        algorithm: state.algorithm,
        query: state.query,
        executionTimeMs: null,
        roundTripTimeMs: null,
        isLoading: true,
      });

      const searchFn = state.algorithm === 'linear' ? searchLinear : searchTrie;
      const requestStartMs = global.performance.now();

      searchFn(state.query, 8, currentController.signal)
        .then((data) => {
          if (destroyed || currentController.signal.aborted) return;

          const elapsedRoundTripMs = Number(
            (global.performance.now() - requestStartMs).toFixed(2)
          );
          const serverExecutionMs = data.executionTimeMs ?? null;

          state.suggestions = data.results || [];
          state.totalMatches = data.totalMatches || 0;
          state.normalizedPrefix = data.normalizedPrefix || trimmed.toLowerCase();
          state.matchType = data.matchType || 'none';
          state.typoCorrected = Boolean(data.typoCorrected);
          state.didYouMean = data.didYouMean || null;
          state.executionTimeMs = serverExecutionMs;
          state.roundTripTimeMs = elapsedRoundTripMs;
          state.isLoading = false;
          state.activeIndex = -1;

          renderMeta();
          renderDropdown();
          emitTelemetry({
            algorithm: state.algorithm,
            query: state.query,
            executionTimeMs: serverExecutionMs,
            roundTripTimeMs: elapsedRoundTripMs,
            totalMatches: data.totalMatches || 0,
            isLoading: false,
          });
        })
        .catch((err) => {
          if (destroyed || err.name === 'AbortError') return;
          state.error = err.message || 'Search failed';
          state.isLoading = false;
          renderMeta();
          renderDropdown();
          emitTelemetry({
            algorithm: state.algorithm,
            query: state.query,
            executionTimeMs: null,
            roundTripTimeMs: null,
            isLoading: false,
          });
        });
    }

    function handleSelectProduct(product) {
      state.isOpen = false;
      state.activeIndex = -1;
      renderMeta();
      renderDropdown();
      recordProductSelection(product.id).catch(() => {});
      SS.router.navigate(`/products/${product.id}`);
    }

    function handleViewAllResults() {
      const trimmed = state.query.trim();
      if (!trimmed) return;
      state.isOpen = false;
      state.activeIndex = -1;
      renderMeta();
      renderDropdown();
      SS.router.navigate(`/products?prefix=${encodeURIComponent(trimmed)}`);
    }

    function handleClear() {
      state.query = '';
      inputEl.value = '';
      state.isOpen = false;
      executeSearch();
      inputEl.focus();
    }

    inputEl.addEventListener('input', (event) => {
      state.query = event.target.value;
      state.isOpen = true;
      executeSearch();
    });

    inputEl.addEventListener('focus', () => {
      if (state.query.trim()) {
        state.isOpen = true;
        renderMeta();
        renderDropdown();
      }
    });

    inputEl.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        state.isOpen = false;
        state.activeIndex = -1;
        renderMeta();
        renderDropdown();
        return;
      }

      if (event.key === 'ArrowDown') {
        if (!state.isOpen && state.query.trim()) {
          state.isOpen = true;
          renderMeta();
          renderDropdown();
        }
        if (state.suggestions.length > 0) {
          event.preventDefault();
          state.activeIndex = (state.activeIndex + 1) % state.suggestions.length;
          updateDropdownActiveHighlight();
        }
        return;
      }

      if (event.key === 'ArrowUp') {
        if (state.suggestions.length > 0) {
          event.preventDefault();
          state.activeIndex =
            state.activeIndex <= 0 ? state.suggestions.length - 1 : state.activeIndex - 1;
          updateDropdownActiveHighlight();
        }
        return;
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        if (state.isOpen && state.activeIndex >= 0 && state.suggestions[state.activeIndex]) {
          handleSelectProduct(state.suggestions[state.activeIndex]);
        } else {
          handleViewAllResults();
        }
      }
    });

    clearBtn.addEventListener('click', handleClear);
    submitBtn.addEventListener('click', handleViewAllResults);

    algoSelect.addEventListener('change', (event) => {
      state.algorithm = event.target.value;
      if (typeof options.onAlgorithmChange === 'function') {
        options.onAlgorithmChange(state.algorithm);
      }
      if (state.query.trim()) {
        state.isOpen = true;
      }
      executeSearch();
    });

    dropdownEl.addEventListener('mouseover', (event) => {
      const li = event.target.closest('li[data-suggestion-index]');
      if (!li) return;
      const idx = Number(li.getAttribute('data-suggestion-index'));
      if (idx !== state.activeIndex) {
        state.activeIndex = idx;
        updateDropdownActiveHighlight();
      }
    });

    dropdownEl.addEventListener('mousedown', (event) => {
      const viewAllBtn = event.target.closest('[data-view-all-results]');
      if (viewAllBtn) {
        event.preventDefault();
        handleViewAllResults();
        return;
      }

      const li = event.target.closest('li[data-suggestion-index]');
      if (li) {
        event.preventDefault();
        const idx = Number(li.getAttribute('data-suggestion-index'));
        const product = state.suggestions[idx];
        if (product) {
          handleSelectProduct(product);
        }
      }
    });

    function handleOutsideClick(event) {
      if (rootEl && !rootEl.contains(event.target)) {
        if (state.isOpen) {
          state.isOpen = false;
          renderMeta();
          renderDropdown();
        }
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);

    if (options.autoFocus) {
      inputEl.focus();
    }

    if (state.query.trim()) {
      executeSearch();
    } else {
      renderMeta();
    }

    return {
      setExternalQuery(nextQuery) {
        state.query = nextQuery || '';
        inputEl.value = state.query;
        if (state.query.trim()) {
          state.isOpen = true;
        }
        executeSearch();
      },
      destroy() {
        destroyed = true;
        if (abortController) {
          abortController.abort();
        }
        document.removeEventListener('mousedown', handleOutsideClick);
      },
    };
  }

  SS.components = SS.components || {};
  SS.components.createSearchBar = createSearchBar;
})(window);
