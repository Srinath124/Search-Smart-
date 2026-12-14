(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  function renderProductDetailsPage(mainEl, id) {
    const { escapeHtml, resolveAssetUrl } = SS.utils;
    const { fetchProductById, getDiscountedPrice } = SS.api;

    let active = true;
    let quantity = 1;

    mainEl.innerHTML = `
      <div class="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <div class="h-80 rounded-lg bg-slate-200/70"></div>
      </div>
    `;

    fetchProductById(id)
      .then((data) => {
        if (!active) return;
        const product = data?.product;
        if (!product) {
          throw new Error('Product not found');
        }

        const finalPrice = getDiscountedPrice(product.price, product.discount);
        const inStock = product.stock > 0;
        const safeName = escapeHtml(product.name);
        const safeBrand = escapeHtml(product.brand);
        const safeCategory = escapeHtml(product.category);
        const safeDesc = escapeHtml(product.description);
        const safeImage = escapeHtml(resolveAssetUrl(product.image));

        mainEl.innerHTML = `
          <div class="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
            <div class="flex items-center gap-2 text-xs text-slate-500">
              <a href="#/" class="hover:text-slate-900">Search</a>
              <span>/</span>
              <a
                href="#/products?category=${encodeURIComponent(product.category)}"
                class="hover:text-slate-900"
              >
                ${safeCategory}
              </a>
              <span>/</span>
              <span class="text-slate-900 font-medium truncate">${safeName}</span>
            </div>

            <div class="bg-white rounded-lg border border-slate-200 overflow-hidden grid md:grid-cols-12">
              <div class="md:col-span-5 bg-slate-50 p-8 flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-200">
                <img
                  src="${safeImage}"
                  alt="${safeName}"
                  class="w-full max-w-xs h-56 object-contain"
                />
              </div>

              <div class="md:col-span-7 p-6 flex flex-col justify-between space-y-5">
                <div class="space-y-3">
                  <div class="flex items-center gap-2 text-xs text-slate-500">
                    <span class="font-medium text-slate-800">${safeBrand}</span>
                    <span>&bull;</span>
                    <span>${safeCategory}</span>
                    <span class="ml-auto font-mono text-slate-400">#${escapeHtml(product.id)}</span>
                  </div>

                  <h1 class="text-xl sm:text-2xl font-bold text-slate-900">${safeName}</h1>

                  <div class="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span>Rating: ${product.rating} / 5.0</span>
                    <span>&bull;</span>
                    <span>
                      ${inStock ? `In stock (${product.stock} units)` : 'Out of stock'}
                    </span>
                    ${
                      product.frequency > 0
                        ? `
                          <span>&bull;</span>
                          <span>Search selections: ${product.frequency}</span>
                        `
                        : ''
                    }
                  </div>

                  <div class="pt-1 flex items-baseline gap-2.5">
                    <span class="text-2xl font-bold text-slate-900">$${finalPrice}</span>
                    ${
                      product.discount > 0
                        ? `
                          <span class="text-sm text-slate-400 line-through">$${product.price}</span>
                          <span class="text-xs text-slate-600">Save ${product.discount}%</span>
                        `
                        : ''
                    }
                  </div>

                  <div class="pt-3 border-t border-slate-100">
                    <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
                      Description
                    </h2>
                    <p class="text-sm text-slate-700 leading-relaxed">${safeDesc}</p>
                  </div>
                </div>

                <div class="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                  <div class="inline-flex items-center border border-slate-300 rounded-md overflow-hidden">
                    <button
                      type="button"
                      id="detail-qty-dec"
                      class="px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      -
                    </button>
                    <span
                      id="detail-qty-value"
                      class="px-3.5 py-2 text-sm font-medium text-slate-900 bg-slate-50"
                    >
                      1
                    </span>
                    <button
                      type="button"
                      id="detail-qty-inc"
                      class="px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    id="detail-add-cart-btn"
                    ${!inStock ? 'disabled' : ''}
                    class="flex-1 py-2.5 px-5 rounded-md bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-medium transition-colors"
                  >
                    Add to Cart - $${(finalPrice * quantity).toFixed(2)}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;

        const qtyValueEl = document.getElementById('detail-qty-value');
        const addBtn = document.getElementById('detail-add-cart-btn');

        function syncQtyUi() {
          if (qtyValueEl) qtyValueEl.textContent = String(quantity);
          if (addBtn) {
            addBtn.textContent = `Add to Cart - $${(finalPrice * quantity).toFixed(2)}`;
          }
        }

        document.getElementById('detail-qty-dec')?.addEventListener('click', () => {
          quantity = Math.max(1, quantity - 1);
          syncQtyUi();
        });

        document.getElementById('detail-qty-inc')?.addEventListener('click', () => {
          quantity = Math.min(product.stock || 99, quantity + 1);
          syncQtyUi();
        });

        addBtn?.addEventListener('click', () => {
          SS.cart.addToCart(product, quantity);
          SS.cart.openCart();
        });
      })
      .catch((err) => {
        if (!active) return;
        mainEl.innerHTML = `
          <div class="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
            <h1 class="text-xl font-bold text-slate-900">Product Not Found</h1>
            <p class="text-sm text-slate-500 mt-2">${escapeHtml(
              err.message || 'Product not found'
            )}</p>
            <a
              href="#/products"
              class="inline-block mt-5 px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
            >
              Back to Products
            </a>
          </div>
        `;
      });

    return () => {
      active = false;
    };
  }

  SS.pages = SS.pages || {};
  SS.pages.renderProductDetailsPage = renderProductDetailsPage;
})(window);
