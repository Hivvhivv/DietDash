'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { LABEL_AKSES, SaringLipat, labelPerhatian } from './AlatTabel';

export type PeranPengguna = 'responden' | 'admin' | 'super_admin';

export interface BarisMonitor {
  id_peserta: string; // "—" untuk akun admin
  nama: string;
  kontak: string; // nomor HP tersamar (responden) atau email (admin); nomor lengkap tidak pernah dikirim ke peramban
  hp_hash?: string; // SHA-256 nomor (+62…) untuk pencarian nomor di peramban
  peran: PeranPengguna;
  href: string | null; // halaman detail
  sampel: boolean;
  status_akun: 'aktif' | 'nonaktif' | 'mundur';
  status_belajar: 'belum' | 'sedang' | 'selesai' | null; // null = admin
  persen: number;
  selesai: number;
  total: number;
  materi_berikutnya: string;
  terakhir_aktif: string; // teks relatif, dihitung di server
  waktu_aktif: number; // ms, untuk urutan
  waktu_daftar: number; // ms, untuk urutan
  tidak_aktif: boolean;
  mendekati_batas: boolean;
  lewat_batas: boolean;
  aktif_hari_ini: boolean; // terakhir aktif < 24 jam
  menit_baca: number;
  pretest: boolean;
}

const LABEL_BELAJAR = { belum: 'Belum mulai', sedang: 'Sedang belajar', selesai: 'Selesai' } as const;

type Status = 'semua' | 'belum' | 'sedang' | 'selesai' | 'perhatian';
const PER_HALAMAN = 8;

