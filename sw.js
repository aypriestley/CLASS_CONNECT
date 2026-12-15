// CLASS CONNECT service worker: precaches the complete first-party app shell.
const VERSION = 'cc-v28-chat-preview-edit-fix';
const SHELL = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/fonts/dmsans-var.woff',
  '/js/views/vip.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/class-connect-loading.png',
  '/js/app.js',
  '/js/core/chatui.js',
  '/js/core/chat-persistence.js',
  '/js/core/config.js',
  '/js/core/auth.js',
  '/js/core/dmstate.js',
  '/js/core/events.js',
  '/js/core/icons.js',
  '/js/core/pwa.js',
  '/js/core/remote.js',
  '/js/core/router.js',
  '/js/core/sandbox.js',
  '/js/core/shell.js',
  '/js/core/storage.js',
  '/js/core/store.js',
  '/js/core/theme.js',
  '/js/core/ui.js',
  '/js/core/util.js',
  '/js/core/voice.js',
  '/js/data/seed.js',
  '/js/views/academics.js',
  '/js/views/account.js',
  '/js/views/announcements.js',
  '/js/views/assignments.js',
  '/js/views/chat.js',
  '/js/views/home.js',
  '/js/views/leader.js',
  '/js/views/public.js',
  '/js/views/qa.js',
  '/js/views/setup.js',
  '/boot/analytics.js',
  '/boot/theme-init.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data?.json() || {}; } catch { data = { body: event.data?.text() || 'You have a new CLASS CONNECT update.' }; }
  event.waitUntil(self.registration.showNotification(data.title || 'CLASS CONNECT', {
    body: data.body || 'You have a new update.',
    icon: data.icon || '/icons/icon-192.png',
    badge: data.badge || '/icons/icon-192.png',
    tag: data.tag || 'class-connect-update',
    data: { url: data.url || '/notifications' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/notifications', self.location.origin).href;
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const existing = list.find((client) => client.url.startsWith(self.location.origin));
    if (existing) { existing.focus(); existing.navigate(target); return; }
    return clients.openWindow(target);
  }));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_vercel/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }

  // Stale-while-revalidate for first-party modules, styles and images.
  event.respondWith(caches.open(VERSION).then(async (cache) => {
    const cached = await cache.match(request);
    const network = fetch(request).then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    }).catch(() => cached);
    return cached || network;
  }));
});
