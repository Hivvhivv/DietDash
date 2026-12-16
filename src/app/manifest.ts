import type { MetadataRoute } from 'next';
import { NAMA_SITUS } from '@/data/situs';

// Manifest agar DASH Sehat bisa ditambahkan ke Layar Utama. Di iPhone, notifikasi pengingat hanya bisa diaktifkan
// dari aplikasi yang sudah ditambahkan ke Layar Utama (iOS 16.4+).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NAMA_SITUS,
    short_name: NAMA_SITUS,
    description: 'Website edukasi diet DASH untuk orang dewasa dengan hipertensi.',
    lang: 'id',
    start_url: '/belajar/',
    scope: '/',
    display: 'standalone',
    background_color: '#fafcfa',
    theme_color: '#2e7d5b',
    icons: [
      { src: '/ikon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/ikon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/ikon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
