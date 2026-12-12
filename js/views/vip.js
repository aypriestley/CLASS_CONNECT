// VIP membership and checkout. Payment is always completed on Paystack and verified on the server;
// nothing on this page can grant VIP by itself.
import { ic } from '../core/icons.js';
import { esc } from '../core/util.js';
import { rerender } from '../core/router.js';
import { header, openSheet, toast, registerActions, avatar, isVip, vipStyleOf, vipUserClass, usernameHTML } from '../core/ui.js';
import { me } from '../core/store.js';
import { startVipPayment, updateVipStyle } from '../core/auth.js';

export const STYLES = [
  ['aurora', 'Aurora', 'Sea-glass'],
  ['royal', 'Royal', 'Amethyst and gold'],
  ['ember', 'Ember', 'Sunset copper'],
  ['starlight', 'Starlight', 'Celestial blue'],
];
// Display copy only: the amounts that are actually charged are defined and enforced on the server (api/_vip.js).
export const PLANS = {
  monthly: { label: 'Monthly', amount: 1000, days: 30, per: 'month' },
  yearly: { label: 'Yearly', amount: 10000, days: 365, per: 'year' },
};
const naira = (n) => '₦' + n.toLocaleString('en-NG');
let preview = null;

const perk = (icon, tone, title, text) => `<div class="perk"><span class="li-ic ${tone}">${ic(icon, 20)}</span><div><b>${title}</b><small>${text}</small></div></div>`;

const styleCard = (key, name, tag, current, vipOn, username) => `<button type="button" class="style-opt vip-${key} ${current === key ? 'on' : ''}" data-a="vip-pick" data-style="${key}" aria-pressed="${current === key}">
  <span class="nm"><span>${name} <small>${tag}</small></span>${current === key ? `<span class="chk">${ic('check', 13)}</span>` : ''}</span>
  <span class="mini-bub"><span class="vip-name ${key} vip-${key}"><span class="vip-text">${esc(username)}</span><span class="vip-tag" aria-hidden="true">VIP</span></span><span style="display:block">Your message looks like this</span></span></button>`;

const YEAR_SAVE = PLANS.monthly.amount * 12 - PLANS.yearly.amount;
const YEAR_PCT = (YEAR_SAVE / (PLANS.monthly.amount * 12) * 100).toFixed(1).replace(/\.0$/, '');

export const vip = {
  render() {
    const u = me();
    const on = isVip(u);
    const forever = !!(u.isAdmin || u.vipLifetime);
    const current = on ? vipStyleOf(u) : (preview || 'aurora');
    const status = on
      ? (forever ? `${ic('check-circle', 16)} Lifetime VIP${u.isAdmin ? ' · founding administrator' : ''}` : `${ic('check-circle', 16)} Active until ${new Date(u.vipUntil).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}`)
      : `${ic('lock', 16)} Not a VIP member yet`;
    const perks = `<div class="sec-h"><h2>What you get with VIP</h2></div>
      <div class="perk-grid">${perk('sparkle', '', 'VIP label', 'The word VIP is written under your username, visible to every member.')}${perk('chat', 'or', 'Distinctive messages', 'A premium container around everything you send.')}${perk('pencil', 'gr', 'Edit your messages', 'Fix typos in your own sent text messages.')}${perk('pin', 'rd', 'Pin your messages', 'Keep your own important messages pinned in chats.')}${perk('eye', '', 'Glass interface', 'A premium glass look for the whole app: backgrounds, navigation, chat spaces and message boxes. Only VIP members see it.')}</div>
      <div class="sec-h"><h2>${on ? 'Your look' : 'Preview the looks'}</h2></div>
      <div class="style-grid">${STYLES.map(([k, n, t]) => styleCard(k, n, t, current, on, u.username)).join('')}</div>
      <p class="muted" style="font-size:12.5px;margin-top:8px">${on ? 'Tap a look to apply it. It is saved to your account and everyone sees it.' : 'This is a preview using your own username. Pick a plan below to unlock and apply a look.'}</p>`;
    return `${header({ title: 'VIP membership', sub: 'Your membership and checkout', back: '/account' })}
    <section class="vip-hero vip-${current}"><span class="overline">CLASS CONNECT VIP</span><h1>${on ? 'You are a VIP member' : 'VIP membership'}</h1>
      <div class="vip-status">${status}</div></section>

    ${on ? perks : ''}
    <div class="sec-h"><h2>${forever ? 'Membership' : on ? 'Extend your membership' : 'Choose a plan'}</h2></div>
    ${forever ? `<div class="card"><div class="row"><span class="li-ic gr">${ic('check-circle', 20)}</span><div class="li-t grow"><b>Lifetime VIP is active</b><small>No payment or renewal is needed on this account.</small></div></div></div>` : `${on ? '' : perks}
      <div class="plan-grid">
      <div class="plan"><span class="pn">Monthly</span><div class="price">${naira(PLANS.monthly.amount)} <small>/ month</small></div><ul><li>${ic('check', 15)} 30 days of VIP</li><li>${ic('check', 15)} All four looks and the glass interface</li><li>${ic('check', 15)} Edit and pin your messages</li></ul><button class="btn outline block" data-a="vip-checkout" data-plan="monthly">${on ? 'Extend' : 'Get'} monthly</button></div>
      <div class="plan best"><span class="ribbon">Save ${YEAR_PCT}%</span><span class="pn">Yearly</span><div class="price">${naira(PLANS.yearly.amount)} <small>/ year</small></div><ul><li>${ic('check', 15)} 365 days of VIP</li><li>${ic('check', 15)} <b>You save ${YEAR_PCT}%</b> (${naira(YEAR_SAVE)}) compared with 12 monthly payments of ${naira(PLANS.monthly.amount)}</li><li>${ic('check', 15)} All four looks and privileges</li></ul><button class="btn orange block" data-a="vip-checkout" data-plan="yearly">${on ? 'Extend' : 'Get'} yearly · save ${YEAR_PCT}%</button></div></div>
      <p class="secure-note">${ic('lock', 14)} Secure checkout by Paystack. VIP is activated only after the server verifies your payment.</p>`}
    <p class="support-line" style="margin-top:18px">${ic('mail', 15)}<span>Payment problem? <a href="mailto:priestleyayeni@gmail.com">priestleyayeni@gmail.com</a></span></p>`;
  },
};

