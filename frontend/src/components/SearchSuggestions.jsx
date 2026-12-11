import { getDiscountedPrice } from '../services/api';

function highlightPrefix(name, normalizedPrefix) {
  if (!normalizedPrefix) return name;
  const trimmedName = name.trim();
  const lower = trimmedName.toLowerCase();
  if (!lower.startsWith(normalizedPrefix)) {
    return trimmedName;
  }
  const matchLen = normalizedPrefix.length;
  return (
    <>
      <span className="font-bold text-indigo-700 bg-indigo-50 rounded px-0.5">
        {trimmedName.slice(0, matchLen)}
      </span>
      <span>{trimmedName.slice(matchLen)}</span>
    </>
  );
}

export default function SearchSuggestions({
  query,
  normalizedPrefix,
  suggestions,
  totalMatches,
  executionTimeMs,
  isLoading,
  activeIndex,
  onHoverIndex,
  onSelectProduct,
  onViewAllResults,
}) {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    return null;
  }

  return (
    <div
      role="listbox"
      aria-label="Search suggestions"
      className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
    >
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-xs text-slate-600">
        <span>
          {isLoading ? (
            'Searching Trie index...'
          ) : (
            <>
              Trie prefix match for <strong className="text-slate-900">"{normalizedPrefix}"</strong>
              {' · '}
              <span className="font-semibold text-indigo-700">
                {totalMatches.toLocaleString()} {totalMatches === 1 ? 'product' : 'products'}
              </span>
            </>
          )}
        </span>
        {executionTimeMs !== null && !isLoading && (
          <span className="font-mono text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
            Trie: {executionTimeMs} ms
          </span>
        )}
      </div>

      {!isLoading && suggestions.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-sm font-medium text-slate-800">
            No products found matching "{trimmedQuery}"
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Trie prefix lookup checks product names from the start (e.g. "app", "sam", "dell", "sony").
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
          {suggestions.map((product, index) => {
            const isActive = index === activeIndex;
            const finalPrice = getDiscountedPrice(product.price, product.discount);

            return (
              <li
                key={product.id}
                role="option"
                aria-selected={isActive}
                onMouseEnter={() => onHoverIndex(index)}
                onMouseDown={(e) => {
                  // Prevent input blur before selection fires
                  e.preventDefault();
                  onSelectProduct(product);
                }}
                className={`px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isActive ? 'bg-indigo-50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={product.image}
                    alt={product.category}
                    className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0">
                    <div className="text-sm text-slate-900 truncate">
                      {highlightPrefix(product.name, normalizedPrefix)}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <span>{product.category}</span>
                      <span>•</span>
                      <span>{product.brand}</span>
                      <span>•</span>
                      <span className="text-amber-600 font-medium">★ {product.rating}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-bold text-slate-900">${finalPrice}</div>
                  {product.discount > 0 && (
                    <div className="text-[11px] text-emerald-600 font-medium">
                      {product.discount}% off
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!isLoading && totalMatches > 0 && (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onViewAllResults();
          }}
          className="w-full px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center justify-between border-t border-indigo-100 transition-colors"
        >
          <span>
            View all {totalMatches.toLocaleString()} results for "{trimmedQuery}"
          </span>
          <span>Press Enter →</span>
        </button>
      )}
    </div>
  );
}
