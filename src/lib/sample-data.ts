import { parseCsvText } from './data-analyzer';
import type { DatasetAnalysis } from './types';

export const SAMPLE_NUSANTARA_CSV = [
  'bulan,wilayah,kategori,pendapatan_juta,transaksi,kepuasan_pelanggan',
  '2026-01,DKI Jakarta,Elektronik,485,1240,4.7',
  '2026-01,Jawa Barat,Fashion,310,1890,4.6',
  '2026-01,Jawa Timur,Kuliner & FMCG,295,2450,4.8',
  '2026-02,DKI Jakarta,Elektronik,520,1310,4.8',
  '2026-02,Jawa Barat,Fashion,345,2040,4.7',
  '2026-02,Bali & Nusa Tenggara,Pariwisata & Kriya,260,980,4.9',
  '2026-03,Sumatera Utara,Agribisnis,330,1150,4.5',
  '2026-03,Sulawesi Selatan,Kuliner & FMCG,240,1420,4.6',
  '2026-03,DKI Jakarta,Perangkat Lunak,610,890,4.9',
  '2026-04,Jawa Tengah,Kriya & Tekstil,280,1670,4.7',
  '2026-04,Kalimantan Timur,Energi & Logistik,415,620,4.6',
  '2026-04,Jawa Timur,Elektronik,390,1190,4.7',
].join('\n');

export function getSampleNusantaraDataset(): DatasetAnalysis {
  return parseCsvText('performa_niaga_nusantara_2026.csv', SAMPLE_NUSANTARA_CSV);
}
