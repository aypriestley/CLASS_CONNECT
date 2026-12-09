// Academics hub, resource categories + PDF library, timetable and class information.
import { ic } from '../core/icons.js';
import { esc, fmtSize, fmtDate, uid } from '../core/util.js';
import { go, rerender } from '../core/router.js';
import { header, empty, searchBox, openForm, openSheet, confirmDialog, toast, registerActions, registerAtts } from '../core/ui.js';
import { S, cdata, communityOf, can, notifyCommunity, me } from '../core/store.js';

export const attOf = (r) => {
  if (!r.file) r.file = { id: 'f_' + r.id, name: r.title.replace(/[^\w .-]/g, '').trim() + '.pdf', size: Math.round(r.size || 0), demo: !!S.sandbox };
  registerAtts([r.file]);
  return r.file;
};
const catIcon = (c) => ({ ORC: 'file', Manuals: 'book', Timetables: 'calendar', 'Class Information': 'info' }[c.name] || 'folder');
const count = (d, id) => d.resources.filter((r) => r.catId === id).length;

/* ---------- hub ---------- */
export const academics = {
  render() {
    const d = cdata(), c = communityOf(), ed = can('resources');
    const cats = d.categories.filter((x) => ed || x.visible);
    const links = [
      ['/assignments', 'clipboard', 'Assignments', 'Tasks, deadlines and replies', c.features.announcements !== undefined],
      ['/announcements', 'megaphone', 'Announcements', 'Notices from your leaders', c.features.announcements],
      ['/questions', 'help', 'Questions', 'Academic questions published by leaders', c.features.questions],
      ['/answers', 'reply', 'Answers', 'Submit and view answers', c.features.answers],
      ['/timetable', 'calendar', 'Timetable', 'Weekly lectures', true],
      ['/info', 'info', 'Class Information', 'Handbook and notices', true],
    ].filter((l) => l[4]);
    const recent = d.resources.filter((r) => cats.some((x) => x.id === r.catId)).sort((a, b) => b.ts - a.ts).slice(0, 6);
    return `${header({ title: 'Academics', sub: 'Library, assignments and more' })}
    ${searchBox('Search resources and sections…', '#acad')}
    <div id="acad">
      <div class="sec-h" style="margin-top:4px"><h2>Resource library</h2>${ed ? `<button class="link-btn" data-a="cat-add">+ New category</button>` : ''}</div>
      ${cats.length ? `<div class="cat-grid">${cats.map((x) => `<div class="cat" data-q="${esc(x.name.toLowerCase())}"><a href="#/resources/${x.id}" style="display:flex;flex-direction:column;gap:10px;color:inherit;flex:1"><span class="li-ic ${x.custom ? 'or' : ''}">${ic(catIcon(x), 22)}</span><span><b>${esc(x.name)}</b><br><small>${count(d, x.id)} PDF${count(d, x.id) === 1 ? '' : 's'}${x.visible ? '' : ' · hidden'}</small></span></a>${ed ? `<button class="icon-btn sm ctl" data-a="cat-menu" data-id="${x.id}" aria-label="Manage ${esc(x.name)}">${ic('more', 18)}</button>` : ''}</div>`).join('')}</div>` : empty({ icon: 'folder', title: 'No categories yet', text: ed ? 'Create your first category to start sharing PDFs.' : 'Your leaders have not published any resources yet.', action: ed ? `<button class="btn primary sm" data-a="cat-add">New category</button>` : '' })}
      <div class="sec-h"><h2>More in Academics</h2></div>
      <div class="list">${links.map(([h, i, t, s]) => `<a class="li" href="#${h}" data-q="${esc(t.toLowerCase())}"><span class="li-ic">${ic(i, 20)}</span><span class="li-t"><b>${t}</b><small>${s}</small></span><span class="li-end">${ic('chevR', 18)}</span></a>`).join('')}</div>
      ${recent.length ? `<div class="sec-h"><h2>Recently added</h2></div><div class="list">${recent.map((r) => resRow(r, false)).join('')}</div>` : ''}
      <p class="no-results muted" style="text-align:center;margin-top:16px" hidden>Nothing matches your search.</p>
    </div>`;
  },
};

