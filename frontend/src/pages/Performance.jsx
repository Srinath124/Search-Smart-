import { useEffect, useState } from 'react';
import {
  fetchBenchmarkReport,
  searchLinear,
  searchTrie,
} from '../services/api';

function LatencyBarPair({ label, subtitle, linearMs, trieMs, maxScaleMs }) {
  const safeMax = Math.max(maxScaleMs, linearMs, trieMs, 0.001);
  const linearPct = Math.min(100, Math.max(2, (linearMs / safeMax) * 100));
  const triePct = Math.min(100, Math.max(1.5, (trieMs / safeMax) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <div>
          <span className="font-bold text-slate-900">{label}</span>
          {subtitle && <span className="ml-2 text-slate-500">{subtitle}</span>}
        </div>
        <span className="font-mono text-indigo-700 font-semibold">
          {(linearMs / Math.max(trieMs, 0.0001)).toFixed(1)}x faster
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-14 text-[11px] font-medium text-rose-700">Linear</span>
          <div className="flex-1 bg-slate-100 rounded-full h-3 overflow-hidden">
            <div
              className="h-full bg-rose-500 rounded-full transition-all duration-300"
              style={{ width: `${linearPct}%` }}
            />
          </div>
          <span className="w-24 text-right font-mono text-[11px] text-slate-700">
            {linearMs} ms
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-14 text-[11px] font-medium text-emerald-700">Trie</span>
          <div className="flex-1 bg-slate-100 rounded-full h-3 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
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

  // Live query comparator state
  const [livePrefix, setLivePrefix] = useState('app');
  const [liveComparison, setLiveComparison] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);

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

  const runLiveComparison = (prefixToTest) => {
    setLiveLoading(true);
    Promise.all([searchTrie(prefixToTest, 10), searchLinear(prefixToTest, 10)])
      .then(([trieRes, linearRes]) => {
        setLiveComparison({
          prefix: prefixToTest,
          trie: trieRes,
          linear: linearRes,
          speedup: (
            linearRes.executionTimeMs / Math.max(trieRes.executionTimeMs, 0.0001)
          ).toFixed(2),
        });
        setLiveLoading(false);
      })
      .catch(() => setLiveLoading(false));
  };

  useEffect(() => {
    runLiveComparison('app');
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="h-32 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!benchmark?.generated) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-8 space-y-4">
          <h1 className="text-2xl font-black text-slate-900">
            Search Performance — Benchmarking Not Run Yet
          </h1>
          <p className="text-sm text-slate-700">
            {benchmark?.message ||
              'Benchmark results have not been generated yet. No performance metrics are fabricated.'}
          </p>
          <div className="bg-slate-950 text-emerald-300 font-mono text-xs p-4 rounded-xl">
            cd SearchSmart/backend && npm run benchmark
          </div>
          {benchmark?.liveCatalog && (
            <p className="text-xs text-slate-600">
              Live catalog status: {benchmark.liveCatalog.indexedProducts.toLocaleString()} products indexed across{' '}
              {benchmark.liveCatalog.totalNodes.toLocaleString()} Trie nodes in{' '}
              {benchmark.liveCatalog.trieBuildTimeMs} ms.
            </p>
          )}
        </div>
      </div>
    );
  }

  const datasets = benchmark.datasets || [];
  const activeTier =
    datasets.find((d) => d.datasetSize === selectedTierSize) || benchmark.primarySummary;
  const maxDatasetLinearMs = Math.max(...datasets.map((d) => d.avgLinearMs), 1);
  const maxQueryLinearMs = Math.max(
    ...(activeTier?.queries || []).map((q) => q.linearAvgMs),
    1
  );
  const totalMatchesInTier = (activeTier?.queries || []).reduce(
    (sum, q) => sum + q.matchCount,
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-1 rounded-md bg-indigo-100 text-indigo-800 text-xs font-bold uppercase tracking-wider">
            Algorithm Benchmark Telemetry
          </span>
          <h1 className="text-3xl font-black text-slate-900 mt-2">Search Performance</h1>
          <p className="text-sm text-slate-600 mt-1">
            Empirical measurements from <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">backend/benchmark.js</code>{' '}
            using <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">process.hrtime.bigint()</code> on{' '}
            {new Date(benchmark.generatedAt).toLocaleString()}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="tier-select" className="text-xs font-semibold text-slate-600">
            Dataset Tier:
          </label>
          <select
            id="tier-select"
            value={activeTier.datasetSize}
            onChange={(e) => setSelectedTierSize(Number(e.target.value))}
            className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm font-semibold text-slate-800"
          >
            {datasets.map((d) => (
              <option key={d.datasetSize} value={d.datasetSize}>
                {d.datasetSize.toLocaleString()} products
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <MetricCard
          label="Products Indexed"
          value={activeTier.datasetSize.toLocaleString()}
          sub={`Live catalog: ${benchmark.liveCatalog.indexedProducts.toLocaleString()}`}
        />
        <MetricCard
          label="Trie Construction"
          value={`${activeTier.trieBuildTimeMs} ms`}
          sub={`${activeTier.trieTotalNodes.toLocaleString()} Trie nodes`}
        />
        <MetricCard
          label="Linear Avg Latency"
          value={`${activeTier.avgLinearMs} ms`}
          sub="O(N × L) full scan"
          tone="rose"
        />
        <MetricCard
          label="Trie Avg Latency"
          value={`${activeTier.avgTrieMs} ms`}
          sub="O(P + K) lookup"
          tone="emerald"
        />
        <MetricCard
          label="Average Speedup"
          value={`${activeTier.overallSpeedup}×`}
          sub="Linear / Trie"
          tone="indigo"
        />
        <MetricCard
          label="Matching Products"
          value={totalMatchesInTier.toLocaleString()}
          sub={`Across ${activeTier.queries.length} test queries`}
        />
      </div>

      {/* Live API Query Tester */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Live Backend Query Comparison ({benchmark.liveCatalog.indexedProducts.toLocaleString()} Products)
            </h2>
            <p className="text-xs text-slate-500">
              Executes <code className="font-mono">/api/search/trie</code> and{' '}
              <code className="font-mono">/api/search/linear</code> side-by-side on the live Express server.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runLiveComparison(livePrefix);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={livePrefix}
              onChange={(e) => setLivePrefix(e.target.value)}
              placeholder="Enter prefix (e.g. app)"
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={liveLoading}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
            >
              {liveLoading ? 'Running...' : 'Run Live Query'}
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {['a', 'ap', 'app', 'sam', 'samsung', 'iph', 'dell'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setLivePrefix(p);
                runLiveComparison(p);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-xs font-mono text-slate-700 hover:text-indigo-700"
            >
              "{p}"
            </button>
          ))}
        </div>

        {liveComparison && (
          <div className="grid sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Normalized Prefix</div>
              <div className="text-base font-bold font-mono text-slate-900 mt-0.5">
                "{liveComparison.trie.normalizedPrefix || '(empty)'}"
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Matching Products (K)</div>
              <div className="text-base font-bold text-slate-900 mt-0.5">
                {liveComparison.trie.totalMatches.toLocaleString()} (Equivalence:{' '}
                {liveComparison.trie.totalMatches === liveComparison.linear.totalMatches
                  ? 'Verified ✓'
                  : 'Mismatch'}
                )
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-xs text-emerald-700">Live Trie Latency</div>
              <div className="text-base font-black font-mono text-emerald-800 mt-0.5">
                {liveComparison.trie.executionTimeMs} ms
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-xs text-rose-700">Live Linear Latency ({liveComparison.speedup}× slower)</div>
              <div className="text-base font-black font-mono text-rose-800 mt-0.5">
                {liveComparison.linear.executionTimeMs} ms
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dataset Size Comparison: Chart + Table */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Latency Scaling by Dataset Size
            </h2>
            <p className="text-xs text-slate-500">
              Average query latency (ms) as catalog size grows from 1,000 to 50,000 products
            </p>
          </div>
          <div className="space-y-4 pt-2">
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

        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm overflow-x-auto">
          <h2 className="text-lg font-bold text-slate-900 mb-1">
            Dataset-Size Benchmark Comparison Table
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Trie construction is measured separately from average per-query lookup latency.
          </p>
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-3">Products (N)</th>
                <th className="py-2.5 px-3">Trie Build (ms)</th>
                <th className="py-2.5 px-3">Trie Nodes</th>
                <th className="py-2.5 px-3">Linear Avg (ms)</th>
                <th className="py-2.5 px-3">Trie Avg (ms)</th>
                <th className="py-2.5 pl-3 text-right">Speedup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {datasets.map((d) => (
                <tr
                  key={d.datasetSize}
                  onClick={() => setSelectedTierSize(d.datasetSize)}
                  className={`cursor-pointer transition-colors ${
                    d.datasetSize === activeTier.datasetSize
                      ? 'bg-indigo-50/70 font-semibold'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-2.5 pr-3 text-slate-900">{d.datasetSize.toLocaleString()}</td>
                  <td className="py-2.5 px-3 font-mono text-xs">{d.trieBuildTimeMs}</td>
                  <td className="py-2.5 px-3 font-mono text-xs">{d.trieTotalNodes.toLocaleString()}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-rose-700">{d.avgLinearMs}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-emerald-700">{d.avgTrieMs}</td>
                  <td className="py-2.5 pl-3 font-mono text-xs text-right text-indigo-700 font-bold">
                    {d.overallSpeedup}×
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Per-Prefix Search Query Comparison: Chart + Table */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Search Query Latency Chart ({activeTier.datasetSize.toLocaleString()} Products)
            </h2>
            <p className="text-xs text-slate-500">
              Bar chart comparing Linear Search vs Trie Search across prefix lengths
            </p>
          </div>
          <div className="space-y-4 pt-2">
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

        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm overflow-x-auto">
          <h2 className="text-lg font-bold text-slate-900 mb-1">
            Per-Prefix Query Breakdown ({activeTier.datasetSize.toLocaleString()} Products)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Warm-up runs: {activeTier.warmupIterations} · Measured iterations per query:{' '}
            {activeTier.measuredIterationsPerQuery}
          </p>
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-3">Prefix</th>
                <th className="py-2.5 px-3">Matches (K)</th>
                <th className="py-2.5 px-3">Linear Avg (ms)</th>
                <th className="py-2.5 px-3">Trie Avg (ms)</th>
                <th className="py-2.5 pl-3 text-right">Speedup</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeTier.queries.map((q) => (
                <tr key={q.prefix} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-mono font-bold text-slate-900">
                    "{q.prefix}"
                  </td>
                  <td className="py-2.5 px-3">{q.matchCount.toLocaleString()}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-rose-700">{q.linearAvgMs}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-emerald-700">{q.trieAvgMs}</td>
                  <td className="py-2.5 pl-3 font-mono text-xs text-right font-bold text-indigo-700">
                    {q.speedup.toLocaleString()}×
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Complexity & Tradeoff Explanation */}
      <section className="bg-slate-900 text-slate-100 rounded-2xl p-6 sm:p-8 grid md:grid-cols-3 gap-6">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
            Trie Lookup: O(P + K)
          </h3>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            Reaching the node for a prefix of length P takes O(P) Map lookups regardless of
            catalog size N, plus O(K) to retrieve the K matching product references. Non-existent
            prefixes terminate early in at most P steps.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-rose-400">
            Linear Search: O(N × L)
          </h3>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            Every query scans all N products and normalizes strings of average length L, causing
            query latency to grow linearly as the catalog expands from 1,000 to 50,000 items.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-amber-400">
            Memory & Indexing Tradeoff
          </h3>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            Building the Trie requires a one-time O(N × L) indexing pass and additional RAM
            for TrieNodes ({activeTier.trieTotalNodes.toLocaleString()} nodes at{' '}
            {activeTier.datasetSize.toLocaleString()} products), storing product IDs instead of
            duplicating full product records.
          </p>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value, sub, tone = 'slate' }) {
  const toneClasses = {
    slate: 'text-slate-900',
    rose: 'text-rose-700',
    emerald: 'text-emerald-700',
    indigo: 'text-indigo-700',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`text-2xl font-black mt-1 ${toneClasses[tone] || toneClasses.slate}`}>
        {value}
      </div>
      {sub && <div className="text-[11px] text-slate-400 mt-1">{sub}</div>}
    </div>
  );
}
