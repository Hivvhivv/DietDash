'use client';

import Link from 'next/link';
import { useActionState, useEffect, useId, useRef, useState } from 'react';
import { aksiSimpanMateri, aksiSimpanModul, type StatusKonten } from '@/app/admin/aksi-konten';
import { LABEL_ILUSTRASI } from '@/data/gambar';
import { estimasiMenit } from '@/data/situs';
import { NAMA_ILUSTRASI } from '@/lib/skema';
import { IsiMateriBagian } from '../IsiMarkdown';
import Ikon, { type NamaIkon } from '../Ikon';
import { Pesan } from '../belajar/Bidang';
import UnggahGambar from './UnggahGambar';

// ---------- Bantuan kolom ----------

function useKolom(status: StatusKonten | undefined, awal: Record<string, unknown>) {
  const g = status?.galat ?? {};
  const nilai = (k: string): string => {
    const n = status?.nilai;
    if (n && k in n) return String(n[k] ?? '');
    const a = awal[k];
    return Array.isArray(a) ? a.join('\n') : a == null ? '' : String(a);
  };
  const attr = (k: string) => (g[k] ? { 'aria-invalid': true as const, 'aria-describedby': `galat-${k}` } : {});
  const Galat = ({ k }: { k: string }) =>
    g[k] ? (
      <p className="galat" id={`galat-${k}`}>
        {g[k]}
      </p>
    ) : null;
  return { nilai, attr, Galat };
}

function Kolom({ id, label, petunjuk, children }: { id: string; label: string; petunjuk?: string; children: React.ReactNode }) {
  return (
    <div className="bidang">
      <label htmlFor={id}>{label}</label>
      {petunjuk && <p className="petunjuk">{petunjuk}</p>}
      {children}
    </div>
  );
}

// ---------- Modul ----------

export interface AwalModul {
  kunci: string;
  judul: string;
  deskripsi: string;
  tujuan: string[];
  jenis_gambar: 'bawaan' | 'unggah';
  ilustrasi: string;
  gambar_id: string;
  gambar_alt: string;
}

export function FormModul({ awal }: { awal: AwalModul }) {
  const [status, kirim, menunggu] = useActionState(aksiSimpanModul, undefined);
  const { nilai, attr, Galat } = useKolom(status, awal as unknown as Record<string, unknown>);
  const [jenis, setJenis] = useState(nilai('jenis_gambar') || 'bawaan');
  const [gambarId, setGambarId] = useState(nilai('gambar_id'));
  const [alt, setAlt] = useState(nilai('gambar_alt'));

  return (
    <form key={status?.percobaan ?? 0} action={kirim} className="form-admin" noValidate>
      <Pesan pesan={status?.pesan} />
      <input type="hidden" name="kunci" value={awal.kunci} />
      <fieldset>
        <legend>Identitas modul</legend>
        <Kolom id="judul" label="Judul modul">
          <input id="judul" name="judul" defaultValue={nilai('judul')} {...attr('judul')} />
          <Galat k="judul" />
        </Kolom>
        <Kolom id="deskripsi" label="Deskripsi singkat" petunjuk="Satu atau dua kalimat. Tampil di kartu modul.">
          <textarea id="deskripsi" name="deskripsi" rows={2} defaultValue={nilai('deskripsi')} {...attr('deskripsi')} />
          <Galat k="deskripsi" />
        </Kolom>
        <Kolom id="tujuan" label="Tujuan modul" petunjuk="Satu tujuan per baris (1–5 baris).">
          <textarea id="tujuan" name="tujuan" rows={3} defaultValue={nilai('tujuan')} {...attr('tujuan')} />
          <Galat k="tujuan" />
        </Kolom>
      </fieldset>
      <fieldset>
        <legend>Ilustrasi sampul</legend>
        <div className="daftar-centang" role="radiogroup" aria-label="Sumber ilustrasi">
          <label className="centang">
            <input type="radio" name="jenis_gambar" value="bawaan" checked={jenis === 'bawaan'} onChange={() => setJenis('bawaan')} />
            <span>Pilih ilustrasi bawaan</span>
          </label>
          <label className="centang">
            <input type="radio" name="jenis_gambar" value="unggah" checked={jenis === 'unggah'} onChange={() => setJenis('unggah')} />
            <span>Unggah gambar sendiri</span>
          </label>
        </div>
        {jenis === 'bawaan' ? (
          <Kolom id="ilustrasi" label="Ilustrasi">
            <select id="ilustrasi" name="ilustrasi" defaultValue={nilai('ilustrasi') || 'piring'}>
              {NAMA_ILUSTRASI.map((x) => (
                <option key={x} value={x}>
                  {LABEL_ILUSTRASI[x]}
                </option>
              ))}
            </select>
          </Kolom>
        ) : (
          <>
            <input type="hidden" name="gambar_id" value={gambarId} />
            {gambarId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="pratinjau-gambar" src={`/gambar-konten/${gambarId}/`} alt={alt} width={140} height={110} />
            ) : (
              <p className="petunjuk">Belum ada gambar.</p>
            )}
            <UnggahGambar
              label="Pilih berkas sampul"
              onSelesai={(h) => {
                setGambarId(h.id);
                setAlt(h.alt);
              }}
            />
            <Galat k="gambar_id" />
          </>
        )}
        <Kolom id="gambar_alt" label="Teks alternatif ilustrasi" petunjuk="Jelaskan isi gambar untuk pembaca layar.">
          <input id="gambar_alt" name="gambar_alt" value={alt} onChange={(e) => setAlt(e.target.value)} {...attr('gambar_alt')} />
          <Galat k="gambar_alt" />
        </Kolom>
      </fieldset>
      <button type="submit" className="tombol" disabled={menunggu}>
        {menunggu ? 'Menyimpan…' : 'Simpan modul'}
      </button>
    </form>
  );
}

