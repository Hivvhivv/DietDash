'use server';

// Pengelolaan akun responden, buka kunci manual, dan pengaturan (PRD 10.6, 11.2).
import { revalidatePath } from 'next/cache';
import { wajibAdmin } from '@/lib/admin-auth';
import { catatAudit, koleksi } from '@/lib/db';
import { formatNomorHp, formatToken } from '@/lib/identitas';
import { strukturAktif } from '@/lib/konten';
import { simpanPengaturan } from '@/lib/pengaturan';
import { bukaKunciManual } from '@/lib/progres';
import { kirimPushOlehAdmin } from '@/lib/push';
import { hapusAkunUji, imporResponden, lihatKodeAkses, resetTokenOlehAdmin, tambahRespondenOlehAdmin, ubahDataOlehAdmin, ubahStatusAkun, type HasilImpor } from '@/lib/responden';

export interface StatusAksiAdmin {
  pesan?: string;
  sukses?: string;
  token?: string;
  nomor?: string;
  id_peserta?: string;
  nama?: string;
  kolom?: string;
  nilai?: Record<string, string>;
  hasil?: HasilImpor[];
}

const teks = (fd: FormData, k: string) => String(fd.get(k) ?? '');

async function cariResponden(idPeserta: string) {
  const { peserta } = await koleksi();
  return peserta.findOne({ id_peserta: idPeserta });
}

// Lihat kode akses responden (khusus super admin, tercatat di log). Dipanggil dari tombol "Lihat kode".
export async function aksiLihatKodeAkses(idPeserta: string): Promise<{ kode?: string; pesan?: string }> {
  const admin = await wajibAdmin('super_admin');
  const p = await cariResponden(String(idPeserta));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const h = await lihatKodeAkses(p.respondent_id, admin.email, p.id_peserta);
  return h.ok ? { kode: formatToken(h.kode) } : { pesan: h.pesan };
}

// Tambah Pengguna Baru (role Responden), khusus super admin. Kode akses tampil sekali.
export async function aksiTambahResponden(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin('super_admin');
  const nilai = { nama: teks(fd, 'nama'), nomor: teks(fd, 'nomor'), sampel: teks(fd, 'sampel') };
  const h = await tambahRespondenOlehAdmin(admin.email, {
    nama: nilai.nama,
    nomor: nilai.nomor,
    sampel: nilai.sampel === 'bukan_sampel' ? 'bukan_sampel' : 'responden_penelitian',
    konfirmasi: fd.get('konfirmasi') === 'ya',
  });
  if (!h.ok) return { pesan: h.pesan, kolom: h.kolom, nilai };
  revalidatePath('/admin/responden/');
  return {
    sukses: 'Akun responden dibuat. Serahkan nama, nomor HP, dan kode akses ini langsung kepada responden. Kode tidak akan ditampilkan lagi.',
    token: formatToken(h.token),
    nomor: formatNomorHp(h.nomor_hp),
    id_peserta: h.id_peserta,
    nama: nilai.nama.trim(),
  };
}

export async function aksiResetToken(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const h = await resetTokenOlehAdmin(p.respondent_id, admin.email, teks(fd, 'alasan'));
  if (!h.ok) return { pesan: h.pesan };
  return { sukses: 'Kode akses baru dibuat. Sampaikan langsung ke nomor HP terdaftar. Kode ini tidak akan ditampilkan lagi.', token: formatToken(h.token) };
}

export async function aksiStatusAkun(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const h = await ubahStatusAkun(p.respondent_id, teks(fd, 'aktif') === 'ya', admin.email, teks(fd, 'alasan'));
  if (!h.ok) return { pesan: h.pesan };
  revalidatePath(`/admin/responden/${p.id_peserta}/`);
  return { sukses: 'Status akun tersimpan.' };
}

export async function aksiStatusSampel(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const status = teks(fd, 'status') === 'bukan_sampel' ? 'bukan_sampel' : 'responden_penelitian';
  const { peserta } = await koleksi();
  await peserta.updateOne({ _id: p._id }, { $set: { status_sampel: status } });
  await catatAudit({ admin: admin.email, aksi: 'ubah_status_sampel', objek: p.id_peserta, keterangan: status, alasan: teks(fd, 'alasan') || undefined });
  revalidatePath(`/admin/responden/${p.id_peserta}/`);
  return { sukses: 'Status sampel tersimpan.' };
}

