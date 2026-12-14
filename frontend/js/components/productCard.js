(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  function renderProductCardHtml(product) {
    const { escapeHtml, resolveAssetUrl } = SS.utils;
    const { getDiscountedPrice } = SS.api;

    const finalPrice = getDiscountedPrice(product.price, product.discount);
    const safeName = escapeHtml(product.name);
    const safeBrand = escapeHtml(product.brand);
    const safeCategory = escapeHtml(product.category);
    const safeImage = escapeHtml(resolveAssetUrl(product.image));
    const safeId = encodeURIComponent(product.id);

    return `
      <div class="bg-white rounded-lg border border-slate-200 flex flex-col overflow-hidden hover:border-slate-300 transition-colors">
        <a
          href="#/products/${safeId}"
          class="relative bg-slate-50 p-4 flex items-center justify-center border-b border-slate-100"
        >
          <img
            src="${safeImage}"
            alt="${safeName}"
            loading="lazy"
            class="h-28 w-full object-contain"
          />
          ${
            product.discount > 0
              ? `<span class="absolute top-2.5 left-2.5 bg-white text-slate-700 text-[11px] font-medium px-2 py-0.5 rounded border border-slate-200">${product.discount}% off</span>`
              : ''
          }
        </a>

        <div class="p-3.5 flex flex-col flex-1">
          <div class="text-[11px] text-slate-500">
            ${safeBrand} &bull; ${safeCategory}
          </div>

          <a
            href="#/products/${safeId}"
            class="mt-1 text-sm font-medium text-slate-900 hover:underline line-clamp-2 min-h-[2.5rem]"
          >
            ${safeName}
          </a>

          <div class="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Rating ${product.rating}</span>
            <span>${product.stock > 0 ? 'In stock' : 'Out of stock'}</span>
          </div>

          <div class="mt-2.5 flex items-baseline gap-2">
            <span class="text-base font-semibold text-slate-900">$${finalPrice}</span>
            ${
              product.discount > 0
                ? `<span class="text-xs text-slate-400 line-through">$${product.price}</span>`
                : ''
            }
          </div>

          <div class="mt-3 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 mt-auto">
            <button
              type="button"
              data-add-cart-id="${escapeHtml(product.id)}"
              class="px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors bg-slate-900 hover:bg-slate-800 text-white"
            >
              Add to Cart
            </button>

            <a
              href="#/products/${safeId}"
              class="px-2.5 py-1.5 rounded-md text-xs font-medium text-center border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Details
            </a>
          </div>
        </div>
      </div>
    `;
  }

  function renderProductGrid(container, products) {
    if (!container) return;
    const byId = new Map(products.map((p) => [String(p.id), p]));

    container.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4';
    container.innerHTML = products.map(renderProductCardHtml).join('');

    container.onclick = (event) => {
      const btn = event.target.closest('button[data-add-cart-id]');
      if (!btn) return;
      const productId = btn.getAttribute('data-add-cart-id');
      const product = byId.get(productId);
      if (!product) return;

      SS.cart.addToCart(product, 1);

      btn.textContent = 'Added';
      btn.className =
        'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors bg-emerald-700 text-white';

      if (btn._addedTimer) {
        global.clearTimeout(btn._addedTimer);
      }
      btn._addedTimer = global.setTimeout(() => {
        btn.textContent = 'Add to Cart';
        btn.className =
          'px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors bg-slate-900 hover:bg-slate-800 text-white';
      }, 1100);
    };
  }

  SS.components = SS.components || {};
  SS.components.renderProductGrid = renderProductGrid;
})(window);