// ---------- Materi (editor Markdown) ----------

export interface AwalMateri {
  kunci: string;
  modul_kunci: string;
  judul: string;
  tujuan: string[];
  isi: string;
  poin_penting: string[];
  rangkuman: string;
  estimasi_menit: number | null;
  sumber: string[];
  gambar_id: string;
  gambar_alt: string;
}

export interface KonteksMateri {
  modul: { kunci: string; judul: string; nomor: number };
  daftar: { kunci: string; judul: string }[]; // materi aktif di modul, berurutan
}

const SISIPAN: { label: string; ikon: NamaIkon; teks: string; bungkus?: [string, string] }[] = [
  { label: 'Subjudul', ikon: 'dokumen', teks: '\n## Subjudul\n' },
  { label: 'Tebal', ikon: 'bintang', teks: 'teks tebal', bungkus: ['**', '**'] },
  { label: 'Daftar Poin', ikon: 'daftar', teks: '\n- butir pertama\n- butir kedua\n' },
  { label: 'Tips', ikon: 'lampu', teks: '\n> **Tips:** tulis tips singkat di sini.\n' },
  { label: 'Poin Penting', ikon: 'peringatan', teks: '\n```penting\nTulis poin penting di sini.\n```\n' },
  { label: 'Contoh Penerapan', ikon: 'piring', teks: '\n```contoh\nTulis contoh penerapan sehari-hari di sini.\n```\n' },
  { label: 'Catatan', ikon: 'perisai', teks: '\n```catatan\n# Catatan Medis\nTulis catatan atau pengingat di sini.\n```\n' },
  { label: 'Galeri Makanan', ikon: 'gambar', teks: '\n```galeri\n🥦 | Brokoli | keterangan singkat\n🍌 | Pisang\n```\n' },
  { label: 'Tabel', ikon: 'lapisan', teks: '\n| Kolom 1 | Kolom 2 |\n| --- | --- |\n| isi | isi |\n' },
];

const MAKS_JUDUL = 160;
const jumlahBaris = (s: string) => s.split('\n').filter((x) => x.trim()).length;