export async function aksiPretest(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const selesai = teks(fd, 'selesai') === 'ya';
  const { peserta } = await koleksi();
  await peserta.updateOne({ _id: p._id }, { $set: { pretest_selesai_pada: selesai ? new Date() : null } });
  await catatAudit({ admin: admin.email, aksi: selesai ? 'tandai_pretest_selesai' : 'batalkan_tanda_pretest', objek: p.id_peserta });
  revalidatePath(`/admin/responden/${p.id_peserta}/`);
  return { sukses: selesai ? 'Pretest ditandai selesai.' : 'Tanda pretest dibatalkan.' };
}

export async function aksiBukaKunci(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  const s = await strukturAktif();
  if (!p || !s) return { pesan: 'Responden atau konten aktif tidak ditemukan.' };
  const m = s.materi.find((x) => x.kunci === teks(fd, 'materi'));
  if (!m) return { pesan: 'Pilih materi yang ingin dibuka.' };
  const h = await bukaKunciManual(p.respondent_id, m.kunci, s.versi._id, admin.email, teks(fd, 'alasan'), p.id_peserta);
  if (!h.ok) return { pesan: h.pesan };
  revalidatePath(`/admin/responden/${p.id_peserta}/`);
  return { sukses: `Materi ${m.nomor} dibuka untuk ${p.id_peserta}.` };
}

// Nomor HP lengkap hanya tampil setelah diklik dan tercatat di log (PRD 11.2).
export async function aksiLihatNomor(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const { responden } = await koleksi();
  const r = await responden.findOne({ _id: p.respondent_id }, { projection: { nomor_hp: 1 } });
  if (!r) return { pesan: 'Responden tidak ditemukan.' };
  await catatAudit({ admin: admin.email, aksi: 'lihat_nomor_lengkap', objek: p.id_peserta });
  return { nomor: formatNomorHp(r.nomor_hp) };
}

export async function aksiPengaturan(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const angka = (k: string, min: number, maks: number, bawaan: number) => {
    const n = Math.round(Number(teks(fd, k)));
    return Number.isFinite(n) && n >= min && n <= maks ? n : bawaan;
  };
  const ubah = {
    pendaftaran_dibuka: fd.get('pendaftaran_dibuka') === 'ya',
    batas_tidak_aktif_hari: angka('batas_tidak_aktif_hari', 1, 90, 7),
    batas_intervensi_hari: angka('batas_intervensi_hari', 1, 180, 14),
    target_responden: angka('target_responden', 0, 10000, 0),
    wajib_pernyataan_kelayakan: fd.get('wajib_pernyataan_kelayakan') === 'ya',
    gerbang_pretest: fd.get('gerbang_pretest') === 'ya',
    nomor_whatsapp_peneliti: teks(fd, 'nomor_whatsapp_peneliti').replace(/[^\d+]/g, '').slice(0, 20),
  };
  await simpanPengaturan(ubah, admin.email);
  await catatAudit({ admin: admin.email, aksi: 'ubah_pengaturan', keterangan: `Pendaftaran ${ubah.pendaftaran_dibuka ? 'dibuka' : 'ditutup'}; tidak aktif ${ubah.batas_tidak_aktif_hari} hari; intervensi ${ubah.batas_intervensi_hari} hari; target ${ubah.target_responden || 'belum ditetapkan'} responden; kelayakan ${ubah.wajib_pernyataan_kelayakan ? 'wajib' : 'tidak'}; gerbang pretest ${ubah.gerbang_pretest ? 'aktif' : 'tidak'}` });
  revalidatePath('/', 'layout');
  return { sukses: 'Pengaturan tersimpan.' };
}

// ---------- List Responden ----------

// Edit nama, nomor HP, kelompok, dan tanda pretest/posttest dari dialog Edit.
export async function aksiEditResponden(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const nilai = { nama: teks(fd, 'nama'), nomor: teks(fd, 'nomor') };
  const h = await ubahDataOlehAdmin(p.respondent_id, admin.email, p.id_peserta, nilai);
  if (!h.ok) return { pesan: h.pesan, kolom: h.kolom, nilai };
  const { peserta } = await koleksi();
  const sampel = teks(fd, 'sampel') === 'bukan_sampel' ? 'bukan_sampel' : 'responden_penelitian';
  const pretest = fd.get('pretest') === 'ya';
  const posttest = fd.get('posttest') === 'ya';
  const catatan: string[] = [...h.berubah];
  const set: Record<string, unknown> = {};
  if (sampel !== p.status_sampel) {
    set.status_sampel = sampel;
    catatan.push('kelompok');
    await catatAudit({ admin: admin.email, aksi: 'ubah_status_sampel', objek: p.id_peserta, keterangan: sampel });
  }
  if (pretest !== !!p.pretest_selesai_pada) {
    set.pretest_selesai_pada = pretest ? new Date() : null;
    catatan.push('pretest');
    await catatAudit({ admin: admin.email, aksi: pretest ? 'tandai_pretest_selesai' : 'batalkan_tanda_pretest', objek: p.id_peserta });
  }
  if (posttest !== !!p.posttest_selesai_pada) {
    set.posttest_selesai_pada = posttest ? new Date() : null;
    catatan.push('posttest');
    await catatAudit({ admin: admin.email, aksi: posttest ? 'tandai_posttest_selesai' : 'batalkan_tanda_posttest', objek: p.id_peserta });
  }
  if (Object.keys(set).length) await peserta.updateOne({ _id: p._id }, { $set: set });
  revalidatePath('/admin/responden/');
  return { sukses: catatan.length ? `Tersimpan: ${catatan.join(', ')}.` : 'Tidak ada perubahan.' };
}

