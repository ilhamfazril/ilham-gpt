import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'IlhamGPT',
    short_name: 'IlhamGPT',
    description:
      'Asisten AI serbaguna berbahasa Indonesia dengan Panel Canvas interaktif, analisis data CSV/Excel, riset web bersumber, dan AI Coding.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#020612',
    theme_color: '#020612',
    lang: 'id',
    prefer_related_applications: false,
    related_applications: [
      {
        platform: 'webapp',
        url: 'https://ilham-gpt.vercel.app/manifest.webmanifest',
      },
    ],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
