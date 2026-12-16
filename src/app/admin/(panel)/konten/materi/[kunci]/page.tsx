import type { Metadata } from 'next';
import Link from 'next/link';
import { FormMateri } from '@/components/admin/FormKonten';
import { wajibAdmin } from '@/lib/admin-auth';
import { ambilMateriKerja, konteksMateriKerja } from '@/lib/konten-admin';

export const metadata: Metadata = { title: 'Edit materi' };
export const dynamic = 'force-dynamic';

export default async function EditMateri({ params, searchParams }: { params: Promise<{ kunci: string }>; searchParams: Promise<{ pesan?: string }> }) {
  await wajibAdmin();
  const { kunci } = await params;
  const { pesan } = await searchParams;
  const d = await ambilMateriKerja(kunci);
  const konteks = d ? await konteksMateriKerja(d.materi.modul_kunci) : null;
  if (!d || !konteks) {
    return (
      <>
        <h1>Materi tidak ditemukan</h1>
        <p>
          Materi hanya dapat diedit di versi kerja. <Link href="/admin/konten/">Kembali ke Kelola Modul &amp; Materi</Link>
        </p>
      </>
    );
  }
  const { materi: m } = d;
  return (
    <FormMateri
      konteks={konteks}
      tersimpan={pesan === 'tersimpan'}
      awal={{
        kunci: m.kunci,
        modul_kunci: m.modul_kunci,
        judul: m.judul,
        tujuan: m.tujuan,
        isi: m.isi,
        poin_penting: m.poin_penting,
        rangkuman: m.rangkuman,
        estimasi_menit: m.estimasi_menit,
        sumber: m.sumber,
        gambar_id: m.gambar?.id ?? '',
        gambar_alt: m.gambar?.alt ?? '',
      }}
    />
  );
}