export async function aksiPosttest(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const selesai = teks(fd, 'selesai') === 'ya';
  const { peserta } = await koleksi();
  await peserta.updateOne({ _id: p._id }, { $set: { posttest_selesai_pada: selesai ? new Date() : null } });
  await catatAudit({ admin: admin.email, aksi: selesai ? 'tandai_posttest_selesai' : 'batalkan_tanda_posttest', objek: p.id_peserta });
  revalidatePath(`/admin/responden/${p.id_peserta}/`);
  return { sukses: selesai ? 'Posttest ditandai selesai.' : 'Tanda posttest dibatalkan.' };
}

// Kirim notifikasi templat tetap ke perangkat responden (detail responden). Dibatasi sekali per 6 jam per responden
// agar tidak mengganggu; setiap pengiriman tercatat di log.
const JEDA_NOTIFIKASI = 6 * 3_600_000;
export async function aksiKirimNotifikasi(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin();
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const jenis = teks(fd, 'jenis') === 'posttest' ? 'posttest' : 'belajar';
  if (jenis === 'posttest' && !p.posttest_dibuka_pada) return { pesan: 'Buka posttest untuk responden ini terlebih dahulu.' };
  const { logAudit } = await koleksi();
  const terakhir = await logAudit.findOne({ aksi: 'kirim_notifikasi', objek: p.id_peserta, waktu: { $gt: new Date(Date.now() - JEDA_NOTIFIKASI) } });
  if (terakhir) return { pesan: 'Responden ini sudah dikirimi notifikasi dalam 6 jam terakhir. Coba lagi nanti agar tidak mengganggu.' };
  return { sukses: await kirimPushOlehAdmin(admin.email, [p.respondent_id], jenis, p.id_peserta) };
}

// Hapus permanen: khusus super admin dan hanya akun "bukan sampel".
export async function aksiHapusResponden(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin('super_admin');
  const p = await cariResponden(teks(fd, 'id_peserta'));
  if (!p) return { pesan: 'Responden tidak ditemukan.' };
  const h = await hapusAkunUji(p.respondent_id, admin.email, teks(fd, 'alasan'));
  if (!h.ok) return { pesan: h.pesan };
  revalidatePath('/admin/responden/');
  return { sukses: `Akun ${p.id_peserta} dihapus.` };
}

// Impor CSV (khusus super admin). Kode akses hasil impor hanya dikembalikan sekali ke halaman ini.
export async function aksiImporResponden(_: StatusAksiAdmin | undefined, fd: FormData): Promise<StatusAksiAdmin> {
  const admin = await wajibAdmin('super_admin');
  if (fd.get('konfirmasi') !== 'ya') return { pesan: 'Centang konfirmasi bahwa semua calon responden memenuhi kriteria dan sudah menyetujui ikut penelitian.', kolom: 'konfirmasi' };
  const berkas = fd.get('berkas');
  let isi = teks(fd, 'teks');
  if (berkas instanceof File && berkas.size) {
    if (berkas.size > 200_000) return { pesan: 'Berkas terlalu besar (maksimal 200 KB).' };
    isi = await berkas.text();
  }
  const sampel = teks(fd, 'sampel') === 'bukan_sampel' ? 'bukan_sampel' : 'responden_penelitian';
  const h = await imporResponden(admin.email, isi, sampel);
  if (!h.ok) return { pesan: h.pesan };
  revalidatePath('/admin/responden/');
  const jadi = h.hasil.filter((x) => x.kode);
  return {
    sukses: `${jadi.length} akun dibuat${h.hasil.length > jadi.length ? `, ${h.hasil.length - jadi.length} baris gagal` : ''}. Simpan atau cetak kodenya sekarang.`,
    hasil: h.hasil.map((x) => (x.kode ? { ...x, kode: formatToken(x.kode) } : x)),
  };
}
