const CACHE = 'closetmax-v16'
const BASE = new URL('./', self.location.href).href
const toUrl = (rel) => new URL(rel, BASE).href

const CORE = [
  toUrl('./'),
  toUrl('./manifest.webmanifest'),
  toUrl('./hanger.svg'),
  toUrl('./icons/icon-192.png'),
  toUrl('./icons/icon-512.png'),
  toUrl('./icons/apple-touch-icon.png'),
  toUrl('./prendas-3d/antigravity/manifest.json'),
  toUrl('./prendas-3d/antigravity/layers/person_base_170cm.webp?v=14'),
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (!url.href.startsWith(BASE)) return

  // Network-first for HTML documents and manifests so catalog updates appear immediately when online
  if (req.mode === 'navigate' || url.pathname.endsWith('manifest.json') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put(req, copy))
          }
          return res
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match(toUrl('./'))))
    )
    return
  }

  // Stale-while-revalidate for garments, thumbnails, and static assets
  event.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((cache) => cache.put(req, copy))
          }
          return res
        })
        .catch(() => cached)
      return cached || fresh
    })
  )
})
