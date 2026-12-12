import { useEffect, useState } from 'react';
import { fetchBenchmarkReport } from '../services/api';
import PerformanceComparisonPanel from '../components/PerformanceComparisonPanel';

function LatencyBarPair({ label, subtitle, linearMs, trieMs, maxScaleMs }) {
  const safeMax = Math.max(maxScaleMs, linearMs, trieMs, 0.0001);
  const linearPct = Math.min(100, Math.max(2, (linearMs / safeMax) * 100));
  const triePct = Math.min(100, Math.max(1.5, (trieMs / safeMax) * 100));
  const speedup = trieMs > 0 ? (linearMs / trieMs).toFixed(1) : '—';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <div>
          <span className="font-semibold text-slate-900">{label}</span>
          {subtitle && <span className="ml-2 text-slate-500">{subtitle}</span>}
        </div>
        <span className="font-mono text-slate-700 font-medium">
          {speedup !== '—' ? `${speedup}x` : '—'}
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-14 text-[11px] text-slate-600">Linear</span>
          <div className="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
            <div
              className="h-full bg-slate-400 rounded"
              style={{ width: `${linearPct}%` }}
            />
          </div>
          <span className="w-24 text-right font-mono text-[11px] text-slate-700">
            {linearMs} ms
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-14 text-[11px] text-slate-900 font-medium">Trie</span>
          <div className="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
            <div
              className="h-full bg-slate-800 rounded"
              style={{ width: `${triePct}%` }}
            />
          </div>
          <span className="w-24 text-right font-mono text-[11px] text-slate-700">
            {trieMs} ms
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Performance() {
  const [benchmark, setBenchmark] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedTierSize, setSelectedTierSize] = useState(10000);

  useEffect(() => {
    fetchBenchmarkReport()
      .then((data) => {
        setBenchmark(data);
        if (data?.primarySummary?.datasetSize) {
          setSelectedTierSize(data.primarySummary.datasetSize);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-5">
        <div className="h-28 rounded-lg bg-slate-200/70" />
        <div className="h-72 rounded-lg bg-slate-200/70" />
      </div>
    );
  }

  if (!benchmark?.generated) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <PerformanceComparisonPanel />

        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <h1 className="text-lg font-bold text-slate-900">
            Offline Multi-Scale Benchmark Not Run Yet
          </h1>
          <p className="text-sm text-slate-600">
            {benchmark?.message ||
              'Benchmark results have not been generated yet. No metrics are fabricated.'}
          </p>
          <div className="bg-slate-100 text-slate-800 font-mono text-xs p-3 rounded border border-slate-200">
            cd SearchSmart/backend &amp;&amp; npm run benchmark
          </div>
        </div>
      </div>
    );
  }

  const datasets = benchmark.datasets || [];
  const activeTier =
    datasets.find((d) => d.datasetSize === selectedTierSize) || benchmark.primarySummary;
  const maxDatasetLinearMs = Math.max(...datasets.map((d) => d.avgLinearMs), 0.0001);
  const maxQueryLinearMs = Math.max(
    ...(activeTier?.queries || []).map((q) => q.linearAvgMs),
    0.0001
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Benchmark Measurements
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Measured with <code className="font-mono">process.hrtime.bigint()</code> on{' '}
            {new Date(benchmark.generatedAt).toLocaleString()}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="tier-select" className="text-xs font-medium text-slate-600">
            Dataset Tier:
          </label>
          <select
            id="tier-select"
            value={activeTier.datasetSize}
            onChange={(e) => setSelectedTierSize(Number(e.target.value))}
            className="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-medium text-slate-800"
          >
            {datasets.map((d) => (
              <option key={d.datasetSize} value={d.datasetSize}>
                {d.datasetSize.toLocaleString()} products
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live Paired Benchmark on Active Catalog */}
      <PerformanceComparisonPanel />

      {/* Summary Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <MetricBox label="Dataset Size" value={activeTier.datasetSize.toLocaleString()} />
        <MetricBox
          label="Trie Build Time"
          value={`${activeTier.trieBuildTimeMs} ms`}
          sub={`${activeTier.trieTotalNodes.toLocaleString()} nodes`}
        />
        <MetricBox label="Linear Avg" value={`${activeTier.avgLinearMs} ms`} />
        <MetricBox
          label="Trie Avg (Raw)"
          value={`${activeTier.avgTrieMs} ms`}
          sub={
            activeTier.avgRankingOverheadMs !== undefined
              ? `Ranking: +${activeTier.avgRankingOverheadMs} ms`
              : undefined
          }
        />
        <MetricBox
          label="Speedup"
          value={activeTier.overallSpeedup ? `${activeTier.overallSpeedup}x` : '—'}
        />
      </div>

      {/* Dataset Size Comparison */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Scaling by Dataset Size
            </h2>
            <p className="text-xs text-slate-500">
              Average exact prefix query latency (ms)
            </p>
          </div>
          <div className="space-y-3.5">
            {datasets.map((d) => (
              <LatencyBarPair
                key={d.datasetSize}
                label={`${d.datasetSize.toLocaleString()} products`}
                subtitle={`Build: ${d.trieBuildTimeMs} ms`}
                linearMs={d.avgLinearMs}
                trieMs={d.avgTrieMs}
                maxScaleMs={maxDatasetLinearMs}
              />
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white rounded-lg border border-slate-200 p-5 overflow-x-auto">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">
            Dataset-Size Table
          </h2>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Products</th>
                <th className="py-2 px-3">Build (ms)</th>
                <th className="py-2 px-3">Linear Avg</th>
                <th className="py-2 px-3">Trie Avg</th>
                <th className="py-2 px-3">Ranking +ms</th>
                <th className="py-2 pl-3 text-right">Speedup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datasets.map((d) => (
                <tr
                  key={d.datasetSize}
                  onClick={() => setSelectedTierSize(d.datasetSize)}
                  className={`cursor-pointer ${
                    d.datasetSize === activeTier.datasetSize
                      ? 'bg-slate-100 font-semibold'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2 pr-3 text-slate-900">{d.datasetSize.toLocaleString()}</td>
                  <td className="py-2 px-3 font-mono">{d.trieBuildTimeMs}</td>
                  <td className="py-2 px-3 font-mono">{d.avgLinearMs} ms</td>
                  <td className="py-2 px-3 font-mono">{d.avgTrieMs} ms</td>
                  <td className="py-2 px-3 font-mono">
                    {d.avgRankingOverheadMs !== undefined ? `${d.avgRankingOverheadMs} ms` : '—'}
                  </td>
                  <td className="py-2 pl-3 font-mono text-right">
                    {d.overallSpeedup ? `${d.overallSpeedup}x` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Per-Prefix Breakdown + Typo Benchmark */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white rounded-lg border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Per-Prefix Latency ({activeTier.datasetSize.toLocaleString()} products)
            </h2>
            <p className="text-xs text-slate-500">
              {activeTier.measuredIterationsPerQuery} iterations/query after{' '}
              {activeTier.warmupIterations} warmup runs
            </p>
          </div>
          <div className="space-y-3.5">
            {activeTier.queries.map((q) => (
              <LatencyBarPair
                key={q.prefix}
                label={`"${q.prefix}"`}
                subtitle={`${q.matchCount.toLocaleString()} matches`}
                linearMs={q.linearAvgMs}
                trieMs={q.trieAvgMs}
                maxScaleMs={maxQueryLinearMs}
              />
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white rounded-lg border border-slate-200 p-5 space-y-6 overflow-x-auto">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Exact Prefix Query Breakdown
            </h2>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Prefix</th>
                  <th className="py-2 px-3">Matches</th>
                  <th className="py-2 px-3">Linear (ms)</th>
                  <th className="py-2 px-3">Trie Raw (ms)</th>
                  <th className="py-2 px-3">Ranked Trie (ms)</th>
                  <th className="py-2 pl-3 text-right">Speedup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTier.queries.map((q) => (
                  <tr key={q.prefix} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-mono font-medium text-slate-900">
                      "{q.prefix}"
                    </td>
                    <td className="py-2 px-3">{q.matchCount.toLocaleString()}</td>
                    <td className="py-2 px-3 font-mono">{q.linearAvgMs}</td>
                    <td className="py-2 px-3 font-mono">{q.trieAvgMs}</td>
                    <td className="py-2 px-3 font-mono">
                      {q.rankedTrieAvgMs !== undefined ? q.rankedTrieAvgMs : '—'}
                    </td>
                    <td className="py-2 pl-3 font-mono text-right">
                      {q.speedup ? `${q.speedup}x` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeTier.typoBenchmark && (
            <div className="pt-4 border-t border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                Typo-Tolerance Benchmark (Separate from Exact Prefix)
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Max edit distance 1 ({activeTier.typoBenchmark.measuredIterationsPerQuery}{' '}
                iterations/query)
              </p>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Query</th>
                    <th className="py-2 px-3">Matches</th>
                    <th className="py-2 px-3">Linear Typo (ms)</th>
                    <th className="py-2 px-3">Trie Typo (ms)</th>
                    <th className="py-2 pl-3 text-right">Speedup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeTier.typoBenchmark.queries.map((q) => (
                    <tr key={q.prefix} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-mono font-medium text-slate-900">
                        "{q.prefix}"
                      </td>
                      <td className="py-2 px-3">{q.matchCount.toLocaleString()}</td>
                      <td className="py-2 px-3 font-mono">{q.linearAvgMs}</td>
                      <td className="py-2 px-3 font-mono">{q.trieAvgMs}</td>
                      <td className="py-2 pl-3 font-mono text-right">
                        {q.speedup ? `${q.speedup}x` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function MetricBox({ label, value, sub }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200 p-3.5">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-bold text-slate-900 mt-0.5">{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}
    </div>
  );
}
