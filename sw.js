// Boîte à outils — fonctionnement hors ligne
// La page est servie depuis le cache (instantané, sans Internet) ;
// si Internet est disponible, la dernière version est récupérée en arrière-plan
// et sera utilisée à l'ouverture suivante.
const CACHE = "boite-a-outils";
const FILES = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => Promise.all(["aide.html", "prompts-ia.txt"].map(f => c.add(f).catch(() => {}))))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const home = req.mode === "navigate" && !/aide\.html$/.test(new URL(req.url).pathname), key = home ? "./" : req;
  e.respondWith(caches.open(CACHE).then(async c => {
    const cached = await c.match(key, {ignoreSearch: true});
    const update = fetch(req, {cache: "no-cache"}).then(async res => {
      if (res.ok && res.type === "basic") {
        const tag = r => r.headers.get("etag") || r.headers.get("last-modified");
        const changed = cached && home && tag(cached) && tag(res) !== tag(cached);
        await c.put(key, res.clone());
        if (changed) (await self.clients.matchAll()).forEach(cl => cl.postMessage("updated"));
      }
      return res;
    }).catch(() => null);
    // l'aide : dernière version tout de suite si Internet répond en moins de 3 s, sinon la copie gardée
    if (cached && /aide\.html$/.test(new URL(req.url).pathname)) { e.waitUntil(update); return (await Promise.race([update.then(r => r && r.ok ? r : null), new Promise(r => setTimeout(r, 3000, null))])) || cached; }
    if (cached) { e.waitUntil(update); return cached; }
    return (await update) || new Response("Hors ligne", {status: 503});
  }));
});
