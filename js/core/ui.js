// Shared UI building blocks: toasts, sheets, confirmation dialogs, generic forms, PDF preview.
import { ic, leaderGem } from './icons.js';
import { esc, pickPdf, fmtSize, initials, colorFor } from './util.js';
import { attUrl as resolveAtt } from './storage.js';

/* ---------- small html helpers ---------- */
export const avatar = (name, size = 36) =>
  `<span class="avatar" style="width:${size}px;height:${size}px;background:${colorFor(name)};font-size:${Math.round(size * 0.38)}px">${esc(initials(name))}</span>`;

/** Escapes text and highlights @username / @Anonymous 042 mentions. */
export const richText = (t = '') => esc(t).replace(/@(Anonymous \d{3}|[A-Za-z0-9]{2,20})/g, '<span class="mention">@$1</span>');

export const badge = (text, kind = '') => `<span class="badge ${kind}">${esc(text)}</span>`;

/** Consistent public name: only leaders (and the administrator) get the diamond. VIP members get the word VIP written under their name. */
export const isVip = (u) => !!(u?.isAdmin || u?.vipLifetime || Number(u?.vipUntil || 0) > Date.now());
export const vipStyleOf = (u) => ['aurora','royal','ember','starlight'].includes(u?.vipStyle) ? u.vipStyle : 'aurora';
export const vipUserClass = (u) => isVip(u) ? `vip-user-card vip-${vipStyleOf(u)}` : '';
export const usernameHTML = (u) => {
  const leader = (u?.isAdmin || (u?.role === 'leader' && u?.status === 'active')) ? leaderGem() : '';
  const name = esc(u?.username || 'Member');
  if (!isVip(u)) return `${leader}${name}`;
  const style = vipStyleOf(u);
  return `${leader}<span class="vip-name ${style} vip-${style}"><span class="vip-text">${name}</span><span class="vip-tag" aria-label="VIP member">VIP</span></span>`;
};

export const empty = ({ icon = 'folder', title, text = '', action = '' }) =>
  `<div class="empty"><span class="empty-ic">${ic(icon, 28)}</span><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${action}</div>`;

export const skeleton = (n = 4) =>
  `<div class="skel-list" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, () => '<div class="skel"><i></i><div><b></b><b></b></div></div>').join('')}</div>`;

export const header = ({ title, sub = '', back = '', actions = '' }) =>
  `<header class="topbar">${back ? `<a class="icon-btn" href="#${back}" data-back="${back}" aria-label="Back">${ic('back')}</a>` : ''}
    <div class="topbar-t"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
    <div class="topbar-a">${actions}</div></header>`;

export const searchBox = (ph = 'Search…', target = '') =>
  `<label class="search">${ic('search', 18)}<input type="search" data-filter="${target}" placeholder="${esc(ph)}" autocomplete="off"></label>`;

export const pdfNote = `<p class="pdf-note">${ic('file', 14)} PDF files only · max 10 MB. Images and videos are not accepted.</p>`;

export function pdfChip(att, { removable = false, id = '' } = {}) {
  return `<div class="pdf-chip" ${id ? `data-att="${id}"` : ''}>
    <button type="button" class="pdf-open" data-a="open-pdf" data-name="${esc(att.name)}" data-id="${esc(att.id)}">
      <span class="pdf-ic">PDF</span><span class="pdf-meta"><b>${esc(att.name)}</b><small>${fmtSize(att.size)}</small></span>
    </button>
    ${removable ? `<button type="button" class="icon-btn sm" data-a="remove-att" data-id="${esc(att.id)}" aria-label="Remove ${esc(att.name)}">${ic('close', 16)}</button>` : ''}
  </div>`;
}

