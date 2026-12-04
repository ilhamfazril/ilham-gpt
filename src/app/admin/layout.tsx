import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Panel Admin',
  description: 'Panel kontrol administrator IlhamGPT untuk memantau perangkat dan akun pengguna.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
