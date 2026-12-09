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
export function go(path, { replace = false } = {}) {
  if (here() === path) return rerender();
  if (replace) location.replace('#' + path);
  else location.hash = path;
}
export function rerender() {
  const sc = document.querySelector('.main');
  const top = sc ? sc.scrollTop : 0;
  renderer(true);
  const sc2 = document.querySelector('.main');
  if (sc2) sc2.scrollTop = top;
}
export function start(fn) {
  renderer = fn;
  addEventListener('hashchange', () => fn(false));
  fn(false);
}