// Statistik keterbacaan sederhana untuk penulis (bukan skor resmi): jumlah kata, perkiraan menit, panjang kalimat.
function statistikIsi(isi: string) {
  const bersih = isi
    .replace(/```[a-z]*\n?|```/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/^#+\s.*$/gm, ' ')
    .replace(/[#*_>|`]/g, ' ');
  const kata = bersih.split(/\s+/).filter(Boolean).length;
  const kalimat = bersih.split(/[.!?]+(?:\s|$)|\n\s*[-•]\s|\n{2,}/).filter((k) => k.trim().split(/\s+/).filter(Boolean).length >= 2);
  const rata = kalimat.length ? Math.round(kata / kalimat.length) : 0;
  const tingkat = !kata ? null : rata <= 12 ? { teks: 'Mudah dibaca', kelas: 'baik' } : rata <= 18 ? { teks: 'Cukup mudah', kelas: 'sedang' } : { teks: 'Kalimat terlalu panjang', kelas: 'kurang' };
  return { kata, menit: kata ? estimasiMenit(isi) : 0, rata, tingkat };
}

function Bagian({ nomor, judul, ringkas, lencana, wajib, aksi, children }: { nomor: number; judul: string; ringkas: string; lencana: string; wajib?: boolean; aksi?: React.ReactNode; children: React.ReactNode }) {
  const id = `bagian-materi-${nomor}`;
  return (
    <section className="form-materi-bagian" aria-labelledby={id}>
      <div className="form-materi-bagian-kepala">
        <span className="form-materi-nomor" aria-hidden="true">
          {nomor}
        </span>
        <div className="form-materi-bagian-judul">
          <h2 id={id}>{judul}</h2>
          <p className="label-kecil">{ringkas}</p>
        </div>
        {aksi}
        <span className={`lencana ${wajib ? 'lencana-materi-selesai' : 'lencana-materi-terkunci'}`}>{lencana}</span>
      </div>
      <div className="form-materi-bagian-isi">{children}</div>
    </section>
  );
}

function LabelBaris({ htmlFor, label, kanan }: { htmlFor: string; label: string; kanan?: React.ReactNode }) {
  return (
    <div className="form-materi-label">
      <label htmlFor={htmlFor}>{label}</label>
      {kanan && <span className="label-kecil">{kanan}</span>}
    </div>
  );
}

export function FormMateri({ awal, konteks, tersimpan = false }: { awal: AwalMateri; konteks: KonteksMateri; tersimpan?: boolean }) {
  const [status, kirim, menunggu] = useActionState(aksiSimpanMateri, undefined);
  const { nilai, attr, Galat } = useKolom(status, awal as unknown as Record<string, unknown>);
  const baru = !awal.kunci;
  const [isi, setIsi] = useState(nilai('isi'));
  const [judul, setJudul] = useState(nilai('judul'));
  const [tujuan, setTujuan] = useState(nilai('tujuan'));
  const [poin, setPoin] = useState(nilai('poin_penting'));
  const [lihat, setLihat] = useState(false);
  const [sampulId, setSampulId] = useState(nilai('gambar_id'));
  const [sampulAlt, setSampulAlt] = useState(nilai('gambar_alt'));
  const [unggah, setUnggah] = useState<{ menunggu: boolean; pesan: string | null }>({ menunggu: false, pesan: null });
  const [ubah, setUbah] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const idBerkas = useId();
  const stat = statistikIsi(isi);

  // Peringatan bila meninggalkan halaman dengan perubahan yang belum disimpan.
  useEffect(() => {
    if (!ubah || menunggu) return;
    const tahan = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', tahan);
    return () => window.removeEventListener('beforeunload', tahan);
  }, [ubah, menunggu]);

  const posisiSaatIni = baru ? konteks.daftar.length + 1 : konteks.daftar.findIndex((d) => d.kunci === awal.kunci) + 1;
  const lainnya = konteks.daftar.filter((d) => d.kunci !== awal.kunci);
  const jumlahPosisi = lainnya.length + 1;

  function sisipkan(teks: string, bungkus?: [string, string]) {
    const el = area.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const pilih = isi.slice(a, b);
    const masuk = bungkus ? `${bungkus[0]}${pilih || teks}${bungkus[1]}` : teks;
    setIsi(isi.slice(0, a) + masuk + isi.slice(b));
    setUbah(true);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + masuk.length, a + masuk.length);
    });
  }

  async function unggahSampul(berkas: File | undefined) {
    if (!berkas) return;
    if (!sampulAlt.trim()) return setUnggah({ menunggu: false, pesan: 'Isi teks alternatif gambar dulu (kolom di samping), lalu pilih gambar.' });
    if (berkas.size > 2 * 1024 * 1024) return setUnggah({ menunggu: false, pesan: 'Ukuran gambar maksimal 2 MB.' });
    setUnggah({ menunggu: true, pesan: null });
    const fd = new FormData();
    fd.set('berkas', berkas);
    fd.set('alt', sampulAlt.trim());
    try {
      const r = await fetch('/admin/unggah-gambar/', { method: 'POST', body: fd });
      const j = (await r.json()) as { id?: string; pesan?: string };
      if (!r.ok || !j.id) return setUnggah({ menunggu: false, pesan: j.pesan ?? 'Gagal mengunggah.' });
      setSampulId(j.id);
      setUbah(true);
      setUnggah({ menunggu: false, pesan: 'Gambar terunggah ✓ Simpan materi agar tersimpan.' });
    } catch {
      setUnggah({ menunggu: false, pesan: 'Koneksi terputus. Coba lagi.' });
    }
  }

  const keadaan = menunggu ? 'Menyimpan…' : ubah ? 'Ada perubahan yang belum disimpan' : tersimpan && !status ? 'Semua perubahan tersimpan' : baru ? 'Belum disimpan' : 'Tidak ada perubahan';

  return (
    <form key={status?.percobaan ?? 0} action={kirim} className="form-admin form-materi" noValidate onInput={() => setUbah(true)}>
      <input type="hidden" name="kunci" value={awal.kunci} />
      <input type="hidden" name="modul_kunci" value={awal.modul_kunci} />

      <div className="form-materi-bilah">
        <Link className="tombol tombol-sekunder tombol-kecil" href={`/admin/konten/modul/${konteks.modul.kunci}/`}>
          <span aria-hidden="true">←</span> Kembali ke Modul
        </Link>
        <span className="lencana form-materi-modul">
          <Ikon nama="buku" ukuran={16} /> Modul {konteks.modul.nomor}: {konteks.modul.judul}
        </span>
        <span className={`form-materi-keadaan${ubah ? ' belum' : ''}`} role="status">
          <span className="detail-titik" aria-hidden="true" /> {keadaan}
        </span>
        <span className="form-materi-bilah-aksi">
          {!baru && (
            <Link className="tombol tombol-sekunder tombol-kecil" href={`/admin/konten/pratinjau/${awal.kunci}/`}>
              <Ikon nama="mata" ukuran={18} /> Pratinjau Peserta
            </Link>
          )}
          <button type="submit" className="tombol tombol-kecil" disabled={menunggu}>
            <Ikon nama="centang-bulat" ukuran={18} /> {menunggu ? 'Menyimpan…' : 'Simpan Materi'}
          </button>
        </span>
      </div>

      <div className="form-materi-kepala">
        <h1>{baru ? 'Tambah Materi Pembelajaran' : 'Edit Materi Pembelajaran'}</h1>
        <p>
          Lengkapi tujuan, isi materi dengan kalimat pendek yang ramah bagi pembaca usia lanjut, poin penting, rangkuman, dan sumber.
          Materi disimpan ke versi kerja (draf); responden baru melihatnya setelah versi diterbitkan.
        </p>
      </div>

      {tersimpan && !status && (
        <p className="pesan-sukses" role="status">
          ✓ Materi tersimpan.
        </p>
      )}
      <Pesan pesan={status?.pesan} />

      <Bagian nomor={1} judul="Informasi Dasar Materi (Pembuka)" ringkas="Judul, tujuan pembelajaran, estimasi waktu baca, dan urutan materi" lencana="Wajib diisi" wajib>
        <div className="bidang">
          <LabelBaris htmlFor="judul" label="Judul materi" kanan={`${judul.length}/${MAKS_JUDUL} karakter`} />
          <input id="judul" name="judul" value={judul} maxLength={MAKS_JUDUL} onChange={(e) => setJudul(e.target.value)} {...attr('judul')} />
          <p className="petunjuk">Gunakan kalimat singkat yang mudah dipahami pembaca dewasa dan lansia.</p>
          <Galat k="judul" />
        </div>
        <div className="bidang">
          <LabelBaris htmlFor="tujuan" label="Tujuan pembelajaran (1–5 poin)" kanan={`${jumlahBaris(tujuan)}/5 poin · pisahkan dengan baris baru (Enter)`} />
          <textarea id="tujuan" name="tujuan" rows={4} value={tujuan} onChange={(e) => setTujuan(e.target.value)} {...attr('tujuan')} />
          <p className="form-materi-info">
            <Ikon nama="target" ukuran={16} /> Tujuan ditampilkan sebagai daftar bernomor di awal halaman materi. Contoh: “Anda dapat menyebutkan tiga makanan
            tinggi garam.”
          </p>
          <Galat k="tujuan" />
        </div>
        <div className="form-materi-dua">
          <div className="bidang">
            <label htmlFor="estimasi_menit">Estimasi waktu baca</label>
            <div className="form-materi-akhiran">
              <input id="estimasi_menit" name="estimasi_menit" type="number" min={1} max={120} inputMode="numeric" defaultValue={nilai('estimasi_menit')} placeholder={stat.menit ? String(stat.menit) : ''} {...attr('estimasi_menit')} />
              <span aria-hidden="true">menit</span>
            </div>
            <p className="petunjuk">Kosongkan agar dihitung otomatis dari panjang teks{stat.menit ? ` (sekarang ±${stat.menit} menit)` : ''}.</p>
            <Galat k="estimasi_menit" />
          </div>
          <div className="bidang">
            <label htmlFor="posisi">Posisi urutan materi</label>
            <select id="posisi" name="posisi" defaultValue={String(posisiSaatIni)}>
              {Array.from({ length: jumlahPosisi }, (_, i) => (
                <option key={i} value={i + 1}>
                  Materi {konteks.modul.nomor}.{i + 1} dari {jumlahPosisi}
                  {i === 0 ? ' (pembuka modul)' : ` — setelah “${lainnya[i - 1].judul}”`}
                </option>
              ))}
            </select>
            <p className="petunjuk">Menentukan urutan buka-kunci materi pada alur responden.</p>
          </div>
        </div>
      </Bagian>

      <Bagian nomor={2} judul="Gambar Sampul (Opsional)" ringkas="Tampil di kepala halaman materi; bila kosong memakai ilustrasi modul" lencana="Opsional">
        <input type="hidden" name="gambar_id" value={sampulId} />
        <div className="form-materi-media">
          <div className="form-materi-sampul">
            {sampulId ? (
              <div className="form-materi-sampul-gambar">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/gambar-konten/${sampulId}/`} alt={sampulAlt} width={480} height={270} />
                <button
                  type="button"
                  className="tombol tombol-bahaya tombol-ikon"
                  aria-label="Hapus gambar sampul"
                  onClick={() => {
                    setSampulId('');
                    setUbah(true);
                  }}
                >
                  <Ikon nama="tutup" ukuran={18} />
                </button>
              </div>
            ) : (
              <div className="form-materi-sampul-kosong" aria-hidden="true">
                <Ikon nama="gambar" ukuran={36} />
                <span>Belum ada gambar sampul</span>
              </div>
            )}
            <label htmlFor={idBerkas} className="form-materi-unggah">
              <Ikon nama="gambar" ukuran={18} /> {unggah.menunggu ? 'Mengunggah…' : sampulId ? 'Klik untuk ganti gambar' : 'Klik untuk pilih gambar'}
              <span className="label-kecil">JPG, PNG, atau WebP · maks. 2 MB · rasio 16:9 disarankan</span>
            </label>
            <input
              id={idBerkas}
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={unggah.menunggu}
              onChange={(e) => {
                void unggahSampul(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            {unggah.pesan && (
              <p role="status" className={unggah.pesan.includes('✓') ? 'label-kecil' : 'galat'}>
                {unggah.pesan}
              </p>
            )}
            <Galat k="gambar_id" />
          </div>
          <div>
            <div className="bidang">
              <label htmlFor="gambar_alt">Teks alternatif gambar</label>
              <textarea
                id="gambar_alt"
                name="gambar_alt"
                rows={3}
                value={sampulAlt}
                onChange={(e) => setSampulAlt(e.target.value)}
                placeholder="Contoh: Piring berisi nasi merah, ikan, dan sayur bayam."
                {...attr('gambar_alt')}
              />
              <p className="petunjuk">Deskripsi singkat isi gambar untuk pembaca layar (responden dengan gangguan penglihatan). Wajib bila ada gambar.</p>
              <Galat k="gambar_alt" />
            </div>
            <p className="form-materi-tips">
              <Ikon nama="lampu" ukuran={18} />
              <span>
                <strong>Standar visual DASH Sehat</strong>
                Pakai foto atau ilustrasi bahan pangan Nusantara yang mudah ditemukan (tempe, ikan, sayur bening, buah lokal). Hindari gambar
                alat medis yang menakutkan atau angka tekanan darah.
              </span>
            </p>
          </div>
        </div>
      </Bagian>

      <Bagian
        nomor={3}
        judul="Isi Konten Materi"
        ringkas="Kalimat pendek, bahasa sehari-hari, dan kotak sorotan seperlunya"
        lencana="Wajib diisi"
        wajib
        aksi={
          <div className="form-materi-tab" role="group" aria-label="Tampilan isi">
            <button type="button" aria-pressed={!lihat} onClick={() => setLihat(false)}>
              <Ikon nama="dokumen" ukuran={16} /> Editor
            </button>
            <button type="button" aria-pressed={lihat} onClick={() => setLihat(true)}>
              <Ikon nama="mata" ukuran={16} /> Pratinjau Tampilan
            </button>
          </div>
        }
      >
        {!lihat && (
          <div className="form-materi-alat" role="toolbar" aria-label="Sisipkan format">
            <span className="label-kecil">Sisipkan:</span>
            {SISIPAN.map((s) => (
              <button key={s.label} type="button" className="form-materi-sisip" onClick={() => sisipkan(s.teks, s.bungkus)}>
                <Ikon nama={s.ikon} ukuran={16} /> {s.label}
              </button>
            ))}
          </div>
        )}
        {lihat && (
          <div className="editor-pratinjau materi" aria-label="Pratinjau isi">
            {isi.trim() ? <IsiMateriBagian isi={isi} /> : <p className="label-kecil">Isi materi masih kosong.</p>}
          </div>
        )}
        <div className="bidang" hidden={lihat}>
          <label htmlFor="isi" className="sr-only">
            Isi materi (Markdown)
          </label>
          <textarea
            ref={area}
            id="isi"
            name="isi"
            rows={20}
            className="kode form-materi-isi"
            value={isi}
            onChange={(e) => setIsi(e.target.value)}
            placeholder={'## Subjudul pertama\n\nTulis paragraf pendek di sini...'}
            {...attr('isi')}
          />
          <p className="petunjuk">
            Setiap “## Subjudul” tampil sebagai kartu bagian tersendiri. Tandai angka yang belum dicek sumbernya dengan
            &lt;!-- TODO: verifikasi sumber --&gt;.
          </p>
          <Galat k="isi" />
        </div>
        <p className="form-materi-statistik">
          <span>
            <Ikon nama="dokumen" ukuran={16} /> {stat.kata} kata
          </span>
          <span>
            <Ikon nama="jam" ukuran={16} /> ±{stat.menit} menit baca
          </span>
          {stat.tingkat && (
            <span className={`form-materi-tingkat ${stat.tingkat.kelas}`}>
              Keterbacaan: {stat.tingkat.teks} (rata-rata {stat.rata} kata per kalimat)
            </span>
          )}
        </p>
      </Bagian>

      <Bagian nomor={4} judul="Penutup, Rangkuman & Sumber" ringkas="Poin penting, rangkuman singkat, dan rujukan materi" lencana="Wajib diisi" wajib>
        <div className="bidang">
          <LabelBaris htmlFor="poin_penting" label="Poin penting (1–6 poin)" kanan={`${jumlahBaris(poin)}/6 poin · satu poin per baris`} />
          <textarea id="poin_penting" name="poin_penting" rows={4} value={poin} onChange={(e) => setPoin(e.target.value)} {...attr('poin_penting')} />
          <p className="petunjuk">Ditampilkan dalam kotak kuning “Poin Penting” di akhir materi.</p>
          <Galat k="poin_penting" />
        </div>
        <div className="bidang">
          <LabelBaris htmlFor="rangkuman" label="Rangkuman singkat" kanan="Satu paragraf pendek" />
          <textarea id="rangkuman" name="rangkuman" rows={3} defaultValue={nilai('rangkuman')} {...attr('rangkuman')} />
          <p className="petunjuk">Kalimat pertama rangkuman juga dipakai sebagai deskripsi singkat materi di halaman modul.</p>
          <Galat k="rangkuman" />
        </div>
        <div className="bidang">
          <LabelBaris htmlFor="sumber" label="Sumber & sitasi" kanan="Boleh memakai tautan Markdown [judul](https://…)" />
          <textarea id="sumber" name="sumber" rows={4} className="kode" defaultValue={nilai('sumber')} {...attr('sumber')} />
          <p className="petunjuk">Satu sitasi per baris.</p>
          <Galat k="sumber" />
        </div>
      </Bagian>

      <div className="form-materi-bawah">
        <Link className="tombol tombol-sekunder" href={`/admin/konten/modul/${konteks.modul.kunci}/`}>
          Batal
        </Link>
        <button type="submit" className="tombol" disabled={menunggu}>
          <Ikon nama="centang-bulat" ukuran={18} /> {menunggu ? 'Menyimpan…' : 'Simpan Materi'}
        </button>
      </div>
    </form>
  );
}
