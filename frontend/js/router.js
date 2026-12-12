(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  let currentCleanup = null;
  let routeHandler = null;

  function parseRoute() {
    const rawHash = global.location.hash;
    let routeString = '';

    if (rawHash && rawHash.startsWith('#/')) {
      routeString = rawHash.slice(1);
    } else if (
      global.location.protocol !== 'file:' &&
      !global.location.pathname.endsWith('.html') &&
      !global.location.pathname.startsWith('/frontend')
    ) {
      routeString = global.location.pathname + global.location.search;
    } else {
      routeString = '/';
    }

    const qIdx = routeString.indexOf('?');
    const pathname = qIdx >= 0 ? routeString.slice(0, qIdx) : routeString;
    const search = qIdx >= 0 ? routeString.slice(qIdx + 1) : '';
    return {
      pathname: pathname || '/',
      searchParams: new URLSearchParams(search),
    };
  }

  function navigate(to) {
    const normalized = to.startsWith('/') ? to : `/${to}`;
    const targetHash = `#${normalized}`;
    if (global.location.hash === targetHash) {
      renderCurrentRoute();
    } else {
      global.location.hash = targetHash;
    }
  }

  function updateNavbarActiveState(pathname) {
    const navLinks = document.querySelectorAll('[data-nav-link]');
    const activeBase =
      'px-3 py-1.5 rounded-md text-sm font-medium transition-colors bg-slate-100 text-slate-900';
    const inactiveBase =
      'px-3 py-1.5 rounded-md text-sm font-medium transition-colors text-slate-600 hover:text-slate-900 hover:bg-slate-50';

    navLinks.forEach((link) => {
      const route = link.getAttribute('data-route');
      const isActive =
        route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`);
      link.className = isActive ? activeBase : inactiveBase;
    });
  }

  function renderCurrentRoute() {
    const mainEl = document.getElementById('app-main');
    if (!mainEl || !routeHandler) return;

    if (typeof currentCleanup === 'function') {
      currentCleanup();
      currentCleanup = null;
    }

    const loc = parseRoute();
    updateNavbarActiveState(loc.pathname);
    global.scrollTo({ top: 0 });

    const cleanup = routeHandler(mainEl, loc);
    if (typeof cleanup === 'function') {
      currentCleanup = cleanup;
    }
  }

  function start(handler) {
    routeHandler = handler;

    global.addEventListener('hashchange', renderCurrentRoute);

    // Support direct links with data-route
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[data-route]');
      if (!link) return;
      event.preventDefault();
      const target = link.getAttribute('data-route');
      if (target) {
        navigate(target);
      }
    });

    if (!global.location.hash) {
      const initial = parseRoute();
      if (initial.pathname !== '/' || initial.searchParams.toString()) {
        const qs = initial.searchParams.toString();
        global.location.replace(`#${initial.pathname}${qs ? `?${qs}` : ''}`);
        return;
      }
    }

    renderCurrentRoute();
  }

  SS.router = {
    parseRoute,
    navigate,
    start,
  };
})(window);