const resRow = (r, manage) => {
  const a = attOf(r);
  return `<div class="li" data-q="${esc((r.title + ' ' + (r.desc || '')).toLowerCase())}"><button class="pdf-open" data-a="open-pdf" data-id="${esc(a.id)}" data-name="${esc(a.name)}"><span class="pdf-ic">PDF</span><span class="pdf-meta" style="white-space:normal"><b style="white-space:normal">${esc(r.title)}</b><small>${fmtSize(r.size)} · ${fmtDate(r.ts)}</small></span></button>
  <button class="btn outline sm" data-a="pdf-download" data-id="${esc(a.id)}">Download</button>${manage ? `<button class="icon-btn sm" data-a="res-menu" data-id="${r.id}" aria-label="Manage ${esc(r.title)}">${ic('more', 18)}</button>` : ''}</div>`;
};

/* ---------- category page ---------- */
export const category = {
  render({ id }) {
    const d = cdata(), ed = can('resources');
    const cat = d.categories.find((x) => x.id === id);
    if (!cat || (!cat.visible && !ed)) return `${header({ title: 'Category', back: '/academics' })}${empty({ icon: 'folder', title: 'Category not found', text: 'It may have been removed.' })}`;
    const list = d.resources.filter((r) => r.catId === id).sort((a, b) => b.ts - a.ts);
    return `${header({ title: cat.name, sub: `${list.length} PDF${list.length === 1 ? '' : 's'}${cat.desc ? ' · ' + cat.desc : ''}`, back: '/academics', actions: ed ? `<button class="btn orange sm" data-a="res-upload" data-id="${id}">${ic('upload', 16)} Upload</button>` : '' })}
    ${list.length ? `${searchBox('Search in ' + cat.name + '…', '#reslist')}<div id="reslist"><div class="list">${list.map((r) => resRow(r, ed)).join('')}</div><p class="no-results muted" style="text-align:center;margin-top:16px" hidden>No documents match.</p></div>` : empty({ icon: 'file', title: 'No documents yet', text: ed ? 'Upload a PDF to publish it to your class.' : 'Nothing has been published in this category yet.', action: ed ? `<button class="btn primary sm" data-a="res-upload" data-id="${id}">Upload PDF</button>` : '' })}
    ${ed ? '' : ''}`;
  },
};

const catForm = (cat) => openForm({
  title: cat ? 'Rename category' : 'New category', submitLabel: cat ? 'Save' : 'Create',
  fields: [{ name: 'name', label: 'Name', required: true, max: 30, minLen: 2 }, { name: 'desc', label: 'Description (optional)', max: 80 }],
  values: cat || {},
  onSubmit: (v) => {
    const d = cdata();
    if (d.categories.some((x) => x !== cat && x.name.toLowerCase() === v.name.toLowerCase())) return { name: 'A category with that name already exists.' };
    if (cat) { cat.name = v.name; cat.desc = v.desc; toast('Category renamed.', 'ok'); }
    else { d.categories.push({ id: uid('cat'), name: v.name, desc: v.desc, visible: true, custom: true }); toast('Category created.', 'ok'); }
    rerender();
  },
});

const resForm = (catId, res) => openForm({
  title: res ? 'Replace document' : 'Upload PDF', submitLabel: res ? 'Replace' : 'Publish',
  intro: res ? 'Choose a new PDF. The title and description can be changed too.' : 'Upload a PDF to publish it to students in this category.',
  fields: [{ name: 'title', label: 'Title', required: true, max: 80, minLen: 3 }, { name: 'desc', label: 'Description (optional)', type: 'textarea', rows: 2, max: 200 }, { name: 'files', type: 'pdf', label: 'PDF document' }],
  values: res ? { title: res.title, desc: res.desc, files: [] } : {},
  onSubmit: (v) => {
    const f = v.files[0];
    if (!f && !res) return 'Attach a PDF to publish.';
    if (v.files.length > 1) return 'Attach one PDF at a time.';
    const d = cdata();
    if (res) {
      res.title = v.title; res.desc = v.desc;
      if (f) { res.file = f; res.size = f.size; res.ts = Date.now(); }
      toast(f ? 'Document replaced.' : 'Details updated.', 'ok');
    } else {
      d.resources.push({ id: uid('r'), catId, title: v.title, desc: v.desc, size: f.size, ts: Date.now(), by: me().id, file: f });
      notifyCommunity(me().communityId, { type: 'resource', title: 'New academic resource', body: v.title, route: '/resources/' + catId }, me().id);
      toast('Published to your class.', 'ok');
    }
    rerender();
  },
});

