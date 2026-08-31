const CACHE_NAME = "daily-earnings-v1";
const SHELL = [
  "/",
  "/index.html",
  "/styles.css",
  "/app.js",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-512-maskable.png",
  "/icons/apple-touch-icon.png",
  "/records/records-data.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

function sameOrigin(request) {
  return new URL(request.url).origin === self.location.origin;
}

function cacheKey(request) {
  const url = new URL(request.url);
  url.search = "";
  return url.href;
}

async function fromCache(request) {
  const cache = await caches.open(CACHE_NAME);
  return (await cache.match(cacheKey(request))) || cache.match(request);
}

async function putCache(request, response) {
  if (!response || !response.ok) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(cacheKey(request), response.clone());
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    await putCache(request, response);
    return response;
  } catch {
    const cached = await fromCache(request);
    if (cached) return cached;
    throw new Error("offline");
  }
}

async function staleWhileRevalidate(request) {
  const cached = await fromCache(request);
  const network = fetch(request)
    .then(async (response) => {
      await putCache(request, response);
      return response;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !sameOrigin(request)) return;
  const path = new URL(request.url).pathname;
  if (path.startsWith("/api/") || path.startsWith("/records/")) {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});
