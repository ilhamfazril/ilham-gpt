export interface EcosystemProject {
  id: string;
  name: string;
  url: string;
  subtitle: string;
  logo: string;
  logoBgClass: string;
}

export interface EcosystemPanelState {
  open: boolean;
  scrollTop: number;
  lastProjectId: string | null;
}

export const CURRENT_ECOSYSTEM_ID = 'ilhamgpt';
export const ECOSYSTEM_STORAGE_KEY = 'ilham_ecosystem_state_v1';

export const ECOSYSTEM_PROJECTS: readonly EcosystemProject[] = [
  {
    id: 'ilhamgpt',
    name: 'IlhamGPT',
    url: 'https://ilham-gpt.vercel.app',
    subtitle: 'Asisten AI',
    logo: '/assets/ecosystem/ilhamgpt.jpg',
    logoBgClass: 'bg-[#040712]',
  },
  {
    id: 'ilhamportofolio',
    name: 'IlhamPortofolio',
    url: 'https://ilhamfazril.my.id',
    subtitle: 'Portofolio & Profil',
    logo: '/assets/ecosystem/ilhamportofolio.jpg',
    logoBgClass: 'bg-[#090d16]',
  },
  {
    id: 'ilhamboost',
    name: 'IlhamBoost',
    url: 'https://ilhamboost.vercel.app',
    subtitle: 'Visibilitas & SEO',
    logo: '/assets/ecosystem/ilhamboost.jpg',
    logoBgClass: 'bg-white',
  },
  {
    id: 'ilhamdirectory',
    name: 'IlhamDirectory',
    url: 'https://ilhamdirectory.my.id',
    subtitle: 'Indeks & Arsip Data',
    logo: '/assets/ecosystem/ilhamdirectory.jpg',
    logoBgClass: 'bg-white',
  },
  {
    id: 'ilhamgames',
    name: 'IlhamGames',
    url: 'https://ilhamgames.vercel.app',
    subtitle: 'Platform Game Instan',
    logo: '/assets/ecosystem/ilhamgames.jpg',
    logoBgClass: 'bg-[#0a0a0c]',
  },
  {
    id: 'ilhamnasa',
    name: 'IlhamNASA',
    url: 'https://ilhamnasa.vercel.app',
    subtitle: 'Sains & Eksplorasi',
    logo: '/assets/ecosystem/ilhamnasa.jpg',
    logoBgClass: 'bg-[#020203]',
  },
  {
    id: 'ilhammovie',
    name: 'IlhamMovie',
    url: 'https://ilhammovie.vercel.app',
    subtitle: 'Cinema & Streaming',
    logo: '/assets/ecosystem/ilhammovie.jpg',
    logoBgClass: 'bg-[#09090d]',
  },
  {
    id: 'ilhambooks',
    name: 'IlhamBooks',
    url: 'https://ilhambooks.vercel.app',
    subtitle: 'Perpustakaan Buku',
    logo: '/assets/ecosystem/ilhambooks.jpg',
    logoBgClass: 'bg-[#010101]',
  },
  {
    id: 'ilhamresep',
    name: 'IlhamResep',
    url: 'https://ilhamresep.vercel.app',
    subtitle: 'Resep & Kuliner',
    logo: '/assets/ecosystem/ilhamresep.jpg',
    logoBgClass: 'bg-[#fbfaf6]',
  },
  {
    id: 'ilhammuseum',
    name: 'IlhamMuseum',
    url: 'https://ilhammuseum.vercel.app',
    subtitle: 'Museum & Galeri',
    logo: '/assets/ecosystem/ilhammuseum.jpg',
    logoBgClass: 'bg-[#0f0f0f]',
  },
] as const;

export function readEcosystemState(storage?: Pick<Storage, 'getItem'>): EcosystemPanelState {
  const fallback: EcosystemPanelState = { open: false, scrollTop: 0, lastProjectId: null };
  const target = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
  if (!target) return fallback;
  try {
    const raw = target.getItem(ECOSYSTEM_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<EcosystemPanelState>;
    return {
      open: Boolean(parsed.open),
      scrollTop:
        typeof parsed.scrollTop === 'number' && Number.isFinite(parsed.scrollTop) && parsed.scrollTop >= 0
          ? parsed.scrollTop
          : 0,
      lastProjectId: typeof parsed.lastProjectId === 'string' ? parsed.lastProjectId : null,
    };
  } catch {
    return fallback;
  }
}

export function writeEcosystemState(
  state: EcosystemPanelState,
  storage?: Pick<Storage, 'setItem'>
): void {
  const target = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
  if (!target) return;
  try {
    target.setItem(
      ECOSYSTEM_STORAGE_KEY,
      JSON.stringify({
        open: Boolean(state.open),
        scrollTop: Math.max(0, Math.round(state.scrollTop || 0)),
        lastProjectId: state.lastProjectId ?? null,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearEcosystemState(storage?: Pick<Storage, 'removeItem'>): void {
  const target = storage ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : undefined);
  if (!target) return;
  try {
    target.removeItem(ECOSYSTEM_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
