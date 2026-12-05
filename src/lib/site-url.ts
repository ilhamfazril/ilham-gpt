const PLACEHOLDER_VALUES = new Set(['', 'MY_APP_URL', 'undefined', 'null']);

function normalizeBaseUrl(rawValue: string): string | null {
  const trimmed = rawValue.trim().replace(/\/+$/, '');
  if (PLACEHOLDER_VALUES.has(trimmed)) return null;

  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.startsWith('localhost') || trimmed.startsWith('127.0.0.1')
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    return parsed.origin;
  } catch {
    return null;
  }
}

export function resolvePublicSiteUrl(
  env: Record<string, string | undefined> = process.env
): string {
  const explicitCandidates = [
    env.APP_URL,
    env.NEXT_PUBLIC_SITE_URL,
    env.SITE_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_URL,
  ];

  for (const candidate of explicitCandidates) {
    if (!candidate) continue;
    const normalized = normalizeBaseUrl(candidate);
    if (normalized) return normalized;
  }

  return 'http://localhost:3000';
}

export function extractGoogleVerificationCode(
  rawValue: string | undefined = process.env.GOOGLE_SITE_VERIFICATION
): string | null {
  if (!rawValue) return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  // Support users who paste either the raw verification token OR the full <meta ... content="..."> tag
  const metaContentMatch = trimmed.match(/content=["']([^"']+)["']/i);
  if (metaContentMatch?.[1]) {
    const extracted = metaContentMatch[1].trim();
    return extracted || null;
  }

  return trimmed;
}
