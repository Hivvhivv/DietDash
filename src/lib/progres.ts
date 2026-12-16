// Progres berurutan responden (PRD v2.0 Bagian 6, disesuaikan keputusan peneliti 2026-10-22: tanpa kuis; 2026-12-16:
// selesai lewat tombol "Selesai membaca"). Membuka materi hanya mencatat dibuka_pada; materi selesai saat responden menekan
// "Selesai membaca", dan materi berikutnya baru terbuka setelah itu — diperiksa di server. Progres memakai kunci materi yang stabil lintas versi dan mencatat versi konten yang dipakai.
import { ObjectId } from 'mongodb';
import { catatAudit, koleksi, type DokProgresMateri } from './db';
import type { MateriTerurut, StrukturVersi } from './konten';
import { ambilPengaturan } from './pengaturan';
import type { RespondenAktif } from './responden';

export type StatusMateri = 'terkunci' | 'tersedia' | 'selesai';

export interface StatusPerMateri {
  materi: MateriTerurut;
  status: StatusMateri;
  alasan_kunci?: 'materi_sebelumnya' | 'pretest';
  progres: DokProgresMateri | null;
}

export interface RingkasanBelajar {
  daftar: StatusPerMateri[];
  selesai: number;
  total: number;
  persen: number;
  lanjut: { url: string; label: string; materi: MateriTerurut } | null; // null = semua selesai
}

export async function hitungStatus(respondentId: ObjectId, struktur: StrukturVersi, pretestSelesai: boolean): Promise<RingkasanBelajar> {
  const { progres } = await koleksi();
  const [daftarProgres, atur] = await Promise.all([progres.find({ respondent_id: respondentId }).toArray(), ambilPengaturan()]);
  return susunStatus(struktur, daftarProgres, atur.gerbang_pretest, pretestSelesai);
}

// Materi selesai hanya bila responden sudah menekan "Selesai membaca" (selesai_pada terisi).
export const sudahSelesai = (p: DokProgresMateri | null | undefined) => !!p?.selesai_pada;

// Fungsi murni: dipakai untuk satu responden maupun dashboard (banyak responden sekaligus).
export function susunStatus(
  struktur: StrukturVersi,
  daftarProgres: DokProgresMateri[],
  gerbangPretest: boolean,
  pretestSelesai: boolean,
): RingkasanBelajar {
  const peta = new Map(daftarProgres.map((p) => [p.materi_kunci, p]));
  const daftar: StatusPerMateri[] = [];
  struktur.materi.forEach((m, i) => {
    const p = peta.get(m.kunci) ?? null;
    const sebelumSelesai = i === 0 ? true : daftar[i - 1].status === 'selesai';
    const gerbang = i === 0 && gerbangPretest && !pretestSelesai;
    let status: StatusMateri;
    let alasan: StatusPerMateri['alasan_kunci'];
    if (sudahSelesai(p)) status = 'selesai';
    else if (p?.buka_manual || (sebelumSelesai && !gerbang)) status = 'tersedia';
    else {
      status = 'terkunci';
      alasan = gerbang ? 'pretest' : 'materi_sebelumnya';
    }
    daftar.push({ materi: m, status, alasan_kunci: alasan, progres: p });
  });

  const selesai = daftar.filter((d) => d.status === 'selesai').length;
  const berikut = daftar.find((d) => d.status === 'tersedia');
  let lanjut: RingkasanBelajar['lanjut'] = null;
  if (berikut) {
    const m = berikut.materi;
    lanjut = { url: `/belajar/materi/${m.kunci}/`, label: `${berikut.progres?.dibuka_pada ? 'Lanjutkan' : 'Mulai'} Materi ${m.nomor}`, materi: m };
  } else if (selesai < daftar.length) {
    // Masih ada materi terkunci (mis. menunggu pretest): arahkan ke dashboard.
    const m = daftar[selesai].materi;
    lanjut = { url: '/belajar/', label: 'Lihat dashboard', materi: m };
  }
  return {
    daftar,
    selesai,
    total: daftar.length,
    persen: daftar.length ? Math.round((selesai / daftar.length) * 100) : 0,
    lanjut,
  };
}

