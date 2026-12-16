'use client';

import { useEffect, useState } from 'react';
import { aksiCekPush, aksiHapusPush, aksiSimpanPush } from '@/app/aksi-responden';
import Ikon from '../Ikon';

type Keadaan = 'memuat' | 'tak_didukung' | 'ios_pasang' | 'ditolak' | 'mati' | 'aktif';
const KUNCI_TUTUP = 'dash-notif-tawaran-tutup';
const JEDA_TAWARAN = 7 * 86_400_000;

function keUint8(b64url: string) {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

const didukung = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iosBelumDipasang = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.matchMedia('(display-mode: standalone)').matches;

async function langgananSaatIni() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

function bacaTutup() {
  try {
    return Number(localStorage.getItem(KUNCI_TUTUP) ?? 0);
  } catch {
    return 0;
  }
}

// Notifikasi pengingat (posttest tersedia, ajakan lanjut belajar). Izin peramban baru diminta setelah responden menekan
// "Aktifkan". mode="tawaran": kartu di Beranda yang muncul sendiri sampai diaktifkan atau ditunda; mode="profil": pengaturan.
export default function NotifikasiPengingat({ kunciPublik, mode }: { kunciPublik: string | null; mode: 'tawaran' | 'profil' }) {
  const [keadaan, setKeadaan] = useState<Keadaan>('memuat');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const [ditunda, setDitunda] = useState(true);

  useEffect(() => {
    if (!kunciPublik) return;
    let batal = false;
    (async () => {
      let k: Keadaan;
      if (!didukung()) k = iosBelumDipasang() ? 'ios_pasang' : 'tak_didukung';
      else if (Notification.permission === 'denied') k = 'ditolak';
      else {
        const sub = await langgananSaatIni().catch(() => null);
        k = sub && Notification.permission === 'granted' && (await aksiCekPush(sub.endpoint)) ? 'aktif' : 'mati';
      }
      if (batal) return;
      setKeadaan(k);
      setDitunda(Date.now() - bacaTutup() < JEDA_TAWARAN);
    })();
    return () => {
      batal = true;
    };
  }, [kunciPublik]);

  // Di Beranda tawaran disembunyikan bila push belum diatur; di Profil kartu tetap tampil dengan keterangan.
  if (!kunciPublik && mode === 'tawaran') return null;

  async function aktifkan() {
    setSibuk(true);
    setPesan('');
    try {
      const izin = await Notification.requestPermission();
      if (izin !== 'granted') {
        setKeadaan(izin === 'denied' ? 'ditolak' : 'mati');
        if (izin !== 'denied') setPesan('Izin notifikasi belum diberikan.');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const kunci = keUint8(kunciPublik!);
      let sub = await reg.pushManager.getSubscription();
      if (sub) {
        // Langganan lama dengan kunci server berbeda (mis. kunci VAPID diganti) dibuat ulang.
        const lama = sub.options.applicationServerKey;
        const sama = lama && new Uint8Array(lama).every((b, i) => b === kunci[i]);
        if (!sama) {
          await sub.unsubscribe();
          sub = null;
        }
      }
      sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunci });
      const h = await aksiSimpanPush(sub.toJSON());
      if (!h.ok) {
        setPesan(h.pesan ?? 'Notifikasi belum bisa diaktifkan.');
        return;
      }
      setKeadaan('aktif');
      setPesan('Notifikasi pengingat aktif di perangkat ini.');
    } catch {
      setPesan('Notifikasi belum bisa diaktifkan di peramban ini. Coba lagi nanti.');
    } finally {
      setSibuk(false);
    }
  }

  async function matikan() {
    setSibuk(true);
    setPesan('');
    try {
      const sub = await langgananSaatIni();
      if (sub) {
        await aksiHapusPush(sub.endpoint);
        await sub.unsubscribe();
      }
      setKeadaan('mati');
      setPesan('Notifikasi pengingat dimatikan di perangkat ini.');
    } finally {
      setSibuk(false);
    }
  }

  function tunda() {
    try {
      localStorage.setItem(KUNCI_TUTUP, String(Date.now()));
    } catch {}
    setDitunda(true);
  }

  const elPesan =
    pesan ? (
      <p className="label-kecil notifikasi-pesan" role="status">
        {pesan}
      </p>
    ) : null;

  if (mode === 'tawaran') {
    // Setelah diaktifkan dari kartu ini, tampilkan konfirmasi singkat.
    if (keadaan === 'aktif' && pesan) {
      return (
        <p className="pesan-sukses" role="status">
          ✓ {pesan} Anda bisa mematikannya kapan saja di Profil.
        </p>
      );
    }
    if (ditunda || (keadaan !== 'mati' && keadaan !== 'ios_pasang')) return null;
    return (
      <section className="kartu-notifikasi" aria-labelledby="judul-tawaran-notifikasi">
        <span className="kartu-notifikasi-ikon" aria-hidden="true">
          <Ikon nama="lonceng" ukuran={26} />
        </span>
        <div className="kartu-notifikasi-teks">
          <h2 id="judul-tawaran-notifikasi">Mau diingatkan lewat notifikasi?</h2>
          {keadaan === 'ios_pasang' ? (
            <p>
              Di iPhone, notifikasi bisa diaktifkan setelah DASH Sehat ditambahkan ke Layar Utama: ketuk tombol <strong>Bagikan</strong>{' '}
              lalu <strong>Tambah ke Layar Utama</strong>, kemudian buka DASH Sehat dari ikon tersebut.
            </p>
          ) : (
            <p>Kami akan memberi tahu saat posttest sudah bisa diisi atau saat waktunya melanjutkan belajar. Bisa dimatikan kapan saja di Profil.</p>
          )}
          {elPesan}
          <div className="grup-tombol">
            {keadaan === 'mati' && (
              <button type="button" className="tombol" onClick={aktifkan} disabled={sibuk}>
                {sibuk ? 'Mengaktifkan…' : 'Ya, aktifkan'}
              </button>
            )}
            <button type="button" className="tombol tombol-sekunder" onClick={tunda} disabled={sibuk}>
              {keadaan === 'ios_pasang' ? 'Mengerti' : 'Nanti saja'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="kartu-panel profil-notifikasi" aria-labelledby="judul-notifikasi">
      <div className="profil-notifikasi-kepala">
        <span className="ubin-ikon ubin-kecil ubin-oranye" aria-hidden="true">
          <Ikon nama="lonceng" ukuran={20} />
        </span>
        <h2 id="judul-notifikasi" className="profil-bagian-judul">
          Notifikasi Pengingat
        </h2>
      </div>
      <p>
        Pemberitahuan saat posttest sudah bisa diisi atau saat waktunya melanjutkan belajar. Isinya tidak memuat nama atau data kesehatan
        Anda.
      </p>
      {!kunciPublik && <p className="kotak">Notifikasi pengingat belum tersedia saat ini. Anda tetap bisa belajar seperti biasa.</p>}
      {kunciPublik && keadaan === 'memuat' && <p className="label-kecil">Memeriksa…</p>}
      {keadaan === 'aktif' && (
        <>
          <p>
            <span className="lencana lencana-materi-selesai">✓ Aktif di perangkat ini</span>
          </p>
          <button type="button" className="tombol tombol-sekunder" onClick={matikan} disabled={sibuk}>
            {sibuk ? 'Mematikan…' : 'Matikan notifikasi'}
          </button>
        </>
      )}
      {keadaan === 'mati' && (
        <>
          <p>
            <span className="lencana lencana-materi-terkunci">○ Belum aktif di perangkat ini</span>
          </p>
          <button type="button" className="tombol" onClick={aktifkan} disabled={sibuk}>
            {sibuk ? 'Mengaktifkan…' : 'Aktifkan notifikasi'}
          </button>
        </>
      )}
      {keadaan === 'ditolak' && (
        <p className="kotak kotak-peringatan">
          Izin notifikasi untuk DASH Sehat diblokir di peramban ini. Untuk mengaktifkan, buka pengaturan situs di peramban (ikon gembok di
          samping alamat), izinkan Notifikasi, lalu muat ulang halaman ini.
        </p>
      )}
      {keadaan === 'ios_pasang' && (
        <p className="kotak">
          Di iPhone, tambahkan DASH Sehat ke Layar Utama dulu (Bagikan → Tambah ke Layar Utama), lalu buka dari ikon tersebut dan aktifkan
          notifikasi di sini.
        </p>
      )}
      {keadaan === 'tak_didukung' && <p className="kotak">Peramban ini belum mendukung notifikasi. Coba gunakan Chrome versi terbaru.</p>}
      {elPesan}
    </section>
  );
}
