// Service worker DASH Sehat: hanya untuk notifikasi pengingat (Web Push).
// Sengaja tidak menyimpan halaman di cache: konten, penguncian materi, dan sesi tetap diperiksa di server.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = {};
  }
  e.waitUntil(
    self.registration.showNotification(d.judul || 'DASH Sehat', {
      body: d.isi || 'Ada pemberitahuan baru untuk Anda.',
      icon: '/ikon-192.png',
      badge: '/ikon-badge.png',
      lang: 'id',
      tag: d.tag || 'dash-sehat',
      data: { url: d.url || '/belajar/' },
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Hanya membuka alamat di situs ini sendiri.
  const tujuan = new URL(e.notification.data?.url || '/belajar/', self.location.origin);
  const url = tujuan.origin === self.location.origin ? tujuan.href : new URL('/belajar/', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((daftar) => {
      for (const w of daftar) {
        if (w.url.startsWith(self.location.origin) && 'focus' in w) {
          return w.focus().then((f) => (f && 'navigate' in f ? f.navigate(url) : f));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
