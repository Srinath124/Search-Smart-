import { getDiscountedPrice } from '../services/api';

function compactString(value) {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/\s+/g, '') : '';
}

/**
 * Highlights the matched prefix in the original product name, supporting
 * space-omitted queries (e.g., "appleiphone" highlights "Apple iPhone").
 */
function highlightPrefix(name, normalizedPrefix, isExactMatch) {
  if (!isExactMatch || !normalizedPrefix) {
    return name;
  }

  const trimmedName = name.trim();
  if (!compactString(trimmedName).startsWith(normalizedPrefix)) {
    return trimmedName;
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
    return trimmedName;
  }

  return (
    <>
      <span className="font-semibold text-slate-950 bg-slate-100 rounded px-0.5">
        {trimmedName.slice(0, splitIndex)}
      </span>
      <span>{trimmedName.slice(splitIndex)}</span>
    </>
  );
}

export default function SearchSuggestions({
  query,
  algorithmLabel,
  normalizedPrefix,
  suggestions,
  totalMatches,
  matchType,
  typoCorrected,
  didYouMean,
  executionTimeMs,
  isLoading,
  error,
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
      className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden"
    >
      {/* Timing & Match Summary Header */}
      <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          {isLoading ? (
            `Searching with ${algorithmLabel}...`
          ) : error ? (
            <span className="text-rose-600">{error}</span>
          ) : (
            <>
              <strong className="text-slate-900">{algorithmLabel}</strong>
              {' · '}
              <span>
                {totalMatches.toLocaleString()} {totalMatches === 1 ? 'match' : 'matches'}
              </span>
            </>
          )}
        </span>

        {executionTimeMs !== null && !isLoading && (
          <span className="font-mono text-[11px] text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
            Execution: {executionTimeMs} ms
          </span>
        )}
      </div>

      {/* Typo Correction Notice */}
      {!isLoading && !error && typoCorrected && suggestions.length > 0 && (
        <div className="px-3.5 py-1.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>
            <strong>Did you mean</strong>{' '}
            {didYouMean ? (
              <span className="font-semibold">"{didYouMean}"</span>
            ) : (
              'these results'
            )}
            ? Showing closest matches for "{trimmedQuery}".
          </span>
          <span className="text-[11px] text-amber-700 shrink-0">1-typo match</span>
        </div>
      )}

      {!isLoading && !error && suggestions.length === 0 ? (
        <div className="px-4 py-5 text-center">
          <p className="text-sm font-medium text-slate-800">
            No products found matching "{trimmedQuery}"
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Try a product name, category, or prefix such as "app", "electronics", "phone", or "dell".
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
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
                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={product.image}
                    alt={product.category}
                    className="w-9 h-9 rounded object-cover bg-slate-50 shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0">
                    <div className="text-sm text-slate-900 truncate">
                      {highlightPrefix(
                        product.name,
                        normalizedPrefix,
                        product.matchSource
                          ? product.matchSource === 'exact' ||
                              product.matchSource === 'prefix'
                          : matchType === 'exact'
                      )}
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span>{product.category}</span>
                      <span>·</span>
                      <span>{product.brand}</span>
                      {product.matchSource === 'category' && (
                        <>
                          <span>·</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-700">
                            Category match
                          </span>
                        </>
                      )}
                      {product.frequency > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-slate-600">
                            {product.frequency} {product.frequency === 1 ? 'select' : 'selects'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-semibold text-slate-900">${finalPrice}</div>
                  {product.discount > 0 && (
                    <div className="text-[11px] text-slate-500">
                      {product.discount}% off
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!isLoading && !error && totalMatches > 0 && (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onViewAllResults();
          }}
          className="w-full px-3.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium flex items-center justify-between border-t border-slate-200 transition-colors"
        >
          <span>
            View all {totalMatches.toLocaleString()} results for "{trimmedQuery}"
          </span>
          <span>Enter →</span>
        </button>
      )}
    </div>
  );
}
