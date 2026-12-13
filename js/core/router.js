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
// History bookkeeping for the phone Back button. Entry 0 is always Home (the "exit anchor").
// Every screen the app pushes is stamped with its position (ccIdx). A phone Back from any
// deeper screen collapses straight to Home; one more Back then leaves the site.
let idx = 0, fromPop = false, jumping = false, appBack = false;
const stamp = () => { try { const st = history.state; if (st?.ccSheet) return; history.replaceState({ ...(st || {}), ccIdx: idx }, ''); } catch {} };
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
  if (prev !== undefined && prev === fallback) { appBack = true; history.back(); return; }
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
  const initial = here();
  if (Number.isInteger(history.state?.ccIdx)) idx = history.state.ccIdx; // page reload keeps its place
  else {
    // Fresh load: make Home the first history entry, then put the opened screen above it.
    try {
      idx = 0;
      history.replaceState({ ccIdx: 0 }, '', location.pathname + location.search + '#/home');
      if (initial !== '/home') { history.pushState({ ccIdx: 1 }, '', location.pathname + location.search + '#' + initial); idx = 1; }
    } catch { idx = 0; }
  }
  addEventListener('hashchange', () => {
    if (jumping) return; // intermediate screen while collapsing to Home: do not render it
    const wasReplace = replacing;
    if (fromPop) fromPop = false; else if (!wasReplace) idx++;
    track(here());
    stamp();
    fn(false);
  });
  addEventListener('cc-sheet-history-pop', () => { sheetPops++; });
  addEventListener('popstate', (event) => {
    if (sheetPops > 0) { sheetPops--; return; }
    if (!started || event.state?.ccSheet) return; // ui.js steps over stray sheet entries
    const to = event.state?.ccIdx;
    if (!Number.isInteger(to)) {
      // Hash links created by some mobile Chrome history paths can arrive
      // without our ccIdx marker. Preserve the requested route; forcing Home
      // here made Login and Sign Up appear unclickable on those devices.
      idx = Math.max(0, idx - 1);
      fromPop = true;
      setTimeout(() => { fromPop = false; }, 150);
      return;
    }
    if (jumping) {
      if (to === 0) { jumping = false; idx = 0; fromPop = true; setTimeout(() => { fromPop = false; }, 150); }
      else history.back();
      return;
    }
    const goingBack = to < idx;
    if (appBack) { appBack = false; idx = to; fromPop = true; setTimeout(() => { fromPop = false; }, 150); return; }
    if (goingBack && to > 0) { jumping = true; idx = to; history.back(); return; } // phone Back from a nested screen -> Home
    idx = to; fromPop = true; setTimeout(() => { fromPop = false; }, 150);
  });
  started = true;
  fn(false);
}
