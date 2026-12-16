import type { Metadata } from 'next';
import Link from 'next/link';
import { wajibAdmin } from '@/lib/admin-auth';
import { koleksi, type DokLogAudit } from '@/lib/db';
import { formatWaktu } from '@/lib/waktu';

export const metadata: Metadata = { title: 'Log Aktivitas' };
export const dynamic = 'force-dynamic';

const PER_HALAMAN = 100;

// Tampilan saja (CSV tetap mentah): kata_bergaris_bawah → spasi, ID database 24 heksadesimal disembunyikan.
const rapikan = (t: string) =>
  t
    .replace(/\b[0-9a-f]{24}\b/g, '')
    .replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (k) => k.replaceAll('_', ' '))
    .replace(/\btoken\b/g, 'kode akses')
    .replace(/\s{2,}/g, ' ')
    .trim();
const tanggalValid = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');

// Log aktivitas admin: hanya dapat dibaca dan diunduh, tidak dapat diubah atau dihapus (PRD 10.6).
export default async function Log({ searchParams }: { searchParams: Promise<{ q?: string; hal?: string; aksi?: string; dari?: string; sampai?: string }> }) {
  await wajibAdmin('super_admin');
  const sp = await searchParams;
  const { q = '', hal = '1' } = sp;
  const dari = tanggalValid(sp.dari);
  const sampai = tanggalValid(sp.sampai);
  const halaman = Math.max(1, Number(hal) || 1);
  const { logAudit } = await koleksi();
  const jenisAksi = ((await logAudit.distinct('aksi')) as string[]).sort();
  const aksi = jenisAksi.includes(sp.aksi ?? '') ? sp.aksi! : '';
  // Aksi tersimpan dengan garis bawah (reset_token) tetapi tampil dengan spasi, jadi spasi di pencarian cocok dengan keduanya.
  const cari = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s_]+/g, '[\\s_]+');
  const syarat: Record<string, unknown>[] = [];
  if (cari) syarat.push({ $or: (['admin', 'aksi', 'objek', 'alasan', 'keterangan'] as const).map((k) => ({ [k]: { $regex: cari, $options: 'i' } })) });
  if (aksi) syarat.push({ aksi });
  // Tanggal dibaca sebagai WIB (UTC+7), "sampai" termasuk seluruh harinya.
  if (dari || sampai)
    syarat.push({
      waktu: {
        ...(dari ? { $gte: new Date(`${dari}T00:00:00+07:00`) } : {}),
        ...(sampai ? { $lte: new Date(`${sampai}T23:59:59.999+07:00`) } : {}),
      },
    });
  const filter = syarat.length ? { $and: syarat } : {};
  const [entri, total] = await Promise.all([
    logAudit
      .find(filter as Partial<DokLogAudit>)
      .sort({ waktu: -1 })
      .skip((halaman - 1) * PER_HALAMAN)
      .limit(PER_HALAMAN)
      .toArray(),
    logAudit.countDocuments(filter as Partial<DokLogAudit>),
  ]);
  const jumlahHal = Math.max(1, Math.ceil(total / PER_HALAMAN));
  const tautan = (h: number) =>
    `?${new URLSearchParams({ ...(q ? { q } : {}), ...(aksi ? { aksi } : {}), ...(dari ? { dari } : {}), ...(sampai ? { sampai } : {}), hal: String(h) })}`;
  const adaSaring = !!(q || aksi || dari || sampai);

  return (
    <>
      <h1>Log Aktivitas</h1>
      <p className="label-kecil">Semua tindakan admin dan perubahan konten. Log tidak dapat diubah atau dihapus.</p>
      <form method="get" className="form-admin form-saring log-saring" role="search">
        <div className="bidang">
          <label htmlFor="q">Cari (email, aksi, objek, alasan)</label>
          <input id="q" name="q" type="search" defaultValue={q} />
        </div>
        <div className="bidang">
          <label htmlFor="aksi">Jenis aksi</label>
          <select id="aksi" name="aksi" defaultValue={aksi}>
            <option value="">Semua aksi</option>
            {jenisAksi.map((a) => (
              <option key={a} value={a}>
                {rapikan(a)}
              </option>
            ))}
          </select>
        </div>
        <div className="bidang">
          <label htmlFor="dari">Dari tanggal</label>
          <input id="dari" name="dari" type="date" defaultValue={dari} />
        </div>
        <div className="bidang">
          <label htmlFor="sampai">Sampai tanggal</label>
          <input id="sampai" name="sampai" type="date" defaultValue={sampai} />
        </div>
        <div className="grup-tombol">
          <button type="submit" className="tombol tombol-sekunder">
            Terapkan
          </button>
          {adaSaring && (
            <Link className="tombol tombol-sekunder" href="/admin/log/">
              Reset
            </Link>
          )}
          <a className="tombol tombol-sekunder" href="/admin/log/unduh/">
            Unduh CSV (semua)
          </a>
        </div>
      </form>
      <p role="status">{total} entri</p>
      <div className="tabel-gulir">
        <table className="tabel-admin">
          <thead>
            <tr>
              <th scope="col">Waktu</th>
              <th scope="col">Admin</th>
              <th scope="col">Aksi</th>
              <th scope="col">Objek</th>
              <th scope="col">Alasan / keterangan</th>
            </tr>
          </thead>
          <tbody>
            {entri.map((e) => (
              <tr key={e._id.toHexString()}>
                <td>{formatWaktu(e.waktu)}</td>
                <td>{e.admin}</td>
                <td>{rapikan(e.aksi)}</td>
                <td>{(e.objek && rapikan(e.objek)) || '—'}</td>
                <td>{rapikan([e.alasan, e.keterangan].filter(Boolean).join(' · ')) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {jumlahHal > 1 && (
        <nav aria-label="Halaman log" className="grup-tautan">
          {halaman > 1 && <Link href={tautan(halaman - 1)}>‹ Sebelumnya</Link>}
          <span>
            Halaman {halaman} dari {jumlahHal}
          </span>
          {halaman < jumlahHal && <Link href={tautan(halaman + 1)}>Berikutnya ›</Link>}
        </nav>
      )}
    </>
  );
}
