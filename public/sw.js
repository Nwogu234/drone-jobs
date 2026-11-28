/* Drone Jobs service worker: shows instant job alerts and opens the job on tap. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "New drone job near you", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "New drone job near you";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "Tap to see the job and quote.",
      icon: "/icon.svg",
      badge: "/icon.svg",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      requireInteraction: true,
      data: { url: data.url || "/pilot/bids" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/pilot/bids";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const win of windows) {
        if (win.url === url && "focus" in win) return win.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
