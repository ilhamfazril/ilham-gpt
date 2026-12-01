import { IlhamWorkspace } from '@/components/IlhamWorkspace';

export default function HomePage() {
  return (
    <>
      {/* Semantic SSR landmark for search engine indexing without visual clutter */}
      <span className="sr-only">
        IlhamGPT – Platform AI Berbahasa Indonesia, Bahasa Daerah Nusantara &amp; Analisis Data
        Interaktif
      </span>
      <IlhamWorkspace />
    </>
  );
}
