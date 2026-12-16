import KerangkaResponden from '@/components/belajar/KerangkaResponden';
import KerangkaPublik from '@/components/KerangkaPublik';
import { respondenSaatIni } from '@/lib/responden';

// Privasi & Ketentuan tetap publik; responden yang sudah masuk melihatnya di kerangka responden (navbar + menu bawah).
export default async function LayoutPublik({ children }: { children: React.ReactNode }) {
  const a = await respondenSaatIni();
  return a?.r.token_disimpan_pada ? <KerangkaResponden>{children}</KerangkaResponden> : <KerangkaPublik>{children}</KerangkaPublik>;
}
