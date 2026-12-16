import { redirect } from 'next/navigation';
import { wajibAdmin } from '@/lib/admin-auth';

// Kelola Materi digabung ke Kelola Modul & Materi (/admin/konten/). Alamat lama tetap berfungsi.
export default async function KelolaMateri() {
  await wajibAdmin();
  redirect('/admin/konten/');
}
