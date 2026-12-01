import type { NextRequest } from 'next/server';
import { getOrCreateUser } from '../db/repository.ts';
import { adminAuth } from './firebase-admin';

export async function authenticateRequest(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateUser(
      decoded.uid,
      decoded.email ?? `${decoded.uid}@users.ilhamgpt.local`,
      decoded.name ?? null,
      decoded.picture ?? null
    );
    return { decoded, dbUser };
  } catch (error) {
    console.error('Failed to verify Firebase ID token:', error);
    return null;
  }
}
