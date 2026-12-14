(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  const ALGORITHM_LABELS = {
    trie: 'Trie Search',
    linear: 'Linear Search',
  };

  function createPerformanceComparisonPanel(container, options = {}) {
    if (!container) return null;

    const { escapeHtml, formatNumber } = SS.utils;
    const { fetchLiveBenchmarkComparison } = SS.api;

    const state = {
      activeAlgorithm: options.activeAlgorithm || 'trie',
      liveExecutionTimeMs: options.liveExecutionTimeMs ?? null,
      isLiveLoading: Boolean(options.isLiveLoading),
      comparison: null,
      loading: true,
      refreshing: false,
      error: '',
    };

    let destroyed = false;

    function render() {
      if (destroyed) return;

      const activeLabel = ALGORITHM_LABELS[state.activeAlgorithm] || 'Trie Search';
      const executionText = state.isLiveLoading
        ? 'Measuring...'
        : state.liveExecutionTimeMs !== null
          ? `${escapeHtml(state.liveExecutionTimeMs)} ms`
          : '--';

      let bodyHtml = '';
      if (state.loading) {
        bodyHtml = `
          <div class="text-xs text-slate-500 py-2">
            Running paired Trie vs Linear benchmark on live catalog...
          </div>
        `;
      } else if (state.error) {
        bodyHtml = `<div class="text-xs text-rose-600 py-1">${escapeHtml(state.error)}</div>`;
      } else if (state.comparison) {
        const c = state.comparison;
        const maxAvgMs = Math.max(c.avgLinearMs || 0, c.avgTrieMs || 0, 0.0001);
        const trieBarWidth = Math.min(100, Math.max(2, (c.avgTrieMs / maxAvgMs) * 100));
        const linearBarWidth = Math.min(100, Math.max(2, (c.avgLinearMs / maxAvgMs) * 100));

        bodyHtml = `
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <div class="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Paired Benchmark Comparison (Average)
              </div>
              <div class="text-sm font-semibold text-slate-900">
                ${escapeHtml(c.comparisonSummary)}
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex items-center gap-3 text-xs">
                <span class="w-28 shrink-0 ${
                  state.activeAlgorithm === 'trie'
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-600'
                }">
                  Trie Search
                </span>
                <div class="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
                  <div
                    class="h-full bg-slate-800 rounded transition-all duration-300"
                    style="width: ${trieBarWidth}%"
                  ></div>
                </div>
                <span class="w-24 text-right font-mono text-slate-800">
                  ${escapeHtml(c.avgTrieMs)} ms
                </span>
              </div>

              <div class="flex items-center gap-3 text-xs">
                <span class="w-28 shrink-0 ${
                  state.activeAlgorithm === 'linear'
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-600'
                }">
                  Linear Search
                </span>
                <div class="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
                  <div
                    class="h-full bg-slate-400 rounded transition-all duration-300"
                    style="width: ${linearBarWidth}%"
                  ></div>
                </div>
                <span class="w-24 text-right font-mono text-slate-800">
                  ${escapeHtml(c.avgLinearMs)} ms
                </span>
              </div>
            </div>

            <div class="pt-1 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>
                Dataset: ${formatNumber(c.datasetSize)} products ·
                ${escapeHtml(c.measuredIterationsPerQuery)} iterations/prefix across
                ${c.prefixesTested.length} prefixes
              </span>
              <span>
                Equivalence: ${c.equivalenceVerified ? 'Verified' : 'Mismatch'}
              </span>
            </div>
          </div>
        `;
      }

      container.innerHTML = `
        <section
          aria-label="Performance comparison"
          class="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
              <span>
                Selected Algorithm: <strong class="text-slate-900">${escapeHtml(activeLabel)}</strong>
              </span>
              <span>
                Current query execution:
                <strong class="font-mono text-slate-900">${executionText}</strong>
              </span>
            </div>

            <button
              type="button"
              data-compare-refresh
              ${state.loading || state.refreshing ? 'disabled' : ''}
              class="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-medium text-slate-700 transition-colors"
            >
              ${state.refreshing ? 'Comparing...' : 'Compare Performance'}
            </button>
          </div>

          ${bodyHtml}
        </section>
      `;

      const refreshBtn = container.querySelector('[data-compare-refresh]');
      refreshBtn?.addEventListener('click', () => loadComparison(true));
    }

    function loadComparison(forceRefresh = false) {
      if (forceRefresh) {
        state.refreshing = true;
      } else {
        state.loading = true;
      }
      state.error = '';
      render();

      fetchLiveBenchmarkComparison(forceRefresh)
        .then((data) => {
          if (destroyed) return;
          state.comparison = data;
          state.loading = false;
          state.refreshing = false;
          render();
        })
        .catch((err) => {
          if (destroyed) return;
          state.error = err.message || 'Unable to run benchmark comparison';
          state.loading = false;
          state.refreshing = false;
          render();
        });
    }

    loadComparison(false);

    return {
      updateTelemetry({ activeAlgorithm, liveExecutionTimeMs, isLiveLoading }) {
        if (activeAlgorithm !== undefined) state.activeAlgorithm = activeAlgorithm;
        if (liveExecutionTimeMs !== undefined) state.liveExecutionTimeMs = liveExecutionTimeMs;
        if (isLiveLoading !== undefined) state.isLiveLoading = isLiveLoading;
        render();
      },
      destroy() {
        destroyed = true;
      },
    };
  }

  SS.components = SS.components || {};
  SS.components.createPerformanceComparisonPanel = createPerformanceComparisonPanel;
})(window);
