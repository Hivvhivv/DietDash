import type { Metadata } from 'next';
import Link from 'next/link';
import { aksiKeluar } from '@/app/aksi-responden';
import CincinProgres from '@/components/belajar/CincinProgres';
import { FormGantiNomor, FormGantiToken, FormMundur, FormNama } from '@/components/belajar/FormAkun';
import NotifikasiPengingat from '@/components/belajar/NotifikasiPengingat';
import Ikon, { type NamaIkon } from '@/components/Ikon';
import { samarkanNomorHp } from '@/lib/identitas';
import { strukturAktif } from '@/lib/konten';
import { statusResponden } from '@/lib/progres';
import { kunciPublikPush } from '@/lib/push';
import { wajibResponden } from '@/lib/responden';
import { formatTanggal } from '@/lib/waktu';

export const metadata: Metadata = { title: 'Profil' };

function JudulPengaturan({ ikon, warna, judul, ket }: { ikon: NamaIkon; warna: string; judul: string; ket: string }) {
  return (
    <summary>
      <span className={`ubin-ikon ubin-kecil ${warna}`} aria-hidden="true">
        <Ikon nama={ikon} ukuran={20} />
      </span>
      <span className="profil-atur-teks">
        <span className="profil-atur-judul">{judul}</span>
        <span className="label-kecil">{ket}</span>
      </span>
    </summary>
  );
}

const TAUTAN_INFO = [
  { href: '/privasi/', label: 'Privasi & Informasi Penelitian', ikon: 'perisai' },
  { href: '/ketentuan-penggunaan/', label: 'Ketentuan Penggunaan', ikon: 'dokumen' },
  { href: '/tentang/', label: 'Tentang DASH Sehat', ikon: 'tanya' },
] as const;

export default async function Profil({ searchParams }: { searchParams: Promise<{ pesan?: string }> }) {
  // Kode akses baru dari profil belum dikonfirmasi saat halaman dirender ulang; jangan alihkan dulu.
  const a = await wajibResponden({ izinkanBelumSimpan: true });
  const { pesan } = await searchParams;
  const struktur = a.r.token_disimpan_pada ? await strukturAktif() : null;
  const r = struktur ? await statusResponden(a, struktur) : null;
  const inisial = a.r.nama.trim().charAt(0).toUpperCase() || 'R';

  return (
    <>
      <div className="modul-kepala">
        <div className="modul-kepala-teks">
          <nav aria-label="Lokasi halaman" className="remah">
            <Link href="/belajar/">
              <Ikon nama="rumah" ukuran={20} />
              Beranda
            </Link>
            <span className="remah-item">
              <span aria-hidden="true">›</span>
              <span aria-current="page">Profil</span>
            </span>
          </nav>
          <h1>Profil Saya</h1>
          <p>Lihat data akun Anda, atur notifikasi pengingat, dan ubah nama, nomor HP, atau kode akses.</p>
        </div>
      </div>

      {pesan === 'token-baru' && (
        <p className="pesan-sukses" role="status">
          ✓ Kode akses baru tersimpan. Gunakan kode baru setiap kali masuk.
        </p>
      )}

      <div className="profil-tata">
        <div className="profil-kolom">
          <section className="kartu-panel profil-kartu" aria-labelledby="judul-data-akun">
            <div className="profil-identitas">
              <span className="profil-avatar" aria-hidden="true">
                {inisial}
              </span>
              <div>
                <h2 id="judul-data-akun">{a.r.nama}</h2>
                <span className="lencana lencana-materi-tersedia">Responden</span>
              </div>
            </div>
            <dl className="profil-data">
              <div>
                <dt>
                  <Ikon nama="orang" ukuran={18} />
                  Nama
                </dt>
                <dd>{a.r.nama}</dd>
              </div>
              <div>
                <dt>
                  <Ikon nama="telepon" ukuran={18} />
                  Nomor HP
                </dt>
                <dd>
                  {samarkanNomorHp(a.r.nomor_hp)}
                  <span className="label-kecil">Ditampilkan tersamarkan</span>
                </dd>
              </div>
              <div>
                <dt>
                  <Ikon nama="jam" ukuran={18} />
                  Bergabung sejak
                </dt>
                <dd>{formatTanggal(a.r.dibuat_pada)}</dd>
              </div>
            </dl>
          </section>

          {r && (
            <section className="kartu-panel profil-progres" aria-labelledby="judul-progres-profil">
              <h2 id="judul-progres-profil">Progres Belajar</h2>
              <div className="beranda-progres-isi">
                <CincinProgres persen={r.persen} />
                <p>
                  <strong>
                    {r.selesai} dari {r.total} materi
                  </strong>{' '}
                  sudah dibaca
                </p>
              </div>
              <Link className="tombol tombol-sekunder" href="/belajar/modul/">
                Lihat Modul Pembelajaran
                <Ikon nama="panah-kanan" ukuran={18} />
              </Link>
            </section>
          )}
        </div>

        <div className="profil-kolom">
          <NotifikasiPengingat kunciPublik={kunciPublikPush()} mode="profil" />

          <section className="kartu-panel" aria-labelledby="judul-pengaturan">
            <h2 id="judul-pengaturan" className="profil-bagian-judul">
              Pengaturan Akun
            </h2>
            <div className="profil-atur">
              <details className="tanya">
                <JudulPengaturan ikon="orang" warna="ubin-hijau" judul="Ubah nama" ket="Nama dipakai untuk menyapa Anda." />
                <div className="tanya-isi">
                  <FormNama nama={a.r.nama} />
                </div>
              </details>
              <details className="tanya">
                <JudulPengaturan ikon="kunci" warna="ubin-biru" judul="Buat kode akses baru" ket="Kode baru 6 angka dibuat otomatis oleh sistem. Anda tidak dapat memilih kode sendiri." />
                <div className="tanya-isi">
                  <FormGantiToken />
                </div>
              </details>
              <details className="tanya">
                <JudulPengaturan ikon="telepon" warna="ubin-toska" judul="Ganti nomor HP" ket="Masuk dengan nomor HP yang lain." />
                <div className="tanya-isi">
                  <FormGantiNomor />
                </div>
              </details>
              <details className="tanya bahaya">
                <JudulPengaturan
                  ikon="peringatan"
                  warna="profil-ubin-bahaya"
                  judul="Mengundurkan diri dari penelitian"
                  ket="Akun akan dinonaktifkan."
                />
                <div className="tanya-isi">
                  <FormMundur />
                </div>
              </details>
            </div>
          </section>

          <section className="kartu-panel" aria-labelledby="judul-info-profil">
            <h2 id="judul-info-profil" className="profil-bagian-judul">
              Informasi
            </h2>
            <ul className="profil-tautan">
              {TAUTAN_INFO.map((t) => (
                <li key={t.href}>
                  <Link href={t.href}>
                    <span className="ubin-ikon ubin-kecil ubin-abu" aria-hidden="true">
                      <Ikon nama={t.ikon} ukuran={20} />
                    </span>
                    <span>{t.label}</span>
                    <Ikon nama="panah-kanan" ukuran={18} />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="label-kecil profil-catatan">
              DASH Sehat adalah media edukasi, bukan pengganti konsultasi dengan tenaga kesehatan.
            </p>
          </section>
        </div>
      </div>

      {/* Di luar kisi dua kolom agar selebar halaman di layar lebar */}
      <form action={aksiKeluar}>
        <button type="submit" className="tombol tombol-sekunder profil-keluar">
          <Ikon nama="keluar" ukuran={20} />
          Keluar dari Akun
        </button>
      </form>
    </>
  );
}
