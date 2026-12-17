import type { Metadata } from 'next';
import { wajibAdmin } from '@/lib/admin-auth';
import { ringkasanDashboard } from '@/lib/monitor';
import { formatDurasi } from '@/lib/waktu';

export const metadata: Metadata = { title: 'Laporan & Statistik' };
export const dynamic = 'force-dynamic';

const JENIS_EKSPOR = [
  { nilai: 'ringkasan', judul: 'Ringkasan per responden', ket: 'Satu baris per responden: status, materi selesai, waktu baca total, tanda pretest.' },
  { nilai: 'progres', judul: 'Progres per materi', ket: 'Satu baris per responden per materi: status, waktu dibuka, waktu baca, versi konten.' },
];

// PRD 11.1 (keterlaksanaan per materi) dan 11.3 (ekspor data). Kuis tidak dipakai sejak 2026-10-22.
export default async function Laporan() {
  await wajibAdmin();
  const { perMateri, kartu } = await ringkasanDashboard();
  const terendah = [...perMateri].sort((a, b) => a.persen - b.persen)[0];

  return (
    <>
      <div className="dasbor-kepala">
        <h1>Laporan & Statistik</h1>
        <p>Keterlaksanaan per materi dan ekspor data penelitian. Angka memakai responden penelitian saja.</p>
      </div>

      <section className="kartu-panel" id="ekspor" aria-labelledby="judul-ekspor">
        <h2 id="judul-ekspor">Ekspor Data</h2>
        <p className="kotak-info">
          Berkas ekspor memakai <strong>ID peserta</strong> saja, tanpa nama dan nomor HP. Bawaannya hanya responden penelitian.
          Setiap unduhan tercatat di log. Simpan berkas di tempat yang aman sesuai protokol etik.
        </p>
        <div className="kisi-ekspor">
          {JENIS_EKSPOR.map((j) => (
            <form key={j.nilai} method="get" action="/admin/ekspor/unduh/" className="form-admin kartu">
              <h3>{j.judul}</h3>
              <p className="label-kecil">{j.ket}</p>
              <input type="hidden" name="jenis" value={j.nilai} />
              <div className="bidang">
                <label htmlFor={`format-${j.nilai}`}>Format</label>
                <select id={`format-${j.nilai}`} name="format" defaultValue="xlsx">
                  <option value="xlsx">Excel (.xlsx)</option>
                  <option value="csv">CSV (.csv)</option>
                </select>
              </div>
              <div className="bidang">
                <label htmlFor={`cakupan-${j.nilai}`}>Cakupan</label>
                <select id={`cakupan-${j.nilai}`} name="cakupan" defaultValue="sampel">
                  <option value="sampel">Responden penelitian saja</option>
                  <option value="semua">Semua akun (termasuk bukan sampel)</option>
                </select>
              </div>
              <button type="submit" className="tombol">
                Unduh
              </button>
            </form>
          ))}
        </div>
      </section>

      <section className="kartu-panel" aria-labelledby="judul-keterlaksanaan">
        <h2 id="judul-keterlaksanaan">Keterlaksanaan per Materi</h2>
        <p className="label-kecil">
          Materi dihitung selesai saat responden menekan “Selesai membaca” di akhir materi. Ini ukuran keterlaksanaan intervensi (fidelity), bukan efektivitas
          edukasi. Responden penelitian: {kartu.sampel}.
          {terendah && ` Penyelesaian terendah saat ini: Materi ${terendah.nomor} (${terendah.persen}%).`}
        </p>
        <div className="tabel-gulir tabel-gulir-kartu-hp">
          <table className="tabel-admin tabel-ringkas tabel-laporan">
            <thead>
              <tr>
                <th scope="col">Materi</th>
                <th scope="col" className="sel-sempit sel-angka">
                  Selesai
                </th>
                <th scope="col" className="sel-sempit sel-angka">
                  Persen
                </th>
                <th scope="col" className="sel-sempit sel-angka">
                  Rata-rata baca
                </th>
              </tr>
            </thead>
            <tbody>
              {perMateri.map((m) => (
                <tr key={m.kunci}>
                  <th scope="row">
                    {m.nomor} {m.judul}
                  </th>
                  <td data-label="Selesai" className="sel-sempit sel-angka">
                    {m.selesai}
                  </td>
                  <td data-label="Persen" className="sel-sempit sel-angka">
                    {m.persen}%
                  </td>
                  <td data-label="Rata-rata baca" className="sel-sempit sel-angka">
                    {m.rata_detik_baca === null ? '—' : formatDurasi(m.rata_detik_baca)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