export async function statusResponden(a: RespondenAktif, struktur: StrukturVersi) {
  return hitungStatus(a.r._id, struktur, !!a.p.pretest_selesai_pada);
}

// Membuka materi hanya mencatat waktu pertama dibuka (status tetap "tersedia"; materi berikutnya belum terbuka).
export async function tandaiDibuka(a: RespondenAktif, struktur: StrukturVersi, s: StatusPerMateri): Promise<void> {
  if (s.status !== 'tersedia' || s.progres?.dibuka_pada) return;
  const { progres } = await koleksi();
  await progres
    .updateOne(
      { respondent_id: a.r._id, materi_kunci: s.materi.kunci, dibuka_pada: null },
      {
        $set: { dibuka_pada: new Date() },
        $setOnInsert: { _id: new ObjectId(), version_id: struktur.versi._id, selesai_pada: null, versi_selesai_id: null, detik_baca: 0, buka_manual: null },
      },
      { upsert: true },
    )
    .catch(() => {}); // sudah dibuat oleh permintaan lain yang bersamaan
}

// Tombol "Selesai membaca": materi selesai dan materi berikutnya terbuka. Materi terkunci ditolak.
export async function tandaiSelesai(a: RespondenAktif, struktur: StrukturVersi, materiKunci: string): Promise<boolean> {
  const r = await statusResponden(a, struktur);
  const s = r.daftar.find((d) => d.materi.kunci === materiKunci);
  if (!s || s.status === 'terkunci') return false;
  if (s.status === 'selesai') return true;
  const { progres } = await koleksi();
  const sekarang = new Date();
  await progres.updateOne(
    { respondent_id: a.r._id, materi_kunci: materiKunci },
    {
      $set: { dibuka_pada: s.progres?.dibuka_pada ?? sekarang, selesai_pada: sekarang, versi_selesai_id: struktur.versi._id },
      $setOnInsert: { _id: new ObjectId(), version_id: struktur.versi._id, detik_baca: 0, buka_manual: null },
    },
    { upsert: true },
  );
  return true;
}

// Lama membaca: hanya dikirim saat halaman aktif dan ada interaksi dalam 5 menit terakhir (dibatasi per kiriman).
export async function tambahDetikBaca(respondentId: ObjectId, materiKunci: string, detik: number): Promise<void> {
  const d = Math.max(0, Math.min(60, Math.round(detik)));
  if (!d) return;
  const { progres } = await koleksi();
  await progres.updateOne(
    { respondent_id: respondentId, materi_kunci: materiKunci, dibuka_pada: { $ne: null } },
    { $inc: { detik_baca: d } },
  );
}

// ---------- Tindakan admin ----------

export async function bukaKunciManual(respondentId: ObjectId, materiKunci: string, versionId: ObjectId, adminEmail: string, alasan: string, idPeserta: string) {
  if (alasan.trim().length < 5) return { ok: false as const, pesan: 'Tulis alasan membuka kunci (minimal 5 karakter).' };
  const { progres } = await koleksi();
  await progres.updateOne(
    { respondent_id: respondentId, materi_kunci: materiKunci },
    {
      $set: { buka_manual: { oleh: adminEmail, alasan: alasan.trim(), waktu: new Date() } },
      $setOnInsert: { _id: new ObjectId(), version_id: versionId, dibuka_pada: null, selesai_pada: null, versi_selesai_id: null, detik_baca: 0 },
    },
    { upsert: true },
  );
  await catatAudit({ admin: adminEmail, aksi: 'buka_kunci_manual', objek: `${idPeserta} · materi ${materiKunci}`, alasan: alasan.trim() });
  return { ok: true as const };
}
