import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

let cachedAuth: Auth | null = null;
let cachedProvider: GoogleAuthProvider | null = null;

export function getFirebaseClient(): {
  auth: Auth;
  googleAuthProvider: GoogleAuthProvider;
} | null {
  if (typeof window === 'undefined') return null;

  try {
    if (!cachedAuth) {
      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      cachedAuth = getAuth(app);
    }
    if (!cachedProvider) {
      cachedProvider = new GoogleAuthProvider();
      cachedProvider.setCustomParameters({ prompt: 'select_account' });
    }
    return { auth: cachedAuth, googleAuthProvider: cachedProvider };
  } catch {
    return null;
  }
}
