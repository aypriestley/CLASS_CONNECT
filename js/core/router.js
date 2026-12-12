// Tiny hash router. Routes are [pattern, view, access] tuples registered by app.js.
let routes = [];
let renderer = () => {};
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
// In-app navigation trail, so the Back arrows behave like the phone's Back button
// instead of pushing the same screens onto the history again (which made Back ping-pong).
let trail = [];
let replacing = false;
let started = false;
let sheetPops = 0;
function track(path) {
  if (replacing) { replacing = false; trail[trail.length ? trail.length - 1 : 0] = path; return; }
  if (trail.length > 1 && trail[trail.length - 2] === path) trail.pop();
  else if (trail[trail.length - 1] !== path) trail.push(path);
  if (trail.length > 60) trail = trail.slice(-30);
}
export function go(path, { replace = false } = {}) {
  if (here() === path) return rerender();
  if (replace) { replacing = true; location.replace('#' + path); }
  else location.hash = path;
}
/** Go back one screen: use real history when the previous screen is the wanted one, otherwise replace with the parent. */
export function back(fallback = '/') {
  const prev = trail[trail.length - 2];
  if (prev !== undefined && prev === fallback) { history.back(); return; }
  go(fallback, { replace: true });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[data-back]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  back(a.dataset.back);
});
export function rerender() {
  const sc = document.querySelector('.main');
  const top = sc ? sc.scrollTop : 0;
  renderer(true);
  const sc2 = document.querySelector('.main');
  if (sc2) sc2.scrollTop = top;
}
export function start(fn) {
  renderer = fn;
  trail = [here()];
  addEventListener('hashchange', () => { track(here()); fn(false); });
  addEventListener('cc-sheet-history-pop', () => { sheetPops++; });
  addEventListener('popstate', (event) => {
    if (sheetPops > 0) { sheetPops--; return; }
    if (!started || event.state?.ccSheet) return;
    // The first phone Back from a nested screen is always Home. When already
    // at Home, do nothing: the browser/PWA can leave on the next Back press.
    if (here() !== '/home') go('/home', { replace: true });
  });
  started = true;
  fn(false);
}
