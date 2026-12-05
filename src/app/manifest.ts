import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'IlhamGPT – Platform AI & Analisis Data Indonesia',
    short_name: 'IlhamGPT',
    description:
      'Asisten AI serbaguna berbahasa Indonesia dengan Panel Canvas interaktif, analisis data CSV/Excel, riset web bersumber, dan AI Coding.',
    start_url: '/',
    display: 'standalone',
    background_color: '#131314',
    theme_color: '#1a73e8',
    lang: 'id',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
