(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  function latencyBarPairHtml({ label, subtitle, linearMs, trieMs, maxScaleMs }) {
    const { escapeHtml } = SS.utils;
    const safeMax = Math.max(maxScaleMs, linearMs, trieMs, 0.0001);
    const linearPct = Math.min(100, Math.max(2, (linearMs / safeMax) * 100));
    const triePct = Math.min(100, Math.max(1.5, (trieMs / safeMax) * 100));
    const speedup = trieMs > 0 ? (linearMs / trieMs).toFixed(1) : '--';

    return `
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <div>
            <span class="font-semibold text-slate-900">${escapeHtml(label)}</span>
            ${
              subtitle
                ? `<span class="ml-2 text-slate-500">${escapeHtml(subtitle)}</span>`
                : ''
            }
          </div>
          <span class="font-mono text-slate-700 font-medium">
            ${speedup !== '--' ? `${speedup}x` : '--'}
          </span>
        </div>

        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <span class="w-14 text-[11px] text-slate-600">Linear</span>
            <div class="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
              <div class="h-full bg-slate-400 rounded" style="width: ${linearPct}%"></div>
            </div>
            <span class="w-24 text-right font-mono text-[11px] text-slate-700">
              ${escapeHtml(linearMs)} ms
            </span>
          </div>

          <div class="flex items-center gap-2">
            <span class="w-14 text-[11px] text-slate-900 font-medium">Trie</span>
            <div class="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
              <div class="h-full bg-slate-800 rounded" style="width: ${triePct}%"></div>
            </div>
            <span class="w-24 text-right font-mono text-[11px] text-slate-700">
              ${escapeHtml(trieMs)} ms
            </span>
          </div>
        </div>
      </div>
    `;
  }

  function metricBoxHtml(label, value, sub) {
    const { escapeHtml } = SS.utils;
    return `
      <div class="bg-white rounded-lg border border-slate-200 p-3.5">
        <div class="text-xs text-slate-500">${escapeHtml(label)}</div>
        <div class="text-lg font-bold text-slate-900 mt-0.5">${escapeHtml(value)}</div>
        ${
          sub
            ? `<div class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(sub)}</div>`
            : ''
        }
      </div>
    `;
  }

  function renderPerformancePage(mainEl) {
    const { escapeHtml, formatNumber } = SS.utils;
    const { fetchBenchmarkReport } = SS.api;
    const { createPerformanceComparisonPanel } = SS.components;

    let active = true;
    let perfPanel = null;
    let benchmark = null;
    let selectedTierSize = 10000;

    mainEl.innerHTML = `
      <div class="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-5">
        <div class="h-28 rounded-lg bg-slate-200/70"></div>
        <div class="h-72 rounded-lg bg-slate-200/70"></div>
      </div>
    `;

    function renderTierDetails() {
      if (!benchmark) return;
      const datasets = benchmark.datasets || [];
      const activeTier =
        datasets.find((d) => d.datasetSize === selectedTierSize) || benchmark.primarySummary;
      if (!activeTier) return;

      const tierSelectEl = document.getElementById('tier-select');
      if (tierSelectEl) {
        tierSelectEl.value = String(activeTier.datasetSize);
      }

      const maxDatasetLinearMs = Math.max(...datasets.map((d) => d.avgLinearMs), 0.0001);
      const maxQueryLinearMs = Math.max(
        ...(activeTier.queries || []).map((q) => q.linearAvgMs),
        0.0001
      );

      const summaryRowEl = document.getElementById('perf-summary-row');
      if (summaryRowEl) {
        summaryRowEl.innerHTML = [
          metricBoxHtml('Dataset Size', formatNumber(activeTier.datasetSize)),
          metricBoxHtml(
            'Trie Build Time',
            `${activeTier.trieBuildTimeMs} ms`,
            `${formatNumber(activeTier.trieTotalNodes)} nodes`
          ),
          metricBoxHtml('Linear Avg', `${activeTier.avgLinearMs} ms`),
          metricBoxHtml(
            'Trie Avg (Raw)',
            `${activeTier.avgTrieMs} ms`,
            activeTier.avgRankingOverheadMs !== undefined
              ? `Ranking: +${activeTier.avgRankingOverheadMs} ms`
              : undefined
          ),
          metricBoxHtml(
            'Speedup',
            activeTier.overallSpeedup ? `${activeTier.overallSpeedup}x` : '--'
          ),
        ].join('');
      }

      const scalingBarsEl = document.getElementById('perf-scaling-bars');
      if (scalingBarsEl) {
        scalingBarsEl.innerHTML = datasets
          .map((d) =>
            latencyBarPairHtml({
              label: `${formatNumber(d.datasetSize)} products`,
              subtitle: `Build: ${d.trieBuildTimeMs} ms`,
              linearMs: d.avgLinearMs,
              trieMs: d.avgTrieMs,
              maxScaleMs: maxDatasetLinearMs,
            })
          )
          .join('');
      }

      const datasetTableBodyEl = document.getElementById('perf-dataset-tbody');
      if (datasetTableBodyEl) {
        datasetTableBodyEl.innerHTML = datasets
          .map(
            (d) => `
              <tr
                data-tier-row="${d.datasetSize}"
                class="cursor-pointer ${
                  d.datasetSize === activeTier.datasetSize
                    ? 'bg-slate-100 font-semibold'
                    : 'hover:bg-slate-50'
                }"
              >
                <td class="py-2 pr-3 text-slate-900">${formatNumber(d.datasetSize)}</td>
                <td class="py-2 px-3 font-mono">${escapeHtml(d.trieBuildTimeMs)}</td>
                <td class="py-2 px-3 font-mono">${escapeHtml(d.avgLinearMs)} ms</td>
                <td class="py-2 px-3 font-mono">${escapeHtml(d.avgTrieMs)} ms</td>
                <td class="py-2 px-3 font-mono">
                  ${
                    d.avgRankingOverheadMs !== undefined
                      ? `${escapeHtml(d.avgRankingOverheadMs)} ms`
                      : '--'
                  }
                </td>
                <td class="py-2 pl-3 font-mono text-right">
                  ${d.overallSpeedup ? `${escapeHtml(d.overallSpeedup)}x` : '--'}
                </td>
              </tr>
            `
          )
          .join('');
      }

      const prefixHeadingEl = document.getElementById('perf-prefix-heading');
      if (prefixHeadingEl) {
        prefixHeadingEl.textContent = `Per-Prefix Latency (${formatNumber(
          activeTier.datasetSize
        )} products)`;
      }

      const prefixSubEl = document.getElementById('perf-prefix-sub');
      if (prefixSubEl) {
        prefixSubEl.textContent = `${activeTier.measuredIterationsPerQuery} iterations/query after ${activeTier.warmupIterations} warmup runs`;
      }

      const prefixBarsEl = document.getElementById('perf-prefix-bars');
      if (prefixBarsEl) {
        prefixBarsEl.innerHTML = (activeTier.queries || [])
          .map((q) =>
            latencyBarPairHtml({
              label: `"${q.prefix}"`,
              subtitle: `${formatNumber(q.matchCount)} matches`,
              linearMs: q.linearAvgMs,
              trieMs: q.trieAvgMs,
              maxScaleMs: maxQueryLinearMs,
            })
          )
          .join('');
      }

      const prefixTableBodyEl = document.getElementById('perf-prefix-tbody');
      if (prefixTableBodyEl) {
        prefixTableBodyEl.innerHTML = (activeTier.queries || [])
          .map(
            (q) => `
              <tr class="hover:bg-slate-50">
                <td class="py-2 pr-3 font-mono font-medium text-slate-900">
                  "${escapeHtml(q.prefix)}"
                </td>
                <td class="py-2 px-3">${formatNumber(q.matchCount)}</td>
                <td class="py-2 px-3 font-mono">${escapeHtml(q.linearAvgMs)}</td>
                <td class="py-2 px-3 font-mono">${escapeHtml(q.trieAvgMs)}</td>
                <td class="py-2 px-3 font-mono">
                  ${q.rankedTrieAvgMs !== undefined ? escapeHtml(q.rankedTrieAvgMs) : '—'}
                </td>
                <td class="py-2 pl-3 font-mono text-right">
                  ${q.speedup ? `${escapeHtml(q.speedup)}x` : '--'}
                </td>
              </tr>
            `
          )
          .join('');
      }

      const typoContainerEl = document.getElementById('perf-typo-container');
      if (typoContainerEl) {
        if (activeTier.typoBenchmark) {
          typoContainerEl.innerHTML = `
            <div class="pt-4 border-t border-slate-200">
              <h3 class="text-sm font-semibold text-slate-900 mb-1">
                Typo-Tolerance Benchmark (Separate from Exact Prefix)
              </h3>
              <p class="text-xs text-slate-500 mb-3">
                Max edit distance 1 (${escapeHtml(
                  activeTier.typoBenchmark.measuredIterationsPerQuery
                )} iterations/query)
              </p>
              <table class="w-full text-xs text-left border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 text-slate-500">
                    <th class="py-2 pr-3">Query</th>
                    <th class="py-2 px-3">Matches</th>
                    <th class="py-2 px-3">Linear Typo (ms)</th>
                    <th class="py-2 px-3">Trie Typo (ms)</th>
                    <th class="py-2 pl-3 text-right">Speedup</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${(activeTier.typoBenchmark.queries || [])
                    .map(
                      (q) => `
                        <tr class="hover:bg-slate-50">
                          <td class="py-2 pr-3 font-mono font-medium text-slate-900">
                            "${escapeHtml(q.prefix)}"
                          </td>
                          <td class="py-2 px-3">${formatNumber(q.matchCount)}</td>
                          <td class="py-2 px-3 font-mono">${escapeHtml(q.linearAvgMs)}</td>
                          <td class="py-2 px-3 font-mono">${escapeHtml(q.trieAvgMs)}</td>
                          <td class="py-2 pl-3 font-mono text-right">
                            ${q.speedup ? `${escapeHtml(q.speedup)}x` : '--'}
                          </td>
                        </tr>
                      `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `;
        } else {
          typoContainerEl.innerHTML = '';
        }
      }
    }

    fetchBenchmarkReport()
      .then((data) => {
        if (!active) return;
        benchmark = data;

        if (!benchmark?.generated) {
          mainEl.innerHTML = `
            <div class="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
              <div id="perf-live-panel"></div>

              <div class="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                <h1 class="text-lg font-bold text-slate-900">
                  Offline Multi-Scale Benchmark Not Run Yet
                </h1>
                <p class="text-sm text-slate-600">
                  ${escapeHtml(
                    benchmark?.message ||
                      'Benchmark results have not been generated yet. No metrics are fabricated.'
                  )}
                </p>
                <div class="bg-slate-100 text-slate-800 font-mono text-xs p-3 rounded border border-slate-200">
                  cd SearchSmart/backend &amp;&amp; npm run benchmark
                </div>
              </div>
            </div>
          `;
          perfPanel = createPerformanceComparisonPanel(
            document.getElementById('perf-live-panel')
          );
          return;
        }

        if (benchmark.primarySummary?.datasetSize) {
          selectedTierSize = benchmark.primarySummary.datasetSize;
        }
        const datasets = benchmark.datasets || [];

        mainEl.innerHTML = `
          <div class="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
            <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 class="text-2xl font-bold text-slate-900">Benchmark Measurements</h1>
                <p class="text-xs text-slate-500 mt-1">
                  Measured with <code class="font-mono">process.hrtime.bigint()</code> on
                  ${escapeHtml(new Date(benchmark.generatedAt).toLocaleString())}
                </p>
              </div>

              <div class="flex items-center gap-2">
                <label for="tier-select" class="text-xs font-medium text-slate-600">
                  Dataset Tier:
                </label>
                <select
                  id="tier-select"
                  class="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-800"
                >
                  ${datasets
                    .map(
                      (d) => `
                        <option value="${d.datasetSize}">
                          ${formatNumber(d.datasetSize)} products
                        </option>
                      `
                    )
                    .join('')}
                </select>
              </div>
            </div>

            <div id="perf-live-panel"></div>

            <div id="perf-summary-row" class="grid grid-cols-2 md:grid-cols-5 gap-3"></div>

            <div class="grid lg:grid-cols-12 gap-6">
              <section class="lg:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-4">
                <div>
                  <h2 class="text-sm font-semibold text-slate-900">
                    Scaling by Dataset Size
                  </h2>
                  <p class="text-xs text-slate-500">
                    Average exact prefix query latency (ms)
                  </p>
                </div>
                <div id="perf-scaling-bars" class="space-y-3.5"></div>
              </section>

              <section class="lg:col-span-7 bg-white rounded-lg border border-slate-200 p-5 overflow-x-auto">
                <h2 class="text-sm font-semibold text-slate-900 mb-3">Dataset-Size Table</h2>
                <table class="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr class="border-b border-slate-200 text-slate-500">
                      <th class="py-2 pr-3">Products</th>
                      <th class="py-2 px-3">Build (ms)</th>
                      <th class="py-2 px-3">Linear Avg</th>
                      <th class="py-2 px-3">Trie Avg</th>
                      <th class="py-2 px-3">Ranking +ms</th>
                      <th class="py-2 pl-3 text-right">Speedup</th>
                    </tr>
                  </thead>
                  <tbody id="perf-dataset-tbody" class="divide-y divide-slate-100"></tbody>
                </table>
              </section>
            </div>

            <div class="grid lg:grid-cols-12 gap-6">
              <section class="lg:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-4">
                <div>
                  <h2 id="perf-prefix-heading" class="text-sm font-semibold text-slate-900"></h2>
                  <p id="perf-prefix-sub" class="text-xs text-slate-500"></p>
                </div>
                <div id="perf-prefix-bars" class="space-y-3.5"></div>
              </section>

              <section class="lg:col-span-7 bg-white rounded-lg border border-slate-200 p-5 space-y-6 overflow-x-auto">
                <div>
                  <h2 class="text-sm font-semibold text-slate-900 mb-3">
                    Exact Prefix Query Breakdown
                  </h2>
                  <table class="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr class="border-b border-slate-200 text-slate-500">
                        <th class="py-2 pr-3">Prefix</th>
                        <th class="py-2 px-3">Matches</th>
                        <th class="py-2 px-3">Linear (ms)</th>
                        <th class="py-2 px-3">Trie Raw (ms)</th>
                        <th class="py-2 px-3">Ranked Trie (ms)</th>
                        <th class="py-2 pl-3 text-right">Speedup</th>
                      </tr>
                    </thead>
                    <tbody id="perf-prefix-tbody" class="divide-y divide-slate-100"></tbody>
                  </table>
                </div>

                <div id="perf-typo-container"></div>
              </section>
            </div>
          </div>
        `;

        perfPanel = createPerformanceComparisonPanel(
          document.getElementById('perf-live-panel')
        );

        document.getElementById('tier-select')?.addEventListener('change', (event) => {
          selectedTierSize = Number(event.target.value);
          renderTierDetails();
        });

        document.getElementById('perf-dataset-tbody')?.addEventListener('click', (event) => {
          const row = event.target.closest('tr[data-tier-row]');
          if (!row) return;
          selectedTierSize = Number(row.getAttribute('data-tier-row'));
          renderTierDetails();
        });

        renderTierDetails();
      })
      .catch(() => {
        if (!active) return;
        mainEl.innerHTML = `
          <div class="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <div id="perf-live-panel"></div>
            <div class="bg-white border border-slate-200 rounded-lg p-6">
              <h1 class="text-lg font-bold text-slate-900">Unable to load benchmark report</h1>
              <p class="text-sm text-slate-600 mt-1">
                Make sure the backend server is running on port 5000.
              </p>
            </div>
          </div>
        `;
        perfPanel = createPerformanceComparisonPanel(
          document.getElementById('perf-live-panel')
        );
      });

    return () => {
      active = false;
      perfPanel?.destroy();
    };
  }

  SS.pages = SS.pages || {};
  SS.pages.renderPerformancePage = renderPerformancePage;
})(window);
