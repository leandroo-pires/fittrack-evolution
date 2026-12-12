/* FitTrack — service worker.
 * - /assets/* (arquivos com hash no nome): cache primeiro.
 * - Navegação: rede primeiro; sem rede, usa a última cópia da página ou /offline.html.
 * - Só intercepta GET da mesma origem: Supabase, fontes e qualquer outro domínio passam direto.
 * - Dados (treinos, fotos, etc.) NUNCA são cacheados aqui: vêm sempre do Supabase.
 * Para forçar a renovação dos caches, aumente VERSION. */
const VERSION = "v3";
const ASSETS_CACHE = `fittrack-assets-${VERSION}`;
const PAGES_CACHE = `fittrack-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const MAX_ASSETS = 150;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES_CACHE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("fittrack-") && k !== ASSETS_CACHE && k !== PAGES_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === "/sw.js") return;

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(cacheFirst(req));
  } else if (req.mode === "navigate") {
    event.respondWith(networkFirstPage(req));
  } else if (/\.(png|ico|json|svg)$/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(ASSETS_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    await trim(cache, MAX_ASSETS);
  }
  return res;
}

async function networkFirstPage(req) {
  const cache = await caches.open(PAGES_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") await cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req)) || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(ASSETS_CACHE);
  const hit = await cache.match(req);
  const refresh = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => undefined);
  return hit || (await refresh) || Response.error();
}

// Descarta os arquivos mais antigos quando o cache passa do limite (keys() vem em ordem de inserção).
async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

// ---------------------------------------------------------------------------
// Notificação do treino (HUD na barra de notificações).
// Botões: pause | resume | add-rest. O estado do treino vive no app aberto:
// aqui só repassamos a ação. Sem app aberto, abrimos o treino já com a ação.
// ---------------------------------------------------------------------------
self.addEventListener("notificationclick", (event) => {
  const n = event.notification;
  const action = event.action || "open";
  const data = n.data || {};
  if (!data.url) return n.close();

  event.waitUntil(
    (async () => {
      // Em botões de ação o Android fecha a notificação; reexibe até o app atualizar o texto.
      if (action !== "open") {
        await self.registration.showNotification(n.title, {
          body: n.body,
          tag: n.tag,
          icon: n.icon,
          badge: n.badge,
          data,
          actions: n.actions,
          silent: true,
          requireInteraction: true,
          renotify: false,
        });
      } else {
        n.close();
      }

      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const target = wins.find((w) => new URL(w.url).pathname === data.url) || wins[0];
      if (target) {
        target.postMessage({ type: "ft-workout-action", action, workoutId: data.workoutId });
        if (action === "open" && "focus" in target) await target.focus();
        return;
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(`${data.url}?ft-action=${encodeURIComponent(action)}`);
      }
    })(),
  );
});