registerActions({
  'cat-add': () => catForm(null),
  'cat-menu': (el) => {
    const d = cdata(); const cat = d.categories.find((x) => x.id === el.dataset.id);
    const i = d.categories.indexOf(cat);
    const s = openSheet(`<div class="sheet-h"><h3>${esc(cat.name)}</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="menu-list"><button data-k="rename">${ic('edit', 20)}Rename</button><button data-k="up" ${i === 0 ? 'disabled' : ''}>${ic('up', 20)}Move earlier</button><button data-k="down" ${i === d.categories.length - 1 ? 'disabled' : ''}>${ic('down', 20)}Move later</button>
    <button data-k="vis">${ic('eye', 20)}${cat.visible ? 'Hide from students' : 'Show to students'}</button><button data-k="del" class="danger">${ic('trash', 20)}Delete category</button></div>`);
    s.el.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; s.close();
      if (k === 'rename') return catForm(cat);
      if (k === 'up' || k === 'down') { const j = i + (k === 'up' ? -1 : 1); [d.categories[i], d.categories[j]] = [d.categories[j], d.categories[i]]; return rerender(); }
      if (k === 'vis') { cat.visible = !cat.visible; toast(cat.visible ? 'Category is visible.' : 'Category hidden from students.', 'ok'); return rerender(); }
      if (k === 'del') {
        const n = count(d, cat.id);
        if (!(await confirmDialog({ title: `Delete "${cat.name}"?`, message: n ? `Its ${n} document${n > 1 ? 's' : ''} will be removed too.` : 'This category is empty.', confirmLabel: 'Delete', danger: true }))) return;
        d.categories = d.categories.filter((x) => x !== cat); d.resources = d.resources.filter((r) => r.catId !== cat.id); toast('Category deleted.', 'ok'); rerender();
      }
    });
  },
  'res-upload': (el) => resForm(el.dataset.id, null),
  'res-menu': (el) => {
    const d = cdata(); const r = d.resources.find((x) => x.id === el.dataset.id);
    const s = openSheet(`<div class="sheet-h"><h3>${esc(r.title)}</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
    <div class="menu-list"><button data-k="rep">${ic('upload', 20)}Replace document</button><button data-k="del" class="danger">${ic('trash', 20)}Remove document</button></div>`);
    s.el.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; s.close();
      if (k === 'rep') return resForm(r.catId, r);
      if (await confirmDialog({ title: 'Remove document?', message: `"${r.title}" will no longer be available to students.`, confirmLabel: 'Remove', danger: true })) { d.resources = d.resources.filter((x) => x !== r); toast('Document removed.', 'ok'); rerender(); }
    });
  },
});

