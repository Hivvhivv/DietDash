import type { Metadata } from 'next';
import Link from 'next/link';
import { FormMateri } from '@/components/admin/FormKonten';
import { wajibAdmin } from '@/lib/admin-auth';
import { konteksMateriKerja } from '@/lib/konten-admin';

export const metadata: Metadata = { title: 'Tambah materi' };
export const dynamic = 'force-dynamic';

export default async function MateriBaru({ searchParams }: { searchParams: Promise<{ modul?: string }> }) {
  await wajibAdmin();
  const { modul } = await searchParams;
  const konteks = modul ? await konteksMateriKerja(modul) : null;
  if (!konteks) {
    return (
      <>
        <h1>Tambah materi</h1>
        <p>
          Pilih modul di versi kerja dari halaman <Link href="/admin/konten/">Kelola Modul &amp; Materi</Link>, lalu tekan “Tambah materi”.
        </p>
      </>
    );
  }
  return (
    <FormMateri
      konteks={konteks}
      awal={{ kunci: '', modul_kunci: konteks.modul.kunci, judul: '', tujuan: [], isi: '', poin_penting: [], rangkuman: '', estimasi_menit: null, sumber: [], gambar_id: '', gambar_alt: '' }}
    />
  );
}
