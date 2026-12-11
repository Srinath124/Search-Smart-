import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchTrie } from '../services/api';
import SearchSuggestions from './SearchSuggestions';

export default function SearchBar({ initialQuery = '' }) {
  const [query, setQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState([]);
  const [normalizedPrefix, setNormalizedPrefix] = useState('');
  const [totalMatches, setTotalMatches] = useState(0);
  const [executionTimeMs, setExecutionTimeMs] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Real-time Trie prefix search on input change
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setTotalMatches(0);
      setNormalizedPrefix('');
      setExecutionTimeMs(null);
      setIsLoading(false);
      setActiveIndex(-1);
      return undefined;
    }

    const controller = new AbortController();
    setIsLoading(true);

    searchTrie(query, 8, controller.signal)
      .then((data) => {
        setSuggestions(data.results || []);
        setTotalMatches(data.totalMatches || 0);
        setNormalizedPrefix(data.normalizedPrefix || trimmed.toLowerCase());
        setExecutionTimeMs(data.executionTimeMs ?? null);
        setIsLoading(false);
        setActiveIndex(-1);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [query]);

  const handleSelectProduct = (product) => {
    setIsOpen(false);
    setActiveIndex(-1);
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
    setQuery('');
    setSuggestions([]);
    setTotalMatches(0);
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

  return (
    <div ref={containerRef} className="relative w-full max-w-2xl">
      <div className="relative flex items-center">
        <span className="absolute left-3.5 text-slate-400 pointer-events-none">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </span>

        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (query.trim()) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search products via Trie (try: app, sam, apple mac, dell, sony)..."
          aria-label="Search products"
          aria-expanded={isOpen && Boolean(query.trim())}
          aria-autocomplete="list"
          className="w-full pl-11 pr-24 py-2.5 rounded-xl bg-white text-slate-900 placeholder-slate-400 border-2 border-transparent focus:border-amber-400 focus:outline-none shadow-sm text-sm"
        />

        <div className="absolute right-1.5 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={handleViewAllResults}
            className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-900 font-semibold text-xs rounded-lg transition-colors"
          >
            Search
          </button>
        </div>
      </div>

      {isOpen && query.trim() && (
        <SearchSuggestions
          query={query}
          normalizedPrefix={normalizedPrefix}
          suggestions={suggestions}
          totalMatches={totalMatches}
          executionTimeMs={executionTimeMs}
          isLoading={isLoading}
          activeIndex={activeIndex}
          onHoverIndex={setActiveIndex}
          onSelectProduct={handleSelectProduct}
          onViewAllResults={handleViewAllResults}
        />
      )}
    </div>
  );
}
