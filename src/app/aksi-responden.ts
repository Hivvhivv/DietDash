'use server';

// Server Actions responden. Next.js menolak Server Action dari origin lain (perlindungan CSRF bawaan).
import { redirect } from 'next/navigation';
import { formatToken } from '@/lib/identitas';
import { strukturAktif } from '@/lib/konten';
import { tandaiSelesai } from '@/lib/progres';
import { adaLangganan, hapusLangganan, simpanLangganan, skemaLangganan, statusPush } from '@/lib/push';
import { bacaSesi } from '@/lib/sesi';
import { kirimJawaban } from '@/lib/tes';
import {
  buatUlangTokenBelumDisimpan,
  daftar,
  gantiNama,
  gantiNomor,
  gantiToken,
  keluar,
  konfirmasiTokenDisimpan,
  masuk,
  mengundurkanDiri,
  PESAN,
  respondenSaatIni,
  wajibResponden,
} from '@/lib/responden';

export interface StatusForm {
  pesan?: string;
  kolom?: string;
  sukses?: string;
  nilai?: Record<string, string>;
  token?: string; // kode akses baru, ditampilkan sekali
  nama?: string;
}

const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '');

export async function aksiDaftar(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const nilai = { nama: teks(fd, 'nama'), nomor: teks(fd, 'nomor') };
  const h = await daftar({
    nama: nilai.nama,
    nomor: nilai.nomor,
    setuju: fd.get('setuju') === 'ya',
    layak: fd.get('layak') === 'ya',
  });
  if (!h.ok) return { pesan: h.pesan, kolom: h.kolom, nilai };
  return { token: formatToken(h.token), nama: nilai.nama.trim() };
}

export async function aksiMasuk(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const nilai = { nomor: teks(fd, 'nomor') };
  const h = await masuk(nilai.nomor, teks(fd, 'token'), fd.get('ingat') === 'ya');
  if (!h.ok) return { pesan: h.pesan, nilai };
  redirect('/belajar/');
}

export async function aksiKeluar(): Promise<void> {
  await keluar();
  redirect('/masuk/?keluar=1');
}

export async function aksiKonfirmasiToken(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const a = await wajibResponden({ izinkanBelumSimpan: true });
  if (fd.get('sudah_simpan') !== 'ya') return { pesan: PESAN.belumSimpan, kolom: 'sudah_simpan' };
  await konfirmasiTokenDisimpan(a);
  redirect(teks(fd, 'tujuan') === 'profil' ? '/profil/?pesan=token-baru' : '/selamat-datang/');
}

export async function aksiBuatUlangToken(): Promise<StatusForm> {
  const a = await wajibResponden({ izinkanBelumSimpan: true });
  const h = await buatUlangTokenBelumDisimpan(a);
  if (!h.ok) return { pesan: h.pesan };
  return { token: formatToken(h.token), nama: a.r.nama };
}

export async function aksiGantiToken(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const a = await wajibResponden();
  const h = await gantiToken(a, teks(fd, 'token_lama'));
  if (!h.ok) return { pesan: h.pesan, kolom: h.kolom };
  return { token: formatToken(h.token), nama: a.r.nama };
}

export async function aksiGantiNomor(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const a = await wajibResponden();
  const h = await gantiNomor(a, teks(fd, 'token'), teks(fd, 'nomor'));
  if (!h.ok) return { pesan: h.pesan, kolom: h.kolom, nilai: { nomor: teks(fd, 'nomor') } };
  return { sukses: 'Nomor HP berhasil diganti. Gunakan nomor baru saat masuk.' };
}

export async function aksiGantiNama(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const a = await wajibResponden();
  const h = await gantiNama(a, teks(fd, 'nama'));
  if (!h.ok) return { pesan: h.pesan, kolom: h.kolom };
  return { sukses: 'Nama tersimpan.' };
}

export async function aksiMundur(_: StatusForm | undefined, fd: FormData): Promise<StatusForm> {
  const a = await wajibResponden();
  if (fd.get('yakin') !== 'ya') return { pesan: 'Centang pernyataan bahwa Anda ingin mengundurkan diri.', kolom: 'yakin' };
  await mengundurkanDiri(a, teks(fd, 'alasan'));
  redirect('/masuk/?mundur=1');
}

// Untuk menu di header (halaman publik tetap statis; status dibaca dari peramban).
export async function aksiStatusResponden(): Promise<{ masuk: boolean }> {
  return { masuk: !!(await respondenSaatIni()) };
}

// ---------- Belajar ----------

// Tombol "Selesai membaca" di akhir materi: tandai selesai lalu lanjut ke materi berikutnya (tetap berfungsi tanpa JavaScript).
export async function aksiSelesaiMateri(fd: FormData): Promise<void> {
  const a = await wajibResponden();
  const s = await strukturAktif();
  if (!s) redirect('/belajar/');
  const kunci = teks(fd, 'materi');
  if (!(await tandaiSelesai(a, s, kunci))) redirect('/belajar/?pesan=terkunci');
  const i = s.materi.findIndex((m) => m.kunci === kunci);
  const berikut = s.materi[i + 1];
  redirect(berikut ? `/belajar/materi/${berikut.kunci}/` : '/belajar/selesai/');
}

// ---------- Pretest & posttest ----------

export interface StatusTes {
  pesan?: string;
  soal?: string; // soal yang perlu diperbaiki
  nilai?: Record<string, string>;
  percobaan?: number;
}

export async function aksiKirimTes(_: StatusTes | undefined, fd: FormData): Promise<StatusTes> {
  const a = await wajibResponden({ izinkanTes: true });
  const jenis = teks(fd, 'jenis') === 'posttest' ? 'posttest' : 'pretest';
  const nilai: Record<string, string> = {};
  const isian: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('s_') || typeof v !== 'string') continue;
    nilai[k] = v;
    isian[k.slice(2)] = v;
  }
  const h = await kirimJawaban(a.r._id, a.p, jenis, isian);
  if (!h.ok) return { pesan: h.pesan, soal: h.soal, nilai, percobaan: Date.now() };
  redirect(jenis === 'pretest' ? '/selamat-datang/' : '/belajar/tes/?pesan=terima-kasih');
}

// ---------- Notifikasi pengingat (Web Push) ----------

// Dipanggil setelah responden menekan "Aktifkan" dan peramban memberi izin. Hanya alamat perangkat & kunci enkripsi yang disimpan.
export async function aksiSimpanPush(data: unknown): Promise<{ ok: boolean; pesan?: string }> {
  const a = await respondenSaatIni();
  if (!a || !a.r.token_disimpan_pada) return { ok: false, pesan: 'Silakan masuk kembali.' };
  if (statusPush() !== 'aktif') return { ok: false, pesan: 'Notifikasi belum tersedia. Coba lagi nanti.' };
  const l = skemaLangganan.safeParse(data);
  if (!l.success) return { ok: false, pesan: 'Peramban ini belum mendukung notifikasi DASH Sehat.' };
  const s = await bacaSesi('responden');
  await simpanLangganan(a.r._id, s?._id ?? null, l.data);
  return { ok: true };
}

export async function aksiHapusPush(endpoint: unknown): Promise<{ ok: boolean }> {
  const a = await respondenSaatIni();
  if (!a || typeof endpoint !== 'string') return { ok: false };
  await hapusLangganan(a.r._id, endpoint);
  return { ok: true };
}

export async function aksiCekPush(endpoint: unknown): Promise<boolean> {
  const a = await respondenSaatIni();
  if (!a || typeof endpoint !== 'string') return false;
  return adaLangganan(a.r._id, endpoint);
}
