// Shared messaging engine used by General Chat, private class-rep messages and the leaders lounge.
// Text messages (+ PDF where enabled). No audio, stickers, images or video.
import { ic } from './icons.js';
import { esc, fmtTime, dayLabel, pickPdf } from './util.js';
import { avatar, pdfChip, registerAtts, openSheet, openForm, toast, skeleton, empty, pdfNote, richText, isVip, vipUserClass, usernameHTML } from './ui.js';
import { S } from './store.js';

const preview = (m) => (m.deleted ? 'Message removed' : m.type === 'voice' ? 'Voice notes are no longer supported' : m.type === 'pdf' ? 'PDF: ' + m.file.name : m.text);

export function chatHTML({ head = '', banner = '' }) {
  return `<section class="chat" data-chat>${head}${banner}<div data-pins></div><div class="chat-body" data-body></div><div class="composer" data-composer></div></section>`;
}

export function mountChat(root, cfg) {
  const el = root.querySelector('[data-chat]');
  const body = el.querySelector('[data-body]');
  const comp = el.querySelector('[data-composer]');
  const pinsEl = el.querySelector('[data-pins]');
  const seen = new Set();
  const st = { reply: null, atts: [], ghost: false, rec: null, recState: 'idle', text: '', draft: null, loaded: false };
  const desktop = () => matchMedia('(min-width:860px)').matches;
  const canUseGhost = () => !!cfg.allowGhost && isVip(S.users.find((u) => u.id === cfg.me?.()));
  let typingTimer = null, typingActive = false, presencePoll = null, messagePoll = null, lastSignature = '';
  const presenceLine = el.querySelector('[data-presence]');
  const typingLine = el.querySelector('[data-typing]');
  const presenceRequest = (body) => fetch('/api/dm-presence', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  const setTyping = (on) => { if (!cfg.presenceTargetId || typingActive === on) return; typingActive = on; void presenceRequest({ action: 'typing', targetId: cfg.presenceTargetId, typing: on }); };
  const seenText = (ts) => { if (!ts) return 'Last seen unavailable'; const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000)); if (mins < 1) return 'Last seen just now'; if (mins < 60) return `Last seen ${mins}m ago`; const hrs = Math.floor(mins / 60); if (hrs < 24) return `Last seen ${hrs}h ago`; return `Last seen ${Math.floor(hrs / 24)}d ago`; };
  const pollPresence = async () => { if (!cfg.presenceTargetId) return; try { const r = await fetch(`/api/dm-presence?userId=${encodeURIComponent(cfg.presenceTargetId)}`, { credentials: 'include', cache: 'no-store' }); const p = await r.json(); if (!r.ok) throw new Error(); if (presenceLine) presenceLine.textContent = p.online ? 'Online' : seenText(p.lastSeen); if (typingLine) { typingLine.hidden = !p.typing; typingLine.textContent = p.typing ? `${cfg.presenceTargetName || 'They'} is typing` : ''; } cfg.onPresencePoll?.(); } catch { if (presenceLine) presenceLine.textContent = 'Status unavailable'; if (typingLine) typingLine.hidden = true; } };
  if (cfg.presenceTargetId) { void pollPresence(); presencePoll = setInterval(() => { if (!root.isConnected) { clearInterval(presencePoll); clearTimeout(typingTimer); setTyping(false); return; } void pollPresence(); }, 6000); }

  /* ---------- message list ---------- */
  const msgHTML = (m, all) => {
    const w = cfg.who(m);
    const cls = ['msg', seen.size && !seen.has(m.id) ? 'pop' : '', m.pinned && !m.deleted ? 'pinned' : '', w.mine ? 'me' : '', w.ghost ? 'ghost' : '', m.deleted ? 'removed' : '', m.flagged && cfg.showFlags ? 'flagged' : '', vipUserClass(w.user)].filter(Boolean).join(' ');
    const av = w.mine ? '' : w.ghost ? `<span class="avatar" style="width:30px;height:30px;background:#6b7194">${ic('ghost', 16)}</span>` : avatar(w.name, 30);
    if (m.deleted) {
      return `<div class="${cls}">${av}<div class="bubble"><span class="b-text">${esc(cfg.removedText ? cfg.removedText(m) : 'Message removed')}</span></div></div>`;
    }
    if (m.file) registerAtts([m.file]);
    const q = m.replyTo && all.find((x) => x.id === m.replyTo);
    const quote = q ? `<div class="reply-q"><b>${esc(cfg.who(q).name)}</b><span>${esc(preview(q))}</span></div>` : '';
    const content = m.type === 'voice' ? '<div class="b-text">Voice notes are no longer supported. Please resend as text.</div>' : m.type === 'pdf' ? pdfChip(m.file) : `<div class="b-text">${richText(m.text)}</div>`;
    const readAt = typeof cfg.readAt === 'function' ? Number(cfg.readAt() || 0) : 0;
    const receipt = w.mine && readAt > Number(m.ts || 0) ? '<span class="read-receipt" aria-label="Seen">Seen</span>' : '';
    const senderUser = w.user || (m.senderId ? S.users.find((u) => u.id === m.senderId) : null) || { username: w.name || 'Member' };
    const displayName = w.ghost
      ? `<span>${esc(w.mine ? 'You' : w.name || 'Anonymous')}</span>`
      : usernameHTML({ ...senderUser, username: senderUser.username || w.name || 'Member' });
    const name = `<div class="b-name">${displayName}${w.ghost ? `<span class="ghost-tag">${ic('ghost', 11)} ${w.mine ? 'Ghost' : 'Anonymous'}</span>` : ''}${w.role ? `<span class="role">${esc(w.role)}</span>` : ''}</div>`;
    return `<div class="${cls}">${av}<div class="bubble" role="button" tabindex="0" data-c="bubble" data-id="${m.id}">${name}${quote}${content}<div class="b-time">${m.pinned ? `<span class="pin-tag">${ic('pin', 11)} Pinned</span>` : ''}${m.flagged && cfg.showFlags ? `<span class="badge or">${ic('flag', 11)} Reported</span>` : ''}${fmtTime(m.ts)}${m.editedAt ? '<span class="edited-tag">edited</span>' : ''}${receipt}</div></div></div>`;
  };
  const listHTML = () => {
    const all = cfg.getMessages();
    if (!all.length) return empty({ icon: 'chat', title: cfg.emptyTitle || 'No messages yet', text: cfg.emptyText || 'Start the conversation.' });
    let last = '';
    return all.map((m) => {
      const dl = dayLabel(m.ts);
      const sep = dl !== last ? `<div class="day-sep">${dl}</div>` : '';
      last = dl;
      return sep + msgHTML(m, all);
    }).join('');
  };
  const refresh = (force = false) => {
    if (!st.loaded) return;
    const near = body.scrollHeight - body.scrollTop - body.clientHeight < 140;
    lastSignature = signature();
    body.innerHTML = listHTML();
    cfg.getMessages().forEach((m) => seen.add(m.id));
    drawPins();
    if (force || near) body.scrollTop = body.scrollHeight;
  };
  const signature = () => cfg.getMessages().map((m) => `${m.id}:${m.deleted ? 1 : 0}${m.pinned ? 1 : 0}${m.flagged ? 1 : 0}:${m.editedAt || 0}`).join(',') + '|' + (typeof cfg.readAt === 'function' ? Number(cfg.readAt() || 0) : 0);
  messagePoll = setInterval(() => {
    if (!root.isConnected) { clearInterval(messagePoll); return; }
    if (signature() !== lastSignature) refresh(); // redraw only when a message actually changed, so scrolling and selecting are not interrupted
  }, 2000);
  const pinned = () => cfg.getMessages().filter((m) => m.pinned && !m.deleted);
  function drawPins() {
    const p = pinned();
    if (!p.length) { pinsEl.innerHTML = ''; return; }
    const m = p[p.length - 1];
    pinsEl.innerHTML = `<button type="button" class="pin-strip" data-c="pins" aria-label="Pinned messages">${ic('pin', 18)}<span class="grow"><b>${p.length > 1 ? p.length + ' PINNED MESSAGES' : 'PINNED MESSAGE'}</b><span class="t">${esc(cfg.who(m).name)}: ${esc(preview(m))}</span></span>${p.length > 1 ? ic('chevR', 16) : ''}</button>`;
  }
  function jumpTo(id) {
    const b = body.querySelector(`[data-id="${id}"]`);
    if (!b) return;
    b.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const msg = b.closest('.msg'); msg.classList.remove('flash'); void msg.offsetWidth; msg.classList.add('flash');
  }

  /* ---------- composer ---------- */
  const sendMode = () => st.text.trim() || st.atts.length;
  const sendBtn = () => `<button type="button" class="send-btn" data-c="send" aria-label="Send message" ${!sendMode() ? 'disabled' : ''}>${ic('send', 20)}</button>`;

  const drawComposer = () => {
    const replyBar = st.reply ? `<div class="reply-bar"><div class="grow"><b>Replying to ${esc(cfg.who(st.reply).name)}</b><span>${esc(preview(st.reply))}</span></div><button type="button" class="icon-btn sm" data-c="reply-x" aria-label="Cancel reply">${ic('close', 16)}</button></div>` : '';
    const ghostNote = st.ghost && canUseGhost() ? `<div class="ghost-note">${ic('ghost', 20)}<div><b>Ghost Mode is on</b><br><small>You appear as ${esc(cfg.ghostName())}. Leaders with permission can identify senders.</small></div></div>` : '';
    const att = st.atts.length ? `<div class="attach-bar stack">${st.atts.map((a) => pdfChip(a, { removable: true })).join('')}</div>` : '';
    registerAtts(st.atts);
    comp.innerHTML = `${replyBar}${ghostNote}${att}<div class="composer-row">
      ${cfg.allowGhost ? `<button type="button" class="tool-btn ${st.ghost && canUseGhost() ? 'on' : ''}" data-c="ghost" aria-pressed="${st.ghost && canUseGhost()}" aria-label="${canUseGhost() ? 'Toggle Ghost Mode' : 'Ghost Mode is a VIP feature'}" title="${canUseGhost() ? 'Ghost Mode' : 'VIP feature'}">${ic(canUseGhost() ? 'ghost' : 'lock', 22)}</button>` : ''}
      ${cfg.allowPdf ? `<button type="button" class="tool-btn" data-c="attach" aria-label="Attach PDF document" title="Attach PDF (PDF only)">${ic('clip', 22)}</button>` : ''}
      <textarea rows="1" maxlength="2000" placeholder="${esc(cfg.placeholder || 'Type a message…')}" aria-label="Message">${esc(st.text)}</textarea>
      <span data-sendslot>${sendBtn()}</span></div>
      ${cfg.allowPdf ? `<div class="rec-note">Attach PDF documents only. No images or videos.</div>` : ''}`;
  };

  /* ---------- sending ---------- */
  const doSend = async () => {
    const text = st.text.trim();
    const atts = st.atts.slice();
    if (!text && !atts.length) return;
    clearTimeout(typingTimer); setTyping(false);
    let replyTo = st.reply?.id || null;
    const ghost = st.ghost && canUseGhost();
    const base = () => { const b = { replyTo, ghost }; replyTo = null; return b; };
    // Like WhatsApp: the message appears and the box clears straight away. Saving carries on in the background.
    // Each onSend adds its message synchronously, then saves; the save is what we wait for below.
    const jobs = [];
    if (text) jobs.push({ kind: 'text', run: cfg.onSend({ ...base(), type: 'text', text }) });
    for (const f of atts) jobs.push({ kind: 'pdf', file: f, run: cfg.onSend({ ...base(), type: 'pdf', file: f }) });
    st.text = ''; st.atts = []; st.reply = null;
    drawComposer();
    refresh(true);
    comp.querySelector('textarea')?.focus(); // still inside the tap, so the phone keyboard stays open
    const results = await Promise.allSettled(jobs.map((j) => j.run));
    const failed = jobs.filter((_, i) => results[i].status === 'rejected');
    if (!failed.length) { refresh(true); return; }
    // Put back what could not be saved so nothing the person typed is lost.
    const reason = results.find((r) => r.status === 'rejected')?.reason;
    toast(reason?.message || 'Your message could not be sent. Please try again.', 'err');
    if (failed.some((j) => j.kind === 'text') && !st.text) st.text = text;
    failed.filter((j) => j.kind === 'pdf').forEach((j) => st.atts.push(j.file));
    drawComposer();
    refresh();
  };

  /* ---------- events ---------- */
  // Tapping Send must not pull focus out of the box, or the phone keyboard closes after every message.
  el.addEventListener('mousedown', (e) => { if (e.target.closest('[data-c="send"]')) e.preventDefault(); });
  el.addEventListener('input', (e) => {
    if (e.target.tagName !== 'TEXTAREA') return;
    st.text = e.target.value;
    if (cfg.presenceTargetId) { if (st.text.trim()) { setTyping(true); clearTimeout(typingTimer); typingTimer = setTimeout(() => setTyping(false), 2200); } else { clearTimeout(typingTimer); setTyping(false); } }
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(120, e.target.scrollHeight) + 'px';
    const slot = comp.querySelector('[data-sendslot]');
    if (slot) slot.innerHTML = sendBtn();
  });
  el.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' && e.key === 'Enter' && !e.shiftKey && desktop()) { e.preventDefault(); doSend(); }
    if (e.target.dataset?.c === 'bubble' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); }
  });
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-c]');
    if (!t) return;
    const c = t.dataset.c;
    if (c === 'bubble') {
      if (e.target.closest('.pdf-open')) return;
      return openMenu(t.dataset.id);
    }
    if (c === 'pins') {
      const p = pinned();
      if (p.length === 1) return jumpTo(p[0].id);
      const s = openSheet(`<div class="sheet-h"><h3>Pinned messages</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div><div class="list">${p.slice().reverse().map((m) => `<button class="li" data-j="${m.id}"><span class="li-ic or">${ic('pin', 18)}</span><span class="li-t"><b>${esc(cfg.who(m).name)}</b><small>${esc(preview(m))}</small></span></button>`).join('')}</div>`);
      s.el.addEventListener('click', (e) => { const j = e.target.closest('[data-j]'); if (j) { s.close(); setTimeout(() => jumpTo(j.dataset.j), 120); } });
      return;
    }
    if (c === 'send') return doSend();
    if (c === 'reply-x') { st.reply = null; return drawComposer(); }
    if (c === 'ghost') {
      if (!canUseGhost()) return toast('Ghost Mode is a VIP feature. Upgrade to unlock anonymous posting.', 'err');
      st.ghost = !st.ghost; drawComposer(); toast(st.ghost ? 'Ghost Mode on. You are anonymous to other students.' : 'Ghost Mode off.'); return;
    }
    if (c === 'attach') {
      const r = await pickPdf({ visibility: cfg.fileVisibility || 'community', threadUser: cfg.fileThreadUser, groupId: cfg.fileGroupId });
      if (!r) return;
      if (r.error) return toast(r.error, 'err');
      st.atts.push(r.file);
      return drawComposer();
    }
  });
  el.addEventListener('click', (e) => {
    const rm = e.target.closest('.attach-bar [data-a="remove-att"]');
    if (rm) { e.stopPropagation(); st.atts = st.atts.filter((a) => a.id !== rm.dataset.id); drawComposer(); }
  }, true);

  /* ---------- message menu ---------- */
  function openMenu(id) {
    const m = cfg.getMessages().find((x) => x.id === id);
    if (!m || m.deleted) return;
    const own = m.senderId === cfg.me?.();
    const vipOwn = own && isVip(S.users.find((u) => u.id === cfg.me?.()));
    const mayPin = !!cfg.canPin?.(m) || vipOwn;
    const items = [{ k: 'reply', label: 'Reply', icon: 'reply' }, ...(mayPin ? [{ k: m.pinned ? 'unpin' : 'pin', label: m.pinned ? 'Unpin message' : 'Pin my message', icon: 'pin' }] : []), ...(vipOwn && m.type === 'text' ? [{ k: 'edit', label: 'Edit my message', icon: 'edit' }] : []), ...(m.type === 'text' ? [{ k: 'copy', label: 'Copy text', icon: 'file' }] : []), ...(cfg.menu ? cfg.menu(m) : [])];
    const s = openSheet(`<div class="sheet-h"><h3>Message</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <div class="menu-list">${items.map((i) => `<button type="button" data-k="${i.k}" class="${i.danger ? 'danger' : ''}">${ic(i.icon, 20)}${esc(i.label)}</button>`).join('')}</div>`);
    s.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      s.close();
      if (b.dataset.k === 'reply') {
        st.reply = m;
        const w = cfg.who(m);
        if (!w.mine && cfg.tagOnReply !== false) { const tag = '@' + w.name + ' '; if (!st.text.includes(tag)) st.text = tag + st.text; }
        drawComposer();
        const ta = comp.querySelector('textarea');
        if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; }
      }
      else if (b.dataset.k === 'pin' || b.dataset.k === 'unpin') {
        m.pinned = b.dataset.k === 'pin'; m.pinnedBy = m.pinned ? cfg.me?.() : null;
        refresh(); toast(m.pinned ? 'Message pinned.' : 'Message unpinned.', 'ok');
      }
      else if (b.dataset.k === 'edit') {
        if (!isVip(S.users.find((u) => u.id === cfg.me?.())) || m.senderId !== cfg.me?.() || m.type !== 'text') return toast('Message editing is a VIP privilege.', 'err');
        openForm({ title: 'Edit your message', submitLabel: 'Save changes', values: { text: m.text || '' }, fields: [{ name: 'text', label: 'Message', type: 'textarea', rows: 4, max: 4000, required: true }], onSubmit: async (v) => {
          const next = String(v.text || '').trim();
          if (!next) return { text: 'Message cannot be empty.' };
          if (next === m.text) return;
          const previous = { text: m.text, editedAt: m.editedAt };
          m.text = next;
          m.editedAt = Date.now();
          try {
            if (!cfg.onEdit || !(await cfg.onEdit(m))) throw new Error('Your changes could not be saved. Check your connection and try again.');
          } catch (error) {
            m.text = previous.text;
            m.editedAt = previous.editedAt;
            refresh();
            return error.message || 'Your changes could not be saved. Check your connection and try again.';
          }
          refresh();
          toast('Message updated.', 'ok');
        } });
      }
      else if (b.dataset.k === 'copy') { navigator.clipboard?.writeText(m.text).then(() => toast('Copied.', 'ok'), () => toast('Copy not available.', 'err')); }
      else cfg.onAction?.(b.dataset.k, m, { refresh });
    });
  }

  /* ---------- boot ---------- */
  drawComposer();
  const key = 'chat:' + cfg.key;
  if (S.flags[key]) { st.loaded = true; refresh(true); }
  else {
    body.innerHTML = skeleton(6);
    setTimeout(() => { S.flags[key] = true; st.loaded = true; refresh(true); }, 420);
  }
  return { refresh, st, cleanup: () => { clearInterval(presencePoll); clearInterval(messagePoll); clearTimeout(typingTimer); setTyping(false); } };
}
