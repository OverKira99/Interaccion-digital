self.addEventListener('push', event => {
  if (!event.data) return
  const { title, body, url, tag } = event.data.json()
  if (!/^\/\?sala=[a-f0-9]{32}$/.test(url)) return
  event.waitUntil(self.registration.showNotification(title || 'SyncU', {
    body, tag, icon: '/logo.svg', data: { url },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const path = event.notification.data?.url
  if (!/^\/\?sala=[a-f0-9]{32}$/.test(path)) return
  event.waitUntil((async () => {
    const url = new URL(path, self.location.origin).href
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const current = windows.find(client => client.url === url)
    return current ? current.focus() : self.clients.openWindow(url)
  })())
})
