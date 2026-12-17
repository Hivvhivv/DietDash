// Format tanggal/waktu untuk tampilan (zona Asia/Jakarta).
const ZONA = 'Asia/Jakarta';

export function formatTanggal(d: Date | null | undefined): string {
  return d ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA }) : '—';
}

export function formatWaktu(d: Date | null | undefined): string {
  return d
    ? d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: ZONA })
    : '—';
}

// Untuk tabel yang sempit: tahun dihilangkan bila tahun ini (mis. "16 Des, 17.11").
export function formatWaktuSingkat(d: Date | null | undefined): string {
  if (!d) return '—';
  const tahun = (x: Date) => x.toLocaleDateString('id-ID', { year: 'numeric', timeZone: ZONA });
  return tahun(d) === tahun(new Date())
    ? d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: ZONA })
    : formatWaktu(d);
}

export function formatDurasi(detik: number): string {
  if (detik < 60) return `${detik} dtk`;
  const m = Math.round(detik / 60);
  return m < 60 ? `${m} mnt` : `${Math.floor(m / 60)} j ${m % 60} mnt`;
}