registerActions({
  'vip-pick': async (el) => {
    const u = me();
    const style = el.dataset.style;
    if (!isVip(u)) { preview = style; rerender(); return; }
    if (style === vipStyleOf(u)) return;
    el.disabled = true;
    try { await updateVipStyle(style); toast('Your VIP look is saved. Everyone now sees it.', 'ok'); }
    catch (e) { toast(e.message || 'Could not update your VIP look.', 'err'); }
    rerender();
  },
  'vip-checkout': (el) => {
    const key = el.dataset.plan;
    const p = PLANS[key];
    if (!p) return;
    const u = me();
    const s = openSheet(`<div class="sheet-h"><h3>Checkout</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>
      <div class="row vip-user-card vip-${vipStyleOf(u)}">${avatar(u.username, 40)}<div><b>${usernameHTML({ ...u, vipLifetime: true })}</b><br><small class="muted">VIP ${p.label.toLowerCase()} membership</small></div></div>
      <div class="co-sum"><div class="kv"><span>Plan</span><span>VIP ${p.label}</span></div><div class="kv"><span>Access</span><span>${p.days} days${isVip(u) ? ', added to your current VIP' : ''}</span></div>${key === 'yearly' ? `<div class="kv"><span>You save</span><span>${naira(YEAR_SAVE)} (${YEAR_PCT}%)</span></div>` : ''}<div class="kv total"><span>Total</span><span>${naira(p.amount)}</span></div></div>
      <div class="co-gets"><b>You get</b><span>${ic('check', 14)} VIP label under your username</span><span>${ic('check', 14)} Glass interface across the app</span><span>${ic('check', 14)} Distinctive message box, edit and pin your messages</span></div>
      <p class="secure-note">${ic('lock', 14)} You will pay on Paystack. VIP is activated after the server verifies the payment.</p>
      <div class="sheet-actions"><button class="btn ghost" data-sheet-close>Cancel</button><button class="btn orange" data-pay>Pay ${naira(p.amount)}</button></div>`);
    s.el.querySelector('[data-pay]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true; btn.textContent = 'Opening Paystack…';
      try { const url = await startVipPayment(key); if (url) location.href = url; else throw new Error('Paystack did not return a checkout link.'); }
      catch (err) { btn.disabled = false; btn.textContent = `Pay ${naira(p.amount)}`; toast(err.message || 'Could not start Paystack checkout.', 'err'); }
    });
  },
});
