// Theme: Light / Dark / System. Persisted on this device and applied before first paint (see index.html).
const KEY = 'cc.theme';
const mq = () => matchMedia('(prefers-color-scheme: dark)');
export const getMode = () => { try { return localStorage.getItem(KEY) || 'system'; } catch (e) { return 'system'; } };
export const resolved = (m = getMode()) => (m === 'system' ? (mq().matches ? 'dark' : 'light') : m);

export function applyTheme() {
  const r = resolved();
  document.documentElement.dataset.theme = r;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = r === 'dark' ? '#0b1819' : '#0b5c61';
}
export function setMode(m) {
  try { localStorage.setItem(KEY, m); } catch (e) { /* storage blocked: theme still applies for this session */ }
  applyTheme();
  document.querySelectorAll('[data-a="theme-set"]').forEach((b) => { const on = b.dataset.m === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
export function initTheme() {
  applyTheme();
  mq().addEventListener?.('change', () => { if (getMode() === 'system') applyTheme(); });
}

import { ic } from './icons.js';
import { registerActions } from './ui.js';
/** Three-way segmented control used in Account and the profile menu. */
export const themePicker = () => {
  const m = getMode();
  const b = (k, label, icon) => `<button type="button" class="seg ${m === k ? 'on' : ''}" data-a="theme-set" data-m="${k}" aria-pressed="${m === k}">${ic(icon, 18)}<span>${label}</span></button>`;
  return `<div class="segmented" role="group" aria-label="Theme">${b('light', 'Light', 'sun')}${b('dark', 'Dark', 'moon')}${b('system', 'System', 'phone')}</div>`;
};
/** Small icon button that flips between light and dark. Shows the icon of the mode you would switch to. */
export const themeToggle = (cls = '') => `<button type="button" class="icon-btn theme-toggle ${cls}" data-a="theme-toggle" aria-label="Switch light or dark theme"><span class="to-dark">${ic('moon', 22)}</span><span class="to-light">${ic('sun', 22)}</span></button>`;

/** Switches theme with a circular reveal that grows from the tap point (View Transitions API, with a fallback). */
export function switchTheme(mode, x, y) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const next = resolved(mode);
  const root = document.documentElement;
  if (reduce || next === root.dataset.theme || x == null) { setMode(mode); return; }
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const clip = [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`];
  const opts = { duration: 700, easing: 'cubic-bezier(.4,0,.15,1)' };
  if (document.startViewTransition) {
    const t = document.startViewTransition(() => setMode(mode));
    t.ready.then(() => root.animate({ clipPath: clip }, { ...opts, pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  } else {
    const d = document.createElement('div');
    d.className = 'theme-wipe';
    d.style.background = next === 'dark' ? '#091415' : '#f1f6f6';
    d.style.clipPath = clip[0];
    document.body.appendChild(d);
    d.animate({ clipPath: clip }, { ...opts, duration: 600, fill: 'forwards' }).onfinish = () => {
      setMode(mode);
      d.animate({ opacity: [1, 0] }, { duration: 260 }).onfinish = () => d.remove();
    };
  }
}
const origin = (el, e) => {
  if (e && e.detail > 0 && e.clientX) return [e.clientX, e.clientY];
  const b = el.getBoundingClientRect();
  return [b.left + b.width / 2, b.top + b.height / 2];
};
registerActions({
  'theme-set': (el, e) => { const [x, y] = origin(el, e); switchTheme(el.dataset.m, x, y); },
  'theme-toggle': (el, e) => { const [x, y] = origin(el, e); switchTheme(resolved() === 'dark' ? 'light' : 'dark', x, y); },
});
