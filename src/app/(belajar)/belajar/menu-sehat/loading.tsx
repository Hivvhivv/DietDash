// Tampil langsung saat Menu Sehat diketuk, selama halaman disiapkan di server.
export default function MemuatMenuSehat() {
  return (
    <div className="memuat" role="status">
      <span className="memuat-putar" aria-hidden="true" />
      Memuat Menu Sehat…
    </div>
  );
}
