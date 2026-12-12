(function (global) {
  const SS = (global.SearchSmart = global.SearchSmart || {});

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveAssetUrl(url) {
    if (!url) return '';
    return url.startsWith('/images/') ? url.slice(1) : url;
  }

  function formatNumber(num) {
    const n = Number(num);
    return Number.isFinite(n) ? n.toLocaleString() : '0';
  }

  SS.utils = {
    escapeHtml,
    resolveAssetUrl,
    formatNumber,
  };
})(window);
