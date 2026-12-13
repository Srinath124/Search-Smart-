(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  document.addEventListener('DOMContentLoaded', () => {
    SS.cart.initCart();

    SS.router.start((mainEl, loc) => {
      const path = loc.pathname;

      if (path === '/' || path === '') {
        return SS.pages.renderHomePage(mainEl, loc);
      }

      if (path === '/products') {
        return SS.pages.renderProductsPage(mainEl, loc);
      }

      if (path.startsWith('/products/')) {
        const id = decodeURIComponent(path.slice('/products/'.length));
        return SS.pages.renderProductDetailsPage(mainEl, id);
      }

      if (path === '/performance') {
        return SS.pages.renderPerformancePage(mainEl, loc);
      }

      return SS.pages.renderHomePage(mainEl, loc);
    });
  });
})(window);