/* ---------- attachment registry so previews can find files by id ---------- */
const registry = new Map();
export const registerAtts = (list = []) => list.forEach((a) => registry.set(a.id, a));
export async function openPdf(att) {
  if (!att) return;
  const url = await resolveAtt(att);
  if (!url) return toast('This file is not stored on this device any more.', 'err');
  const desktop = matchMedia('(min-width: 860px)').matches;
  openSheet(`<div class="sheet-h"><h3>${esc(att.name)}</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="pdf-preview">
      <div class="pdf-big"><span class="pdf-ic lg">PDF</span><div><b>${esc(att.name)}</b><small>${fmtSize(att.size)} · PDF document</small></div></div>
      ${desktop ? `<object class="pdf-frame" data="${url}" type="application/pdf"><p class="muted">Preview is not available in this browser. Use Open or Download.</p></object>` : ''}
      <div class="sheet-actions"><a class="btn outline" href="${url}" target="_blank" rel="noopener">${ic('eye', 18)} Open</a>
      <a class="btn primary" href="${url}" download="${esc(att.name)}">${ic('download', 18)} Download</a></div>
    </div>`);
}
export async function downloadPdf(att) {
  const url = await resolveAtt(att);
  if (!url) return toast('This file is not stored on this device any more.', 'err');
  const a = document.createElement('a'); a.href = url; a.download = att.name; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- toast ---------- */
export function toast(msg, kind = '') {
  let host = document.getElementById('toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = `${kind === 'err' ? ic('alert', 18) : kind === 'ok' ? ic('check', 18) : ic('info', 18)}<span>${esc(msg)}</span>`;
  host.appendChild(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3600);
}

/* ---------- sheets / dialogs ---------- */
const stack = [];
// Each open sheet owns one history entry, so the phone's Back button closes the sheet instead of leaving the screen.
let pendingPops = 0;
const pushSheetEntry = () => { try { history.pushState({ ccSheet: true }, ''); return true; } catch { return false; } };
const announceSheetPop = () => { try { dispatchEvent(new CustomEvent('cc-sheet-history-pop')); } catch {} };
export function openSheet(inner, { onClose, wide = false } = {}) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" tabindex="-1">${inner}</div>`;
  document.body.appendChild(ov);
  document.body.classList.add('no-scroll');
  const entry = pushSheetEntry();
  const api = {
    el: ov.firstElementChild,
    close({ fromPop = false, silent = false } = {}) {
      const i = stack.indexOf(api);
      if (i < 0) return;
      stack.splice(i, 1);
      ov.remove();
      if (!stack.length) document.body.classList.remove('no-scroll');
      if (fromPop) announceSheetPop();
      else if (entry && !silent) { pendingPops++; announceSheetPop(); history.back(); }
      onClose?.();
    },
  };
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) api.close(); });
  stack.push(api);
  requestAnimationFrame(() => ov.classList.add('in'));
  const isSmallScreen = Boolean(window.matchMedia?.('(max-width: 859px)')?.matches);
  const f = isSmallScreen ? (ov.querySelector('[data-sheet-close]') || ov.querySelector('button') || ov.firstElementChild) : ov.querySelector('input:not([type=hidden]),textarea,select,button.primary');
  f?.focus({ preventScroll: true });
  return api;
}
export const closeTopSheet = () => stack[stack.length - 1]?.close();
/** Closes every sheet. On a screen change the history entries stay and popstate skips them; on a re-render of the same screen they are removed. */
export function closeAllSheets(sameScreen = false) {
  const n = stack.length;
  if (!n) return;
  [...stack].reverse().forEach((s) => s.close({ silent: true }));
  if (sameScreen) { pendingPops++; announceSheetPop(); history.go(-n); }
}
addEventListener('popstate', (e) => {
  if (pendingPops > 0) { pendingPops--; return; }
  if (stack.length) { stack[stack.length - 1].close({ fromPop: true }); return; }
  // Landed on a sheet entry whose sheet is already gone (the screen changed underneath it): step over it.
  if (e.state?.ccSheet) history.back();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTopSheet(); });

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const s = openSheet(
      `<div class="confirm"><span class="confirm-ic ${danger ? 'danger' : ''}">${ic(danger ? 'alert' : 'info', 26)}</span>
       <h3>${esc(title)}</h3><p>${esc(message)}</p>
       <div class="sheet-actions"><button class="btn ghost" data-r="0">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(confirmLabel)}</button></div></div>`,
      { onClose: () => !done && resolve(false) },
    );
    s.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      done = true;
      s.close();
      resolve(b.dataset.r === '1');
    });
  });
}

/* ---------- generic form sheet ---------- */
const fieldHtml = (f, v = {}) => {
  const val = v[f.name] ?? f.value ?? '';
  const id = 'f_' + f.name;
  const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <i class="req">*</i>' : ''}</label>`;
  let input = '';
  if (f.type === 'textarea') input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" maxlength="${f.max || 2000}" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
  else if (f.type === 'select') input = `<select id="${id}" name="${f.name}">${(f.options || []).map((o) => { const ov = typeof o === 'object' ? o.value : o; const ol = typeof o === 'object' ? o.label : o; return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`;
  else if (f.type === 'toggle') return `<label class="switch-row"><span><b>${esc(f.label)}</b>${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</span><input type="checkbox" class="switch" name="${f.name}" ${val ? 'checked' : ''}></label>`;
  else if (f.type === 'pdf') return `<div class="field"><label>${esc(f.label)}</label><div class="pdf-field" data-pdf="${f.name}"></div><button type="button" class="btn outline sm" data-pdf-add="${f.name}">${ic('clip', 16)} Attach PDF</button>${pdfNote}</div>`;
  else input = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}" maxlength="${f.max || 120}" placeholder="${esc(f.placeholder || '')}" autocomplete="off">`;
  return `<div class="field" data-field="${f.name}">${label}${input}<small class="err" hidden></small></div>`;
};

