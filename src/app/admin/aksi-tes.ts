'use server';

// Server Actions Pretest & Posttest (admin). Setiap aksi memeriksa sesi admin dan tercatat di log.
import { revalidatePath } from 'next/cache';
import { wajibAdmin } from '@/lib/admin-auth';
import type { JenisTes } from '@/lib/db';
import { kirimPushOlehAdmin } from '@/lib/push';
import { bukaPosttest, PESAN_POSTTEST_BELUM_SIAP, posttestSiap, simpanInstrumen, skemaInstrumen } from '@/lib/tes';

export interface StatusTesAdmin {
  pesan?: string;
  sukses?: string;
}

const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '');
const jenisDari = (fd: FormData): JenisTes => (teks(fd, 'jenis') === 'posttest' ? 'posttest' : 'pretest');

export async function aksiSimpanInstrumen(_: StatusTesAdmin | undefined, fd: FormData): Promise<StatusTesAdmin> {
  const admin = await wajibAdmin();
  let data: unknown;
  try {
    data = JSON.parse(teks(fd, 'data'));
  } catch {
    return { pesan: 'Data formulir tidak terbaca. Muat ulang halaman.' };
  }
  const v = skemaInstrumen.safeParse(data);
  if (!v.success) {
    const i = v.error.issues[0];
    const nomor = i.path[0] === 'soal' && typeof i.path[1] === 'number' ? `Soal nomor ${i.path[1] + 1}: ` : '';
    return { pesan: `${nomor}${i.message}` };
  }
  const jenis = jenisDari(fd);
  const h = await simpanInstrumen(admin, jenis, v.data);
  if (!h.ok) return { pesan: h.pesan };
  revalidatePath('/admin/tes/');
  return { sukses: `${jenis === 'pretest' ? 'Pretest' : 'Posttest'} tersimpan.` };
}

// Buka posttest untuk semua responden penelitian yang belum dibuka.
export async function aksiBukaPosttestSemua(_: StatusTesAdmin | undefined): Promise<StatusTesAdmin> {
  const admin = await wajibAdmin();
  if (!(await posttestSiap())) return { pesan: PESAN_POSTTEST_BELUM_SIAP };
  const { jumlah, dibuka } = await bukaPosttest(admin, 'semua');
  revalidatePath('/admin/tes/');
  if (!jumlah) return { sukses: 'Semua responden penelitian sudah dibuka posttest-nya.' };
  const notif = await kirimPushOlehAdmin(admin.email, dibuka, 'posttest');
  return { sukses: `Posttest dibuka untuk ${jumlah} responden penelitian. ${notif}` };
}

// Buka / tutup posttest untuk satu responden (halaman detail).
export async function aksiPosttestResponden(_: StatusTesAdmin | undefined, fd: FormData): Promise<StatusTesAdmin> {
  const admin = await wajibAdmin();
  const buka = teks(fd, 'buka') === 'ya';
  const idPeserta = teks(fd, 'id_peserta');
  if (buka && !(await posttestSiap())) return { pesan: PESAN_POSTTEST_BELUM_SIAP };
  const { dibuka } = await bukaPosttest(admin, { idPeserta }, buka);
  revalidatePath(`/admin/responden/${idPeserta}/`);
  if (!buka) return { sukses: 'Posttest ditutup kembali.' };
  const notif = dibuka.length ? await kirimPushOlehAdmin(admin.email, dibuka, 'posttest', idPeserta) : '';
  return { sukses: `Posttest dibuka untuk responden ini. ${notif}`.trim() };
}
