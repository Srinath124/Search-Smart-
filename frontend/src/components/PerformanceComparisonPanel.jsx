import { useEffect, useState } from 'react';
import { fetchLiveBenchmarkComparison } from '../services/api';

const ALGORITHM_LABELS = {
  trie: 'Trie Search',
  linear: 'Linear Search',
};

export default function PerformanceComparisonPanel({
  activeAlgorithm = 'trie',
  liveExecutionTimeMs = null,
  isLiveLoading = false,
}) {
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadComparison = (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');

    fetchLiveBenchmarkComparison(forceRefresh)
      .then((data) => {
        setComparison(data);
        setLoading(false);
        setRefreshing(false);
      })
      .catch((err) => {
        setError(err.message || 'Unable to run benchmark comparison');
        setLoading(false);
        setRefreshing(false);
      });
  };

  useEffect(() => {
    loadComparison(false);
  }, []);

  const activeLabel = ALGORITHM_LABELS[activeAlgorithm] || 'Trie Search';

  const maxAvgMs = comparison
    ? Math.max(comparison.avgLinearMs || 0, comparison.avgTrieMs || 0, 0.0001)
    : 1;
  const trieBarWidth = comparison
    ? Math.min(100, Math.max(2, (comparison.avgTrieMs / maxAvgMs) * 100))
    : 0;
  const linearBarWidth = comparison
    ? Math.min(100, Math.max(2, (comparison.avgLinearMs / maxAvgMs) * 100))
    : 0;

  return (
    <section
      aria-label="Performance comparison"
      className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
          <span>
            Selected Algorithm: <strong className="text-slate-900">{activeLabel}</strong>
          </span>
          <span>
            Current query execution:{' '}
            <strong className="font-mono text-slate-900">
              {isLiveLoading
                ? 'Measuring...'
                : liveExecutionTimeMs !== null
                  ? `${liveExecutionTimeMs} ms`
                  : '—'}
            </strong>
          </span>
        </div>

        <button
          type="button"
          disabled={loading || refreshing}
          onClick={() => loadComparison(true)}
          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-medium text-slate-700 transition-colors"
        >
          {refreshing ? 'Comparing...' : 'Compare Performance'}
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-slate-500 py-2">
          Running paired Trie vs Linear benchmark on live catalog...
        </div>
      ) : error ? (
        <div className="text-xs text-rose-600 py-1">{error}</div>
      ) : comparison ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Paired Benchmark Comparison (Average)
            </div>
            <div className="text-sm font-semibold text-slate-900">
              {comparison.comparisonSummary}
            </div>
          </div>

          <div className="space-y-2">
            {/* Trie average row */}
            <div className="flex items-center gap-3 text-xs">
              <span
                className={`w-28 shrink-0 ${
                  activeAlgorithm === 'trie'
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                Trie Search
              </span>
              <div className="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
                <div
                  className="h-full bg-slate-800 rounded transition-all duration-300"
                  style={{ width: `${trieBarWidth}%` }}
                />
              </div>
              <span className="w-24 text-right font-mono text-slate-800">
                {comparison.avgTrieMs} ms
              </span>
            </div>

            {/* Linear average row */}
            <div className="flex items-center gap-3 text-xs">
              <span
                className={`w-28 shrink-0 ${
                  activeAlgorithm === 'linear'
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                Linear Search
              </span>
              <div className="flex-1 bg-slate-100 rounded h-2.5 overflow-hidden">
                <div
                  className="h-full bg-slate-400 rounded transition-all duration-300"
                  style={{ width: `${linearBarWidth}%` }}
                />
              </div>
              <span className="w-24 text-right font-mono text-slate-800">
                {comparison.avgLinearMs} ms
              </span>
            </div>
          </div>

          <div className="pt-1 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>
              Dataset: {comparison.datasetSize.toLocaleString()} products ·{' '}
              {comparison.measuredIterationsPerQuery} iterations/prefix across{' '}
              {comparison.prefixesTested.length} prefixes
            </span>
            <span>
              Equivalence: {comparison.equivalenceVerified ? 'Verified' : 'Mismatch'}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
