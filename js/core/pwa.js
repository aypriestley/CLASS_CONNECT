// PWA: service worker registration, native install prompt, and install instructions where no prompt exists.
import { ic } from './icons.js';
import { openSheet, toast, registerActions } from './ui.js';

let deferred = null;
const DISMISS = 'cc.installBannerDismissed';
const FLAG = 'cc.installed';
let pwaInitialized = false;
let registrationPromise = null;

// App startup awaits network requests, so capture the browser event as soon as this module loads.
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
const flagged = () => { try { return localStorage.getItem(FLAG) === '1'; } catch (e) { return false; } };
export const isInstalled = () => isStandalone() || flagged();
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && (location.protocol === 'https:' || location.hostname === 'localhost');
export const pushPermission = () => pushSupported() ? Notification.permission : 'unsupported';
const decodeKey = (value) => { const pad = '='.repeat((4 - value.length % 4) % 4); const raw = atob((value + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };

const ua = navigator.userAgent || '';
const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|Twitter|TikTok|; wv\)/i.test(ua);
const isAndroid = /android/i.test(ua);

function hideButtons() { document.querySelectorAll('[data-pwa]').forEach((n) => (n.hidden = true)); }

export function initPwa() {
  if (pwaInitialized) return;
  pwaInitialized = true;
  addEventListener('appinstalled', () => { deferred = null; try { localStorage.setItem(FLAG, '1'); } catch (e) { /* ignore */ } hideButtons(); toast('CLASS CONNECT installed.', 'ok'); });
  matchMedia('(display-mode: standalone)').addEventListener?.('change', (e) => e.matches && hideButtons());
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    registrationPromise = navigator.serviceWorker.register('/sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('A new version is ready. Close and reopen the app to update.'); });
      });
      void reg.update().catch(() => {});
    }).catch(() => { /* app still works without offline support */ return null; });
  }
}

export async function enablePushNotifications() {
  if (!pushSupported()) throw new Error('Push notifications are not supported by this browser. Install CLASS CONNECT from Chrome or Edge and try again.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notification permission was not granted. You can enable it from your browser settings.');
  const keyResponse = await fetch('/api/push?action=public-key', { credentials: 'include', cache: 'no-store' });
  const keyData = await keyResponse.json().catch(() => ({}));
  if (!keyResponse.ok || !keyData.publicKey) throw new Error(keyData.error || 'Push notifications are not configured yet.');
  const registration = await (registrationPromise || navigator.serviceWorker.ready);
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(keyData.publicKey) });
  const response = await fetch('/api/push', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'subscribe', subscription: subscription.toJSON() }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Could not save push notification settings.');
  return subscription;
}

export async function disablePushNotifications() {
  if (!pushSupported()) return;
  const registration = await (registrationPromise || navigator.serviceWorker.ready);
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  await fetch('/api/push', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'unsubscribe', endpoint: subscription.endpoint }) });
  await subscription.unsubscribe();
}

/** Button markup. Hidden automatically once installed. */
export const installButton = (cls = 'btn orange sm', label = 'Install App') =>
  `<button type="button" class="${cls}" data-pwa data-a="pwa-install" ${isInstalled() ? 'hidden' : ''}>${ic('download', 16)} ${label}</button>`;

export const installBanner = () => {
  if (isInstalled()) return '';
  try { if (Date.now() - Number(localStorage.getItem(DISMISS) || 0) < 7 * 864e5) return ''; } catch (e) { /* ignore */ }
  return `<div class="install-banner" data-pwa><span class="li-ic or">${ic('phone', 22)}</span><div class="grow"><b>Install CLASS CONNECT</b><br><small>Add it to your home screen for quick, full-screen access.</small></div><button class="btn orange sm" data-a="pwa-install">Install</button><button class="icon-btn sm" data-a="pwa-dismiss" aria-label="Dismiss">${ic('close', 16)}</button></div>`;
};

function instructions() {
  const li = (n, t) => `<li><span class="step-n">${n}</span><span>${t}</span></li>`;
  let steps; let title = 'Install CLASS CONNECT';
  if (isIOS) steps = `<p class="muted">On iPhone and iPad, installing is done from Safari.</p><ol class="steps">${li(1, 'Open this page in <b>Safari</b> (not inside another app).')}${li(2, 'Tap the <b>Share</b> button at the bottom of the screen.')}${li(3, 'Scroll and tap <b>Add to Home Screen</b>.')}${li(4, 'Tap <b>Add</b>. CLASS CONNECT now opens like an app.')}</ol>`;
  else if (inApp) steps = `<p class="muted">This page is open inside another app, which can't install it.</p><ol class="steps">${li(1, 'Tap the menu (⋮ or …) in the corner.')}${li(2, 'Choose <b>Open in Chrome</b> or <b>Open in browser</b>.')}${li(3, 'In Chrome, tap ⋮ then <b>Install app</b> or <b>Add to Home screen</b>.')}</ol>`;
  else if (isAndroid) steps = `<p class="muted">Your browser did not offer the one-tap install, but you can still add it.</p><ol class="steps">${li(1, 'Open this page in <b>Chrome</b>.')}${li(2, 'Tap the <b>⋮</b> menu at the top right.')}${li(3, 'Tap <b>Install app</b> (or <b>Add to Home screen</b>).')}${li(4, 'Confirm. The app appears on your home screen.')}</ol>`;
  else steps = `<p class="muted">On a computer, use Chrome or Edge.</p><ol class="steps">${li(1, 'Look for the <b>install icon</b> at the right end of the address bar.')}${li(2, 'Or open the browser menu and choose <b>Install CLASS CONNECT</b>.')}${li(3, 'Confirm. It opens in its own window.')}</ol><p class="muted" style="font-size:13px">Firefox and Safari on desktop don't support installing web apps.</p>`;
  openSheet(`<div class="sheet-h"><h3>${title}</h3><button class="icon-btn" data-sheet-close aria-label="Close">${ic('close')}</button></div>${steps}<div class="sheet-actions"><button class="btn primary" data-sheet-close>Got it</button></div>`);
}

registerActions({
  'pwa-install': async () => {
    if (isInstalled()) { toast('CLASS CONNECT is already installed.'); hideButtons(); return; }
    if (deferred) {
      const p = deferred; deferred = null;
      p.prompt();
      const { outcome } = await p.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (outcome === 'accepted') { try { localStorage.setItem(FLAG, '1'); } catch (e) { /* ignore */ } hideButtons(); }
      else toast('Install cancelled. You can try again from Account.');
      return;
    }
    instructions();
  },
  'pwa-dismiss': () => { try { localStorage.setItem(DISMISS, String(Date.now())); } catch (e) { /* ignore */ } document.querySelectorAll('.install-banner').forEach((n) => n.remove()); },
});
