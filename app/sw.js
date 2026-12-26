// BMVS app service worker: lets phones install the app. Always uses the network so members get the newest version.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () {});
// 26 Dec 2026: push notifications (Firebase Cloud Messaging web push, sent by the Founder's free Apps Script)
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  var n = d.notification || {}, x = d.data || {};
  var link = (d.fcmOptions && d.fcmOptions.link) || x.link || '/app/';
  e.waitUntil(self.registration.showNotification(n.title || 'BMVS ONE', { body: n.body || '', icon: '/app/assets/icon-192.png', badge: '/app/assets/icon-192.png', data: { link: link } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var u = (e.notification.data && e.notification.data.link) || '/app/';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf('/app/') >= 0 && 'focus' in cs[i]) return cs[i].focus(); }
    return clients.openWindow(u);
  }));
});
