// Updated automatically before every Hosting deployment.
importScripts('/release.js');
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
// Requests go straight to the network; personnel data is never cached here.
// Notification click: focus an open app window (or open one) at the notification's page.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(c => c.url.startsWith(self.location.origin));
    if (win) return win.focus().then(w => (w && 'navigate' in w ? w.navigate(url) : w)).catch(() => win.focus());
    return self.clients.openWindow(url);
  }));
});
