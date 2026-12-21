const CACHE_NAME = "safesos-shell-v2";
const SHELL_URLS = ["/", "/safesos-neighborhood.png"];

function safeNotificationUrl(value) {
  try {
    const target = new URL(typeof value === "string" ? value : "/", self.location.origin);
    if (target.origin === self.location.origin) return `${target.pathname}${target.search}${target.hash}`;
    if (target.protocol === "https:" && !target.username && !target.password) return target.href;
    return "/";
  } catch {
    return "/";
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data?.json() ?? {}; } catch { payload = { body: event.data?.text() ?? "Open Surakshit SOS to view the latest safety notice." }; }
  const title = typeof payload.title === "string" ? payload.title.slice(0, 120) : "Surakshit SOS safety notice";
  const options = {
    body: typeof payload.body === "string" ? payload.body.slice(0, 500) : "Open Surakshit SOS to view the latest safety notice.",
    tag: typeof payload.tag === "string" ? payload.tag.slice(0, 120) : "safesos-notice",
    renotify: true,
    requireInteraction: true,
    vibrate: [300, 150, 300, 150, 300],
    data: { url: safeNotificationUrl(payload.url) },
    icon: "/icon.svg",
    badge: "/icon.svg",
  };
  event.waitUntil(self.registration.showNotification(title, options));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(safeNotificationUrl(event.notification.data?.url), self.location.origin);
  if (target.origin !== self.location.origin) {
    event.waitUntil(self.clients.openWindow(target.href));
    return;
  }
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => client.url.startsWith(self.location.origin));
    if (existing) return existing.navigate(target.href).then(() => existing.focus());
    return self.clients.openWindow(target.href);
  }));
});

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("safesos-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    // Only the public home shell is safe to cache. Other routes can contain
    // user-specific or admin content and must not persist on shared devices.
    if (url.pathname !== "/") {
      event.respondWith(fetch(request));
      return;
    }
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) void caches.open(CACHE_NAME).then((cache) => cache.put("/", response.clone()));
        return response;
      }).catch(async () => (await caches.match("/")) ?? Response.error(),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const update = fetch(request).then((response) => {
        if (response.ok) void caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
        return response;
      }).catch(() => cached ?? Response.error());
      return cached ?? update;
    }),
  );
});