export function openForm({ title, intro = '', fields, values = {}, submitLabel = 'Save', onSubmit }) {
  const atts = {};
  fields.filter((f) => f.type === 'pdf').forEach((f) => (atts[f.name] = [...(values[f.name] || [])]));
  const s = openSheet(`<form class="form" novalidate>
    <div class="sheet-h"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    ${intro ? `<p class="muted">${esc(intro)}</p>` : ''}
    ${fields.map((f) => fieldHtml(f, values)).join('')}
    <div class="form-err" role="alert" hidden></div>
    <div class="sheet-actions"><button type="button" class="btn ghost" data-sheet-close>Cancel</button><button type="submit" class="btn primary">${esc(submitLabel)}</button></div></form>`, { wide: fields.some((f) => f.type === 'textarea') });
  const form = s.el.querySelector('form');
  const drawAtts = () => {
    form.querySelectorAll('[data-pdf]').forEach((box) => {
      const list = atts[box.dataset.pdf] || [];
      registerAtts(list);
      box.innerHTML = list.map((a) => pdfChip(a, { removable: true })).join('');
    });
  };
  drawAtts();
  form.addEventListener('click', async (e) => {
    const add = e.target.closest('[data-pdf-add]');
    if (add) {
      const r = await pickPdf();
      if (!r) return;
      if (r.error) return showFormErr(form, r.error);
      atts[add.dataset.pdfAdd].push(r.file);
      showFormErr(form, '');
      drawAtts();
    }
    const rm = e.target.closest('[data-a="remove-att"]');
    if (rm) {
      e.stopPropagation();
      Object.keys(atts).forEach((k) => (atts[k] = atts[k].filter((a) => a.id !== rm.dataset.id)));
      drawAtts();
    }
  }, true);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = {};
    let bad = false;
    form.querySelectorAll('.err').forEach((x) => (x.hidden = true));
    fields.forEach((f) => {
      if (f.type === 'pdf') { out[f.name] = atts[f.name]; return; }
      const el = form.elements[f.name];
      if (!el) return;
      out[f.name] = f.type === 'toggle' ? el.checked : el.value.trim();
      if (f.required && !out[f.name]) { fieldErr(form, f.name, `${f.label} is required.`); bad = true; }
      else if (f.minLen && out[f.name].length < f.minLen) { fieldErr(form, f.name, `${f.label} must be at least ${f.minLen} characters.`); bad = true; }
    });
    if (bad) return;
    const err = await onSubmit(out);
    if (typeof err === 'string' && err) return showFormErr(form, err);
    if (err && typeof err === 'object') { Object.entries(err).forEach(([k, m]) => fieldErr(form, k, m)); return; }
    s.close();
  });
  return s;
}
export function fieldErr(form, name, msg) {
  const w = form.querySelector(`[data-field="${name}"]`);
  const e = w?.querySelector('.err');
  if (e) { e.textContent = msg; e.hidden = false; w.classList.add('has-err'); }
}
export function showFormErr(form, msg) {
  const e = form.querySelector('.form-err');
  if (!e) return;
  e.textContent = msg;
  e.hidden = !msg;
}

/* ---------- action delegation ---------- */
const actions = {};
export const registerActions = (o) => Object.assign(actions, o);
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-sheet-close]')) { closeTopSheet(); return; }
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.a];
  if (fn) { e.preventDefault?.(); fn(el, e); }
});
registerActions({
  'open-pdf': (el) => openPdf(registry.get(el.dataset.id) || { id: el.dataset.id, name: el.dataset.name, size: 0 }),
  'pdf-download': (el) => downloadPdf(registry.get(el.dataset.id)),
});

/* live list filtering: <input data-filter="#id"> hides [data-q] items not matching */
document.addEventListener('input', (e) => {
  const i = e.target.closest('input[data-filter]');
  if (!i) return;
  const q = i.value.trim().toLowerCase();
  const scope = i.dataset.filter ? document.querySelector(i.dataset.filter) : document;
  if (!scope) return;
  let shown = 0;
  scope.querySelectorAll('[data-q]').forEach((n) => {
    const hit = !q || n.dataset.q.includes(q);
    n.hidden = !hit;
    if (hit) shown++;
  });
  const none = scope.querySelector('.no-results');
  if (none) none.hidden = shown > 0;
});

/* tap ripple on buttons and tiles */
document.addEventListener('pointerdown', (e) => {
  const t = e.target.closest('.btn,.send-btn,.tile,.icon-btn,.tab');
  if (!t || t.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const b = t.getBoundingClientRect();
  const r = document.createElement('span');
  r.className = 'rip';
  r.style.left = e.clientX - b.left + 'px';
  r.style.top = e.clientY - b.top + 'px';
  t.appendChild(r);
  setTimeout(() => r.remove(), 650);
});