/* ---------- timetable ---------- */
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYN = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
export const timetable = {
  render() {
    const d = cdata(), ed = can('resources');
    const by = DAYS.map((x) => [x, d.timetable.filter((t) => t.day === x)]).filter(([, l]) => l.length);
    const pdfs = d.resources.filter((r) => d.categories.find((c) => c.id === r.catId)?.name === 'Timetables');
    return `${header({ title: 'Timetable', sub: 'Weekly lectures', back: '/academics', actions: ed ? `<button class="btn orange sm" data-a="slot-add">${ic('plus', 16)} Add</button>` : '' })}
    ${by.length ? by.map(([day, l]) => `<div class="sec-h" style="margin-top:12px"><h2>${DAYN[day]}</h2></div><div class="list">${l.map((t) => `<div class="slot"><span class="day-pill">${day}</span><div class="grow"><b>${esc(t.course)}</b><br><small class="muted">${esc(t.time)} · ${esc(t.venue)}</small></div>${ed ? `<button class="icon-btn sm danger" data-a="slot-del" data-id="${t.id}" aria-label="Remove ${esc(t.course)}">${ic('trash', 16)}</button>` : ''}</div>`).join('')}</div>`).join('') : empty({ icon: 'calendar', title: 'No timetable yet', text: ed ? 'Add lectures, or upload a PDF timetable in the library.' : 'Your leaders have not published the timetable yet.' })}
    ${pdfs.length ? `<div class="sec-h"><h2>Timetable PDFs</h2></div><div class="list">${pdfs.map((r) => resRow(r, false)).join('')}</div>` : ''}`;
  },
};
registerActions({
  'slot-add': () => openForm({
    title: 'Add lecture', submitLabel: 'Add',
    fields: [{ name: 'day', label: 'Day', type: 'select', options: DAYS.map((x) => ({ value: x, label: DAYN[x] })) }, { name: 'time', label: 'Time', required: true, placeholder: '8:00 – 10:00', max: 20 }, { name: 'course', label: 'Course', type: 'select', options: communityOf().courses }, { name: 'venue', label: 'Venue', required: true, max: 24 }],
    onSubmit: (v) => { cdata().timetable.push({ id: uid('t'), ...v }); notifyCommunity(me().communityId, { type: 'timetable', title: 'Timetable updated', body: `${v.course} · ${DAYN[v.day]} ${v.time}`, route: '/timetable' }, me().id); toast('Lecture added.', 'ok'); rerender(); },
  }),
  'slot-del': async (el) => { if (await confirmDialog({ title: 'Remove lecture?', message: 'Students will no longer see this slot.', confirmLabel: 'Remove', danger: true })) { const d = cdata(); d.timetable = d.timetable.filter((x) => x.id !== el.dataset.id); rerender(); } },
});

/* ---------- class info ---------- */
export const info = {
  render() {
    const d = cdata(), ed = can('resources');
    return `${header({ title: 'Class Information', sub: communityOf().dept + ' · ' + communityOf().level + ' Level', back: '/academics', actions: ed ? `<button class="btn orange sm" data-a="info-add">${ic('plus', 16)} Add</button>` : '' })}
    ${d.info.length ? `<div class="stack">${d.info.map((i) => `<div class="card"><div class="row"><h3 class="grow wrap-any">${esc(i.title)}</h3>${ed ? `<button class="icon-btn sm" data-a="info-edit" data-id="${i.id}" aria-label="Edit">${ic('edit', 16)}</button><button class="icon-btn sm danger" data-a="info-del" data-id="${i.id}" aria-label="Delete">${ic('trash', 16)}</button>` : ''}</div><p class="q-body muted" style="margin-top:6px">${esc(i.body)}</p></div>`).join('')}</div>` : empty({ icon: 'info', title: 'No class information yet', text: 'Handy details about venues, contacts and procedures will appear here.' })}`;
  },
};
const infoForm = (i) => openForm({
  title: i ? 'Edit information' : 'Add information', submitLabel: 'Save', values: i || {},
  fields: [{ name: 'title', label: 'Title', required: true, max: 80 }, { name: 'body', label: 'Details', type: 'textarea', required: true, max: 600 }],
  onSubmit: (v) => { if (i) Object.assign(i, v); else cdata().info.push({ id: uid('i'), ...v }); rerender(); },
});
registerActions({
  'info-add': () => infoForm(null),
  'info-edit': (el) => infoForm(cdata().info.find((x) => x.id === el.dataset.id)),
  'info-del': async (el) => { if (await confirmDialog({ title: 'Delete entry?', message: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })) { const d = cdata(); d.info = d.info.filter((x) => x.id !== el.dataset.id); rerender(); } },
});
