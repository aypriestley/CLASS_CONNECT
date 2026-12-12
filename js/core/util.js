// Small, dependency-free helpers shared across the app.

export const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = (_prefix = 'id') => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = new Uint8Array(16); globalThis.crypto.getRandomValues(b);
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
};

export const fmtTime = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const fmtDate = (ts) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function dayLabel(ts) {
  const d = new Date(ts);
  const t = new Date();
  const y = new Date();
  y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return fmtDate(ts);
}

export function ago(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'Just now';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  const d = Math.floor(h / 24);
  if (d < 7) return d + 'd ago';
  return fmtDate(ts);
}

export function fmtSize(b = 0) {
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(0) + ' KB';
  return (b / 1024 / 1024).toFixed(1) + ' MB';
}

export const fmtDur = (s = 0) => {
  s = Math.max(0, Math.round(s));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

export const initials = (name = '?') => {
  const parts = String(name).replace(/[_.]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().split(/\s+/);
  return ((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase();
};

const PALETTE = ['#0f6b6b', '#e8651a', '#2b7a9b', '#b4533c', '#3d8361', '#a8741a', '#4a6670'];
export const colorFor = (s = '') => {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

export const hash = (s = '') => {
  let h = 7;
  for (const c of String(s)) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return h;
};

export const levelLabel = (l) => `${l} Level`;

/** Builds a tiny valid PDF so demo documents genuinely open/download. */
export function makePdfUrl(title, lines = []) {
  const clean = (t) => String(t).replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7E]/g, '?');
  const parts = [`BT /F1 20 Tf 50 780 Td (${clean(title)}) Tj ET`];
  let y = 745;
  lines.forEach((l) => {
    parts.push(`BT /F1 12 Tf 50 ${y} Td (${clean(l)}) Tj ET`);
    y -= 20;
  });
  const stream = parts.join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  pdf += offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
}

import { putBlob, cacheUrl } from './storage.js';
import { CFG, loadConfig, remoteOn } from './config.js';
export const MAX_PDF = 10 * 1024 * 1024;
export const MAX_CLOUD_PDF = 2.5 * 1024 * 1024;

/** Opens the system file picker restricted to PDF and validates the result. */
export function pickPdf(options = {}) {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'application/pdf,.pdf';
    i.oncancel = () => resolve(null);
    i.onchange = async () => {
      const f = i.files && i.files[0];
      if (!f) return resolve(null);
      if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return resolve({ error: 'Only PDF files are accepted.' });
      if (f.size > MAX_PDF) return resolve({ error: 'That PDF is larger than 10 MB.' });
      await loadConfig();
      if (remoteOn() && f.size > MAX_CLOUD_PDF) return resolve({ error: 'For this private Supabase Storage setup, PDFs must be 2.5 MB or smaller.' });
      if (f.size === 0) return resolve({ error: 'That file is empty.' });
      const id = uid('att');
      try { await putBlob('att:' + id, f, { name: f.name, visibility: options.visibility || 'community', threadUser: options.threadUser, groupId: options.groupId }); }
      catch (error) { return resolve({ error: error.message || 'The PDF could not be uploaded.' }); }
      const url = URL.createObjectURL(f);
      cacheUrl('att:' + id, url);
      resolve({ file: { id, name: f.name, size: f.size, url } });
    };
    i.click();
  });
}
