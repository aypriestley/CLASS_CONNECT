// Tiny hash router. In-app navigation replaces the current route so browser Back
// returns to the app's main interface instead of replaying every screen visited.
let routes = [];
let renderer = () => {};
let backHandled = false;
export const setRoutes = (r) => (routes = r.map(([p, view, access]) => {
  const keys = [];
  const re = new RegExp('^' + p.replace(/:([a-zA-Z]+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$');
  return { p, re, keys, view, access };
}));
export const here = () => decodeURI(location.hash.slice(1)) || '/';
export function match(path) {
  for (const r of routes) {
    const m = r.re.exec(path);
    if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
function replaceRoute(path) {
  const next = `${location.pathname}${location.search}#${path}`;
  history.replaceState(history.state, '', next);
}
export function go(path, { replace = false } = {}) {
  if (here() === path) return rerender();
  // Route changes never create a chain of browser-history entries. The browser's
  // one guarded entry is reserved for returning to the main interface.
  replaceRoute(path);
  renderer(false);
}
export function rerender() {
  const sc = document.querySelector('.main');
  const top = sc ? sc.scrollTop : 0;
  renderer(true);
  const sc2 = document.querySelector('.main');
  if (sc2) sc2.scrollTop = top;
}
export function start(fn, backRoute = () => '/') {
  renderer = fn;
  // Keep a single in-app sentinel. The first browser Back consumes it and
  // routes to the interface; the next Back leaves the website as usual.
  if (!history.state?.ccBackGuard) history.pushState({ ...(history.state || {}), ccBackGuard: true }, '', location.href);
  addEventListener('popstate', () => {
    if (backHandled) return;
    backHandled = true;
    go(backRoute(), { replace: true });
  });
  addEventListener('hashchange', () => {
    // Also normalize legacy/direct hash changes into the current route entry.
    replaceRoute(here());
    fn(false);
  });
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest?.('a[href^="#/"]');
    if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
    event.preventDefault();
    go(decodeURI(anchor.getAttribute('href').slice(1)));
  });
  fn(false);
}
