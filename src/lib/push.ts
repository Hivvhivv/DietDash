// Notifikasi pengingat lewat Web Push (keputusan peneliti 2026-10-28; PRD menyebut pengingat sebagai fitur opsional).
// - Responden sendiri yang memilih mengaktifkan; izin diminta peramban setelah responden menekan "Aktifkan".
// - Isi notifikasi memakai templat tetap tanpa nama, nomor, atau data kesehatan (bisa terlihat di layar kunci).
// - Pesan dienkripsi ujung ke ujung (RFC 8291); layanan push peramban hanya melihat alamat perangkat dan waktu kirim.
// - Alamat langganan dibatasi ke layanan push resmi agar server tidak bisa diarahkan mengirim ke alamat lain.
import { ObjectId } from 'mongodb';
import webpush from 'web-push';
import { z } from 'zod';
import { catatAudit, koleksi } from './db';

const KUNCI_PUBLIK = () => process.env.VAPID_PUBLIC_KEY ?? '';
const KUNCI_PRIBADI = () => process.env.VAPID_PRIVATE_KEY ?? '';
const SUBJEK = () => process.env.VAPID_SUBJECT ?? '';
const MAKS_PERANGKAT = 5;

const panjangB64 = (s: string) => Buffer.from(s, 'base64url').length;

export function statusPush(): 'aktif' | 'belum_diatur' | 'tidak_valid' {
  if (!KUNCI_PUBLIK() || !KUNCI_PRIBADI() || !SUBJEK()) return 'belum_diatur';
  const subjekOk = /^mailto:\S+@\S+$/.test(SUBJEK()) || /^https:\/\/\S+$/.test(SUBJEK());
  return panjangB64(KUNCI_PUBLIK()) === 65 && panjangB64(KUNCI_PRIBADI()) === 32 && subjekOk ? 'aktif' : 'tidak_valid';
}

// Kunci publik VAPID untuk peramban (bukan rahasia). null bila push belum diatur.
export const kunciPublikPush = () => (statusPush() === 'aktif' ? KUNCI_PUBLIK() : null);

const HOST_PUSH = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export const skemaLangganan = z.object({
  endpoint: z
    .string()
    .max(1000)
    .refine((u) => {
      try {
        const x = new URL(u);
        return x.protocol === 'https:' && HOST_PUSH.test(x.hostname);
      } catch {
        return false;
      }
    }, 'Alamat notifikasi tidak dikenal.'),
  keys: z.object({
    p256dh: z.string().max(200).refine((s) => panjangB64(s) === 65),
    auth: z.string().max(100).refine((s) => panjangB64(s) === 16),
  }),
});

export async function simpanLangganan(respondentId: ObjectId, sesiId: ObjectId | null, l: z.infer<typeof skemaLangganan>): Promise<void> {
  const { langgananPush } = await koleksi();
  const sekarang = new Date();
  // Satu perangkat = satu pemilik: bila akun lain masuk di perangkat yang sama, langganan berpindah ke akun ini.
  await langgananPush.updateOne(
    { endpoint: l.endpoint },
    {
      $set: { respondent_id: respondentId, kunci: l.keys, sesi_id: sesiId, diperbarui_pada: sekarang },
      $setOnInsert: { _id: new ObjectId(), dibuat_pada: sekarang },
    },
    { upsert: true },
  );
  const lama = await langgananPush.find({ respondent_id: respondentId }).sort({ diperbarui_pada: -1 }).skip(MAKS_PERANGKAT).project({ _id: 1 }).toArray();
  if (lama.length) await langgananPush.deleteMany({ _id: { $in: lama.map((x) => x._id) } });
}

export async function hapusLangganan(respondentId: ObjectId, endpoint: string): Promise<void> {
  const { langgananPush } = await koleksi();
  await langgananPush.deleteOne({ respondent_id: respondentId, endpoint });
}

export async function adaLangganan(respondentId: ObjectId, endpoint: string): Promise<boolean> {
  const { langgananPush } = await koleksi();
  return !!(await langgananPush.findOne({ respondent_id: respondentId, endpoint }, { projection: { _id: 1 } }));
}

