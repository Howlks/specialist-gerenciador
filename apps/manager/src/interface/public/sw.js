// Manager service worker: caches the window so it opens even with the agent stopped
// (then it explains how to start it). Never caches the API, the entry or the agent health, nor the 3.2.0 entry and health paths,
// which an older terminal still opens (apps/manager/src/agent/legacy-api.ts; this file cannot import it).
const CACHE = 'specialist-agent-janela'
const FORA = ['/api/', '/enter', '/health', '/entrar', '/saude']

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icones/icone-192.png'])).catch(() => undefined))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
      await self.clients.claim()
    })(),
  )
})

/** After caching the new page, deletes the files of old versions it no longer uses. */
async function limparAntigos(cache, html) {
  const usados = new Set([...html.matchAll(/\/assets\/[^"'\s)]+/g)].map((m) => m[0]))
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname
    if (p.startsWith('/assets/') && !usados.has(p)) await cache.delete(req)
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin || FORA.some((p) => url.pathname.startsWith(p))) return
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const guardado = await c.match(req)
        if (guardado) return guardado
        const r = await fetch(req)
        if (r.ok) await c.put(req, r.clone())
        return r
      }),
    )
    return
  }
  if (req.mode === 'navigate') {
    e.respondWith(
      (async () => {
        const c = await caches.open(CACHE)
        try {
          const r = await fetch(req)
          if (r.ok && (r.headers.get('content-type') || '').includes('text/html')) {
            const copia = r.clone()
            await c.put('/', copia.clone())
            await limparAntigos(c, await copia.text())
          }
          return r
        } catch {
          return (await c.match('/')) || Response.error()
        }
      })(),
    )
  }
})
