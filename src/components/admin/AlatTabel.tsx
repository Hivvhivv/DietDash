'use client';

import { useId, useState } from 'react';

// Label status yang sama di Dashboard & Manajemen Pengguna. "Akun aktif" = status akun, bukan sedang online.
export const LABEL_AKSES = { aktif: 'Akun aktif', nonaktif: 'Akun nonaktif', mundur: 'Mengundurkan diri' } as const;

export function labelPerhatian(b: { tidak_aktif: boolean; lewat_batas: boolean }, batasTidakAktif: number) {
  return b.tidak_aktif ? `Belum buka ${batasTidakAktif}+ hari` : b.lewat_batas ? 'Lewat batas program' : 'Dekat batas program';
}

export const labelHari = (hariKe: number, batas: number) => `Hari ke-${hariKe} (program ${batas} hari)`;

// Saringan tabel: di layar lebar selalu tampil; di HP tersembunyi di balik tombol "Filter".
export function SaringLipat({ aktif, children }: { aktif: number; children: React.ReactNode }) {
  const [buka, setBuka] = useState(false);
  const id = useId();
  return (
    <>
      <button type="button" className="tombol tombol-sekunder saring-tombol" aria-expanded={buka} aria-controls={id} onClick={() => setBuka((x) => !x)}>
        Filter{aktif ? ` (${aktif})` : ''}
      </button>
      <div id={id} className="saring-isi" data-buka={buka ? 'ya' : undefined}>
        {children}
      </div>
    </>
  );
}
