/* Receives the updates of a trip, also when its page is closed. It stores nothing and never answers for the site. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let news = {}
  try {
    news = event.data ? event.data.json() : {}
  } catch {
    // Not ours to read: a plain notification still has to be shown.
  }
  event.waitUntil(
    self.registration.showNotification(news.title || 'Safar', {
      body: news.body || '',
      tag: news.tag,
      lang: news.lang,
      dir: news.dir,
      icon: '/icon-safar.png',
      data: { url: news.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pages) => {
      const page = pages.find((one) => new URL(one.url).pathname === url.pathname)
      return page ? page.focus() : self.clients.openWindow(url.href)
    }),
  )
})
