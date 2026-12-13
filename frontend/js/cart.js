(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});
  const STORAGE_KEY = 'searchsmart_cart_v1';

  let items = loadSavedItems();
  let isCartOpen = false;

  function loadSavedItems() {
    try {
      const saved = global.localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  function saveItems() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getSummary() {
    const { getDiscountedPrice } = SS.api;
    let itemCount = 0;
    let originalSubtotal = 0;
    let subtotal = 0;

    for (const item of items) {
      const unitPrice = getDiscountedPrice(item.price, item.discount);
      itemCount += item.quantity;
      originalSubtotal += item.price * item.quantity;
      subtotal += unitPrice * item.quantity;
    }

    const totalSavings = Math.max(0, originalSubtotal - subtotal);
    const totalPrice = subtotal;

    return {
      itemCount,
      originalSubtotal: Number(originalSubtotal.toFixed(2)),
      subtotal: Number(subtotal.toFixed(2)),
      totalSavings: Number(totalSavings.toFixed(2)),
      totalPrice: Number(totalPrice.toFixed(2)),
    };
  }

  function notify() {
    saveItems();
    renderCartDrawer();
  }

  function addToCart(product, quantity = 1) {
    if (!product || product.id === undefined) return;
    const existing = items.find((item) => item.id === product.id);
    if (existing) {
      items = items.map((item) =>
        item.id === product.id ? { ...item, quantity: item.quantity + quantity } : item
      );
    } else {
      items = [...items, { ...product, quantity }];
    }
    notify();
  }

  function removeFromCart(productId) {
    items = items.filter((item) => item.id !== productId);
    notify();
  }

  function increaseQuantity(productId) {
    items = items.map((item) =>
      item.id === productId ? { ...item, quantity: item.quantity + 1 } : item
    );
    notify();
  }

  function decreaseQuantity(productId) {
    items = items
      .map((item) =>
        item.id === productId ? { ...item, quantity: item.quantity - 1 } : item
      )
      .filter((item) => item.quantity > 0);
    notify();
  }

  function clearCart() {
    items = [];
    notify();
  }

  function openCart() {
    isCartOpen = true;
    renderCartDrawer();
  }

  function closeCart() {
    isCartOpen = false;
    renderCartDrawer();
  }

  function toggleCart() {
    isCartOpen = !isCartOpen;
    renderCartDrawer();
  }

  function renderCartDrawer() {
    const { escapeHtml, resolveAssetUrl } = SS.utils;
    const { getDiscountedPrice } = SS.api;
    const summary = getSummary();

    const navCountEl = document.getElementById('nav-cart-count');
    if (navCountEl) {
      navCountEl.textContent = String(summary.itemCount);
    }

    const drawerEl = document.getElementById('cart-drawer');
    const countLabelEl = document.getElementById('cart-item-count-label');
    const bodyEl = document.getElementById('cart-body');
    const footerEl = document.getElementById('cart-footer');
    if (!drawerEl || !countLabelEl || !bodyEl || !footerEl) return;

    drawerEl.classList.toggle('hidden', !isCartOpen);
    countLabelEl.textContent = `${summary.itemCount} ${
      summary.itemCount === 1 ? 'item' : 'items'
    } selected`;

    if (!isCartOpen) return;

    if (items.length === 0) {
      bodyEl.innerHTML = `
        <div class="text-center py-16">
          <div class="w-16 h-16 mx-auto rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
            <svg class="w-8 h-8" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2 9m12-9l2 9m-9 0a1 1 0 100-2 1 1 0 000 2zm8 0a1 1 0 100-2 1 1 0 000 2z" />
            </svg>
          </div>
          <p class="text-sm font-semibold text-slate-800">Your cart is empty</p>
          <p class="text-xs text-slate-500 mt-1 mb-5">
            Use the Trie search bar or browse categories to add items.
          </p>
          <a
            href="#/products"
            data-cart-close-nav="/products"
            class="inline-block px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-md"
          >
            Browse Products
          </a>
        </div>
      `;
      footerEl.innerHTML = '';
    } else {
      bodyEl.innerHTML = items
        .map((item) => {
          const unitPrice = getDiscountedPrice(item.price, item.discount);
          const lineTotal = (unitPrice * item.quantity).toFixed(2);
          const safeName = escapeHtml(item.name);
          const safeImg = escapeHtml(resolveAssetUrl(item.image));

          return `
            <div class="flex gap-3 p-3 rounded-xl border border-slate-200 bg-white">
              <img
                src="${safeImg}"
                alt="${safeName}"
                class="w-16 h-16 rounded-lg object-contain bg-slate-50 border border-slate-100 shrink-0"
              />
              <div class="flex-1 min-w-0">
                <a
                  href="#/products/${encodeURIComponent(item.id)}"
                  data-cart-close-nav="/products/${encodeURIComponent(item.id)}"
                  class="text-sm font-semibold text-slate-900 hover:text-indigo-700 line-clamp-1"
                >
                  ${safeName}
                </a>
                <div class="text-xs text-slate-500 mt-0.5">
                  $${unitPrice} each
                  ${
                    item.discount > 0
                      ? `<span class="ml-2 text-emerald-600 font-medium">(${item.discount}% off)</span>`
                      : ''
                  }
                </div>

                <div class="mt-2.5 flex items-center justify-between">
                  <div class="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      data-cart-dec="${escapeHtml(item.id)}"
                      aria-label="Decrease quantity of ${safeName}"
                      class="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      −
                    </button>
                    <span class="px-2.5 py-1 text-xs font-semibold text-slate-900 bg-slate-50">
                      ${item.quantity}
                    </span>
                    <button
                      type="button"
                      data-cart-inc="${escapeHtml(item.id)}"
                      aria-label="Increase quantity of ${safeName}"
                      class="px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                    >
                      +
                    </button>
                  </div>

                  <div class="flex items-center gap-3">
                    <span class="text-sm font-bold text-slate-900">$${lineTotal}</span>
                    <button
                      type="button"
                      data-cart-remove="${escapeHtml(item.id)}"
                      class="text-xs text-rose-600 hover:text-rose-700 font-medium"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      footerEl.innerHTML = `
        <div class="p-5 border-t border-slate-200 bg-slate-50 space-y-2.5">
          <div class="flex justify-between text-xs text-slate-600">
            <span>Subtotal (${summary.itemCount} items)</span>
            <span class="font-medium text-slate-900">$${summary.subtotal.toFixed(2)}</span>
          </div>
          ${
            summary.totalSavings > 0
              ? `
                <div class="flex justify-between text-xs text-emerald-700">
                  <span>Discount Savings</span>
                  <span class="font-semibold">−$${summary.totalSavings.toFixed(2)}</span>
                </div>
              `
              : ''
          }
          <div class="flex justify-between text-xs text-slate-600">
            <span>Shipping</span>
            <span class="font-medium text-emerald-700">FREE</span>
          </div>
          <div class="pt-2 border-t border-slate-200 flex justify-between text-base font-bold text-slate-900">
            <span>Total Price</span>
            <span>$${summary.totalPrice.toFixed(2)}</span>
          </div>

          <div class="pt-2 flex gap-2">
            <button
              id="cart-clear-btn"
              type="button"
              class="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Clear
            </button>
            <button
              id="cart-checkout-btn"
              type="button"
              class="flex-1 py-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors"
            >
              Proceed to Checkout
            </button>
          </div>
        </div>
      `;
    }
  }

  function initCart() {
    const openBtn = document.getElementById('open-cart-btn');
    const closeBtn = document.getElementById('close-cart-btn');
    const backdrop = document.getElementById('cart-backdrop');
    const drawer = document.getElementById('cart-drawer');

    openBtn?.addEventListener('click', openCart);
    closeBtn?.addEventListener('click', closeCart);
    backdrop?.addEventListener('click', closeCart);

    drawer?.addEventListener('click', (event) => {
      const target = event.target.closest('[data-cart-dec], [data-cart-inc], [data-cart-remove], [data-cart-close-nav], #cart-clear-btn, #cart-checkout-btn');
      if (!target) return;

      if (target.hasAttribute('data-cart-dec')) {
        decreaseQuantity(Number(target.getAttribute('data-cart-dec')));
      } else if (target.hasAttribute('data-cart-inc')) {
        increaseQuantity(Number(target.getAttribute('data-cart-inc')));
      } else if (target.hasAttribute('data-cart-remove')) {
        removeFromCart(Number(target.getAttribute('data-cart-remove')));
      } else if (target.hasAttribute('data-cart-close-nav')) {
        closeCart();
      } else if (target.id === 'cart-clear-btn') {
        clearCart();
      } else if (target.id === 'cart-checkout-btn') {
        const { totalPrice } = getSummary();
        global.alert(
          `Order summary verified for $${totalPrice.toFixed(
            2
          )} (Demo checkout — no payment gateway required).`
        );
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isCartOpen) {
        closeCart();
      }
    });

    renderCartDrawer();
  }

  SS.cart = {
    initCart,
    addToCart,
    removeFromCart,
    increaseQuantity,
    decreaseQuantity,
    clearCart,
    openCart,
    closeCart,
    toggleCart,
    getSummary,
  };
})(window);
