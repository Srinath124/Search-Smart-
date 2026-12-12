import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  recordProductSelection,
  searchLinear,
  searchTrie,
} from '../services/api';
import SearchSuggestions from './SearchSuggestions';

const ALGORITHM_LABELS = {
  trie: 'Trie Search',
  linear: 'Linear Search',
};

export default function SearchBar({
  initialQuery = '',
  externalQuery,
  algorithm: controlledAlgorithm,
  onAlgorithmChange,
  onSearchResult,
  autoFocus = false,
}) {
  const [internalQuery, setInternalQuery] = useState(initialQuery);
  const [internalAlgorithm, setInternalAlgorithm] = useState('trie');
  const [suggestions, setSuggestions] = useState([]);
  const [normalizedPrefix, setNormalizedPrefix] = useState('');
  const [totalMatches, setTotalMatches] = useState(0);
  const [matchType, setMatchType] = useState('none');
  const [typoCorrected, setTypoCorrected] = useState(false);
  const [didYouMean, setDidYouMean] = useState(null);
  const [executionTimeMs, setExecutionTimeMs] = useState(null);
  const [roundTripTimeMs, setRoundTripTimeMs] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  const algorithm = controlledAlgorithm || internalAlgorithm;
  const query = externalQuery !== undefined ? externalQuery : internalQuery;

  const setQueryValue = (nextValue) => {
    setInternalQuery(nextValue);
  };

  useEffect(() => {
    setInternalQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (externalQuery !== undefined) {
      setInternalQuery(externalQuery);
      if (externalQuery.trim()) {
        setIsOpen(true);
      }
    }
  }, [externalQuery]);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  // Close suggestions dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Execute ONLY the currently selected algorithm on query or algorithm change
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setTotalMatches(0);
      setNormalizedPrefix('');
      setMatchType('none');
      setTypoCorrected(false);
      setDidYouMean(null);
      setExecutionTimeMs(null);
      setRoundTripTimeMs(null);
      setIsLoading(false);
      setError('');
      setActiveIndex(-1);
      onSearchResult?.({
        algorithm,
        query: '',
        executionTimeMs: null,
        roundTripTimeMs: null,
        isLoading: false,
      });
      return undefined;
    }

    const controller = new AbortController();
    // Reset displayed execution time and show loading state while the new search runs
    setIsLoading(true);
    setExecutionTimeMs(null);
    setRoundTripTimeMs(null);
    setError('');
    onSearchResult?.({
      algorithm,
      query,
      executionTimeMs: null,
      roundTripTimeMs: null,
      isLoading: true,
    });

    const searchFn = algorithm === 'linear' ? searchLinear : searchTrie;
    const requestStartMs = performance.now();

    searchFn(query, 8, controller.signal)
      .then((data) => {
        const elapsedRoundTripMs = Number(
          (performance.now() - requestStartMs).toFixed(2)
        );
        const serverExecutionMs = data.executionTimeMs ?? null;

        setSuggestions(data.results || []);
        setTotalMatches(data.totalMatches || 0);
        setNormalizedPrefix(data.normalizedPrefix || trimmed.toLowerCase());
        setMatchType(data.matchType || 'none');
        setTypoCorrected(Boolean(data.typoCorrected));
        setDidYouMean(data.didYouMean || null);
        setExecutionTimeMs(serverExecutionMs);
        setRoundTripTimeMs(elapsedRoundTripMs);
        setIsLoading(false);
        setActiveIndex(-1);

        onSearchResult?.({
          algorithm,
          query,
          executionTimeMs: serverExecutionMs,
          roundTripTimeMs: elapsedRoundTripMs,
          totalMatches: data.totalMatches || 0,
          isLoading: false,
        });
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Search failed');
          setIsLoading(false);
          onSearchResult?.({
            algorithm,
            query,
            executionTimeMs: null,
            roundTripTimeMs: null,
            isLoading: false,
          });
        }
      });

    return () => controller.abort();
  }, [query, algorithm]);

  const handleAlgorithmChange = (nextAlgo) => {
    if (onAlgorithmChange) {
      onAlgorithmChange(nextAlgo);
    } else {
      setInternalAlgorithm(nextAlgo);
    }
    if (query.trim()) {
      setIsOpen(true);
    }
  };

  const handleSelectProduct = (product) => {
    setIsOpen(false);
    setActiveIndex(-1);
    // Increment search frequency only when a product selection occurs (never on keystrokes)
    recordProductSelection(product.id).catch(() => {});
    navigate(`/products/${product.id}`);
  };

  const handleViewAllResults = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setIsOpen(false);
    setActiveIndex(-1);
    navigate(`/products?prefix=${encodeURIComponent(trimmed)}`);
  };

  const handleClear = () => {
    setQueryValue('');
    setSuggestions([]);
    setTotalMatches(0);
    setExecutionTimeMs(null);
    setRoundTripTimeMs(null);
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === 'ArrowDown') {
      if (!isOpen && query.trim()) {
        setIsOpen(true);
      }
      if (suggestions.length > 0) {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      if (suggestions.length > 0) {
        event.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (isOpen && activeIndex >= 0 && suggestions[activeIndex]) {
        handleSelectProduct(suggestions[activeIndex]);
      } else {
        handleViewAllResults();
      }
    }
  };

  const algorithmLabel = ALGORITHM_LABELS[algorithm] || 'Trie Search';

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="flex flex-col sm:flex-row gap-2">
        {/* Search Input */}
        <div className="relative flex-1 flex items-center">
          <span className="absolute left-3.5 text-slate-400 pointer-events-none">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQueryValue(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => {
              if (query.trim()) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search products or categories (e.g. app, electronics, phone, sumsung)..."
            aria-label="Search products"
            aria-expanded={isOpen && Boolean(query.trim())}
            aria-autocomplete="list"
            className="w-full pl-10 pr-24 py-2.5 rounded-lg bg-white text-slate-900 placeholder-slate-400 border border-slate-300 focus:border-slate-900 focus:outline-none text-sm"
          />

          <div className="absolute right-1.5 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear search"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            )}
            <button
              type="button"
              onClick={handleViewAllResults}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs rounded-md transition-colors"
            >
              Search
            </button>
          </div>
        </div>

        {/* Algorithm Selection Dropdown (exactly two options) */}
        <div className="sm:w-44 shrink-0">
          <label htmlFor="search-algorithm-select" className="sr-only">
            Search Algorithm
          </label>
          <select
            id="search-algorithm-select"
            aria-label="Search Algorithm"
            value={algorithm}
            onChange={(e) => handleAlgorithmChange(e.target.value)}
            className="w-full h-full px-3 py-2.5 rounded-lg bg-white border border-slate-300 text-sm font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
          >
            <option value="trie">Trie Search</option>
            <option value="linear">Linear Search</option>
          </select>
        </div>
      </div>

      {/* Compact Execution Time & Active Algorithm Indicator */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-0.5">
        <div>
          Algorithm: <strong className="text-slate-900">{algorithmLabel}</strong>
        </div>
        <div className="flex items-center gap-3 font-mono">
          {isLoading ? (
            <span className="text-slate-500">Measuring algorithm execution...</span>
          ) : executionTimeMs !== null ? (
            <>
              <span>
                Search execution time:{' '}
                <strong className="text-slate-900">{executionTimeMs} ms</strong>
              </span>
              {roundTripTimeMs !== null && (
                <span className="text-slate-400">
                  (Round-trip: {roundTripTimeMs} ms)
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400">Search execution time: —</span>
          )}
        </div>
      </div>

      {isOpen && query.trim() && (
        <SearchSuggestions
          query={query}
          algorithmLabel={algorithmLabel}
          normalizedPrefix={normalizedPrefix}
          suggestions={suggestions}
          totalMatches={totalMatches}
          matchType={matchType}
          typoCorrected={typoCorrected}
          didYouMean={didYouMean}
          executionTimeMs={executionTimeMs}
          isLoading={isLoading}
          error={error}
          activeIndex={activeIndex}
          onHoverIndex={setActiveIndex}
          onSelectProduct={handleSelectProduct}
          onViewAllResults={handleViewAllResults}
        />
      )}
    </div>
  );
}
