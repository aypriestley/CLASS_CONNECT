// Applies the saved theme before first paint so there is no flash. Kept as a separate file so the page needs no inline scripts (strict CSP).
(function () {
  try {
    var m = localStorage.getItem('cc.theme') || 'system';
    var d = m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = d ? 'dark' : 'light';
  } catch (e) { /* storage blocked: default theme */ }
})();
