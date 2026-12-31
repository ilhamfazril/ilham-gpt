import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { PwaProvider } from '@/components/PwaProvider';
import {
  extractGoogleVerificationCode,
  resolvePublicSiteUrl,
} from '@/lib/site-url';
import './globals.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
  themeColor: '#020612',
};

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-heading',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-code',
  display: 'swap',
});

const appUrl = resolvePublicSiteUrl();
const googleVerification =
  extractGoogleVerificationCode() ?? 'CqvVeN5z9r74LNAy2gJu8OOkAVFk7_ZyNdrIgx14gck';
const siteTitle = 'IlhamGPT – Platform AI & Analisis Data Canggih Indonesia';
const siteDescription =
  'Platform kecerdasan buatan berbahasa Indonesia yang menguasai bahasa daerah Nusantara dan global, dilengkapi analisis data interaktif dan riset web real-time.';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: siteTitle,
    template: '%s | IlhamGPT',
  },
  description: siteDescription,
  applicationName: 'IlhamGPT',
  keywords: [
    'IlhamGPT',
    'AI Indonesia',
    'Kecerdasan Buatan Indonesia',
    'Analisis Data AI',
    'AI Bahasa Daerah Nusantara',
    'Visualisasi Data CSV Excel',
  ],
  alternates: {
    canonical: '/',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'IlhamGPT',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-48x48.png', type: 'image/png', sizes: '48x48' },
      { url: '/favicon-96x96.png', type: 'image/png', sizes: '96x96' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    siteName: 'IlhamGPT',
    title: siteTitle,
    description: siteDescription,
    url: '/',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'IlhamGPT – Platform AI & Analisis Data Indonesia',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteTitle,
    description: siteDescription,
    images: ['/og-image.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: googleVerification
    ? { google: googleVerification }
    : undefined,
};

const jsonLdData = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'IlhamGPT',
  url: appUrl,
  image: `${appUrl}/icon-512.png`,
  softwareVersion: '1.0',
  datePublished: '2026-12-06',
  author: {
    '@type': 'Person',
    name: 'Ilham Fazril',
    url: 'https://www.ilhamfazril.my.id/',
  },
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'All',
  inLanguage: ['id', 'en', 'jv', 'su'],
  description: siteDescription,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'IDR',
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('ilhamgpt-theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

const splashInitScript = `
(function() {
  try {
    var params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return;
    var nav = performance.getEntriesByType ? performance.getEntriesByType('navigation') : [];
    var isReload = nav.length > 0 && nav[0] && nav[0].type === 'reload';
    if (isReload) return;
    var forceSplash = params.get('splash') === '1';
    var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    var alreadyShown = sessionStorage.getItem('ilhamgpt_splash_shown_v1') === '1';
    if (forceSplash || (standalone && !alreadyShown)) {
      document.documentElement.dataset.splashBoot = '1';
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link
          rel="preload"
          as="image"
          href="/assets/aistudio/1798639399114_56fcf9cb.jpg"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: splashInitScript }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-[#1a73e8]/20 selection:text-[#1a73e8] dark:selection:bg-[#8ab4f8]/20 dark:selection:text-[#8ab4f8]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdData) }}
        />
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