export async function jumlahPerangkat(respondentId: ObjectId): Promise<number> {
  const { langgananPush } = await koleksi();
  return langgananPush.countDocuments({ respondent_id: respondentId });
}

// Saat responden menekan Keluar: perangkat yang didaftarkan dari sesi itu berhenti menerima notifikasi.
export async function hapusLanggananSesi(sesiId: ObjectId): Promise<void> {
  const { langgananPush } = await koleksi();
  await langgananPush.deleteMany({ sesi_id: sesiId });
}

// Templat tetap: admin tidak menulis teks bebas sehingga isi notifikasi selalu netral.
export const TEMPLAT_PUSH = {
  posttest: { judul: 'DASH Sehat', isi: 'Posttest sudah bisa Anda isi. Ketuk untuk membuka.', url: '/tes/posttest/', tag: 'posttest' },
  belajar: { judul: 'DASH Sehat', isi: 'Ayo lanjutkan belajar hari ini. Ketuk untuk membuka materi berikutnya.', url: '/belajar/', tag: 'belajar' },
} as const;
export type JenisPush = keyof typeof TEMPLAT_PUSH;

export interface HasilPush {
  responden: number; // responden yang punya minimal satu perangkat
  terkirim: number; // perangkat
  gagal: number;
}

// Kirim ke semua perangkat milik responden aktif dalam daftar. Langganan kedaluwarsa (404/410) dihapus.
export async function kirimPush(respondentIds: ObjectId[], jenis: JenisPush): Promise<HasilPush> {
  const hasil: HasilPush = { responden: 0, terkirim: 0, gagal: 0 };
  if (statusPush() !== 'aktif' || !respondentIds.length) return hasil;
  const { langgananPush, responden } = await koleksi();
  const aktif = await responden
    .find({ _id: { $in: respondentIds }, aktif: true, mundur_pada: null }, { projection: { _id: 1 } })
    .toArray();
  const daftar = await langgananPush.find({ respondent_id: { $in: aktif.map((r) => r._id) } }).toArray();
  hasil.responden = new Set(daftar.map((d) => d.respondent_id.toHexString())).size;
  const muatan = JSON.stringify(TEMPLAT_PUSH[jenis]);
  const opsi = { vapidDetails: { subject: SUBJEK(), publicKey: KUNCI_PUBLIK(), privateKey: KUNCI_PRIBADI() }, TTL: 24 * 3600, urgency: 'normal' as const, timeout: 10_000 };
  const kedaluwarsa: ObjectId[] = [];
  for (let i = 0; i < daftar.length; i += 20) {
    const kelompok = daftar.slice(i, i + 20);
    const r = await Promise.allSettled(kelompok.map((d) => webpush.sendNotification({ endpoint: d.endpoint, keys: d.kunci }, muatan, opsi)));
    r.forEach((x, j) => {
      if (x.status === 'fulfilled') hasil.terkirim++;
      else {
        hasil.gagal++;
        const kode = (x.reason as { statusCode?: number })?.statusCode;
        if (kode === 404 || kode === 410) kedaluwarsa.push(kelompok[j]._id);
      }
    });
  }
  if (kedaluwarsa.length) await langgananPush.deleteMany({ _id: { $in: kedaluwarsa } });
  return hasil;
}

// Kirim oleh admin + catat di log aktivitas (jumlah saja, tanpa alamat perangkat). Mengembalikan kalimat untuk admin.
export async function kirimPushOlehAdmin(adminEmail: string, respondentIds: ObjectId[], jenis: JenisPush, objek?: string): Promise<string> {
  if (statusPush() !== 'aktif') return 'Notifikasi tidak dikirim karena push notification belum diatur di server.';
  const h = await kirimPush(respondentIds, jenis);
  if (h.responden === 0) return 'Belum ada responden sasaran yang mengaktifkan notifikasi.';
  await catatAudit({
    admin: adminEmail,
    aksi: 'kirim_notifikasi',
    objek,
    keterangan: `${jenis}: ${h.terkirim} perangkat (${h.responden} responden)${h.gagal ? `, ${h.gagal} gagal` : ''}`,
  });
  return `Notifikasi terkirim ke ${h.terkirim} perangkat milik ${h.responden} responden${h.gagal ? ` (${h.gagal} gagal)` : ''}.`;
}
