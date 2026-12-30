// Keeps the feed, the map and the list of public debates readable without a connection. Nothing else is stored:
// which reports, people or searches someone opened must not stay on the device.
const store = "el4tico-v3";
const storedPage = /^\/(es|en)(\/map|\/board)?$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== store).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  ),
);

async function keep(request, response) {
  if (response.ok) await (await caches.open(store)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (/^\/(_next\/static|brand|icons)\//.test(url.pathname)) {
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((r) => keep(request, r))));
  } else if (request.mode === "navigate" && storedPage.test(url.pathname) && !url.search) {
    event.respondWith(
      fetch(request)
        .then((response) => keep(request, response))
        .catch(async () => (await caches.match(request)) ?? Response.error()),
    );
  }
});
