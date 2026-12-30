/* ClearPath service worker: offline-first static app. Version is stamped at build time by scripts/postbuild.mjs. */
const VERSION = "__CLEARPATH_VERSION__";
const SHELL = `clearpath-shell-${VERSION}`;
const DATA = `clearpath-data-${VERSION}`;
const HEAVY = "clearpath-engines-v1"; // duckdb / pdf.js / pagefind: large, content-stable, kept across versions
const PRECACHE = ["/", "/workflows/", "/xray/", "/vault/", "/plan/", "/manifest.webmanifest", "/icon.svg", "/data/corpus.json", "/data/redflags.json", "/data/search-docs.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("clearpath-") && ![SHELL, DATA, HEAVY].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = (await cache.match(req)) || (await caches.match(req, { ignoreSearch: true }));
    return hit || (await caches.match("/")) || Response.error();
  }
}

async function cacheFirst(req, cacheName) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(cacheName)).put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const update = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || update;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    if (url.hostname === "cdn.jsdelivr.net") event.respondWith(cacheFirst(req, HEAVY));
    return;
  }
  if (req.mode === "navigate") return event.respondWith(networkFirst(req, SHELL));
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(req, SHELL));
  if (url.pathname.startsWith("/duckdb/") || url.pathname.startsWith("/pdfjs/")) return event.respondWith(cacheFirst(req, HEAVY));
  if (url.pathname.startsWith("/data/") || url.pathname.startsWith("/_pagefind/") || url.pathname.startsWith("/schemas/")) return event.respondWith(staleWhileRevalidate(req, DATA));
  event.respondWith(staleWhileRevalidate(req, SHELL));
});

// Corridor packs: the vault page asks the worker to cache a list of pages and data shards.
self.addEventListener("message", (event) => {
  const msg = event.data || {};
  const port = event.ports && event.ports[0];
  if (msg.type === "cache-urls" && Array.isArray(msg.urls) && port) {
    (async () => {
      const cache = await caches.open(DATA);
      let done = 0;
      for (const u of msg.urls) {
        try {
          const res = await fetch(u, { cache: "no-cache" });
          if (res.ok) await cache.put(u, res);
        } catch {
          /* keep going; report progress honestly */
        }
        done++;
        port.postMessage({ type: "progress", done, total: msg.urls.length });
      }
      port.postMessage({ type: "done", done, total: msg.urls.length });
    })();
  } else if (msg.type === "version" && port) {
    port.postMessage({ type: "version", version: VERSION });
  }
});