function normalkanNomor(masukan: string): string | null {
  let d = masukan.replace(/[\s\-().]/g, '');
  if (d.startsWith('+62')) d = d.slice(3);
  else if (d.startsWith('62')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  else return null;
  return /^8\d{7,11}$/.test(d) ? `+62${d}` : null;
}

async function sha256(teks: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Tabel responden di Dashboard (5 kolom; di HP menjadi kartu per responden).
// Pencarian nama/ID/nomor dilakukan di peramban, sehingga kata kunci tidak masuk URL atau log server.
export default function TabelMonitor({ baris, batasTidakAktif }: { baris: BarisMonitor[]; batasTidakAktif: number }) {
  const [cari, setCari] = useState('');
  const [hashCari, setHashCari] = useState<string | null>(null);
  const [kelompok, setKelompok] = useState<'penelitian' | 'semua' | 'bukan'>('penelitian');
  const [status, setStatus] = useState<Status>('semua');
  const [halaman, setHalaman] = useState(1);

  useEffect(() => {
    const nomor = normalkanNomor(cari.trim());
    let batal = false;
    if (nomor) void sha256(nomor).then((h) => !batal && setHashCari(h));
    else setHashCari(null);
    return () => {
      batal = true;
    };
  }, [cari]);

  const tersaring = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return baris
      .filter((b) => {
        if (b.peran !== 'responden') return false;
        if (kelompok === 'penelitian' && !b.sampel) return false;
        if (kelompok === 'bukan' && b.sampel) return false;
        if (status === 'perhatian' && !(b.status_akun === 'aktif' && (b.tidak_aktif || b.mendekati_batas))) return false;
        if (status !== 'semua' && status !== 'perhatian' && b.status_belajar !== status) return false;
        if (!q) return true;
        if (hashCari) return b.hp_hash === hashCari;
        // Sebagian nomor: hanya 4 digit awal/akhir yang terlihat di nomor tersamar.
        const d = q.replace(/[\s\-().]/g, '').replace(/^\+?62/, '0');
        if (/^\d{3,}$/.test(d) && (b.kontak.startsWith(d) || b.kontak.endsWith(d))) return true;
        return b.nama.toLowerCase().includes(q) || b.id_peserta.toLowerCase().includes(q);
      })
      .sort((a, b) => b.waktu_daftar - a.waktu_daftar);
  }, [baris, cari, hashCari, kelompok, status]);

  const jumlahHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN));
  const kini = Math.min(halaman, jumlahHalaman);
  const tampil = tersaring.slice((kini - 1) * PER_HALAMAN, kini * PER_HALAMAN);
  const ubah = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setHalaman(1);
  };

  return (
    <>
      <div className="monitor-saring" role="search">
        <div className="bidang monitor-cari">
          <label htmlFor="monitor-cari">Cari nama, ID, atau nomor HP</label>
          <input id="monitor-cari" type="search" value={cari} onChange={(e) => ubah(setCari)(e.target.value)} placeholder="mis. DS-0012 atau 0812" autoComplete="off" />
        </div>
        <SaringLipat aktif={Number(kelompok !== 'penelitian') + Number(status !== 'semua')}>
          <div className="bidang">
            <label htmlFor="monitor-kelompok">Kelompok</label>
            <select id="monitor-kelompok" value={kelompok} onChange={(e) => ubah(setKelompok)(e.target.value as typeof kelompok)}>
              <option value="penelitian">Responden penelitian</option>
              <option value="semua">Semua kelompok</option>
              <option value="bukan">Bukan sampel</option>
            </select>
          </div>
          <div className="bidang">
            <label htmlFor="monitor-status">Status</label>
            <select id="monitor-status" value={status} onChange={(e) => ubah(setStatus)(e.target.value as Status)}>
              <option value="semua">Semua status</option>
              <option value="belum">Belum mulai</option>
              <option value="sedang">Sedang belajar</option>
              <option value="selesai">Selesai semua materi</option>
              <option value="perhatian">⚠ Perlu perhatian</option>
            </select>
          </div>
        </SaringLipat>
      </div>

      <div className="tabel-gulir tabel-gulir-kartu" role="region" aria-label="Tabel responden" tabIndex={0}>
        <table className="tabel-admin tabel-monitor tabel-kartu">
          <thead>
            <tr>
              <th scope="col">Responden</th>
              <th scope="col">Progres</th>
              <th scope="col">Terakhir Aktif</th>
              <th scope="col">Pretest</th>
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {tampil.map((b) => {
              const perhatian = b.status_akun === 'aktif' && (b.tidak_aktif || b.mendekati_batas);
              const hariIni = b.status_akun === 'aktif' && b.aktif_hari_ini;
              return (
                <tr key={b.id_peserta}>
                  <th scope="row">
                    <span className="monitor-nama">
                      <span className={`monitor-avatar${hariIni ? ' monitor-avatar-aktif' : ''}`} aria-hidden="true">
                        {b.nama.trim().charAt(0).toUpperCase()}
                      </span>
                      <span>
                        {b.nama}
                        <span className="label-kecil tanpa-putus">
                          {b.id_peserta} · {b.kontak}
                        </span>
                        {!b.sampel && <span className="lencana lencana-materi-terkunci">Bukan sampel</span>}
                        {b.status_akun !== 'aktif' && <span className="lencana lencana-materi-terkunci">{LABEL_AKSES[b.status_akun]}</span>}
                      </span>
                    </span>
                  </th>
                  <td data-label="Progres" className="sel-penuh">
                    {b.status_belajar && (
                      <span className="monitor-progres">
                        <span className="monitor-progres-baris">
                          <span className="bilah-progres" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={b.persen} aria-label={`Progres ${b.id_peserta}`}>
                            <span style={{ width: `${b.persen}%` }} />
                          </span>
                          <strong>{b.persen}%</strong>
                        </span>
                        <span className="label-kecil">
                          {b.selesai}/{b.total} materi · {LABEL_BELAJAR[b.status_belajar]}
                        </span>
                        {b.status_belajar !== 'selesai' && b.materi_berikutnya !== '—' && (
                          <span className="label-kecil">Berikutnya: {b.materi_berikutnya}</span>
                        )}
                      </span>
                    )}
                  </td>
                  <td data-label="Terakhir aktif">
                    {b.terakhir_aktif}
                    <span className="label-kecil">{b.menit_baca} mnt membaca</span>
                    {hariIni && <span className="lencana lencana-materi-selesai">● Aktif hari ini</span>}
                    {perhatian && <span className="lencana lencana-peringatan">⚠ {labelPerhatian(b, batasTidakAktif)}</span>}
                  </td>
                  <td data-label="Pretest" className="tanpa-putus">{b.pretest ? '✓ Selesai' : '○ Belum'}</td>
                  <td>
                    {b.href && (
                      <Link className="tombol tombol-sekunder tombol-kecil" href={b.href}>
                        Detail<span className="sr-only"> {b.id_peserta}</span>
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
            {tampil.length === 0 && (
              <tr>
                <td colSpan={5}>Tidak ada responden yang cocok dengan pencarian atau saringan.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="monitor-kaki">
        <p className="label-kecil" aria-live="polite">
          {tersaring.length
            ? `Menampilkan ${(kini - 1) * PER_HALAMAN + 1}–${Math.min(kini * PER_HALAMAN, tersaring.length)} dari ${tersaring.length} responden`
            : 'Menampilkan 0 responden'}
        </p>
        {jumlahHalaman > 1 && (
          <nav className="monitor-halaman" aria-label="Halaman tabel">
            <button type="button" className="tombol tombol-sekunder tombol-ikon" onClick={() => setHalaman(kini - 1)} disabled={kini === 1} aria-label="Halaman sebelumnya">
              ‹
            </button>
            <span className="label-kecil">
              {kini} / {jumlahHalaman}
            </span>
            <button type="button" className="tombol tombol-sekunder tombol-ikon" onClick={() => setHalaman(kini + 1)} disabled={kini === jumlahHalaman} aria-label="Halaman berikutnya">
              ›
            </button>
          </nav>
        )}
      </div>
    </>
  );
}
