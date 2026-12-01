import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'consent select_account',
  include_granted_scopes: 'true',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;
let tokenIssuedAt = 0;

const TOKEN_MAX_AGE_MS = 50 * 60 * 1000;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void,
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      const tokenValid =
        cachedAccessToken && Date.now() - tokenIssuedAt < TOKEN_MAX_AGE_MS;
      if (tokenValid && cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        tokenIssuedAt = 0;
        if (onAuthFailure) onAuthFailure(user);
      }
    } else {
      cachedAccessToken = null;
      tokenIssuedAt = 0;
      if (onAuthFailure) onAuthFailure(null);
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'No se pudo obtener el permiso de lectura de Gmail. Marca la casilla de Gmail al iniciar sesión.',
      );
    }
    cachedAccessToken = credential.accessToken;
    tokenIssuedAt = Date.now();
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const firebaseErr = err as { code?: string; message?: string };
    switch (firebaseErr.code) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        throw new Error(
          'Cerraste la ventana de Google antes de terminar. Intenta conectarte de nuevo.',
        );
      case 'auth/popup-blocked':
        throw new Error(
          'Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes e intenta de nuevo.',
        );
      case 'auth/unauthorized-domain':
        throw new Error(
          'Este dominio aún no está autorizado en Firebase Auth para iniciar sesión con Google.',
        );
      case 'auth/network-request-failed':
        throw new Error(
          'Hubo un problema de conexión al abrir Google. Revisa tu internet e intenta nuevamente.',
        );
      default:
        throw new Error(
          firebaseErr.message || 'No se pudo completar la conexión con Google.',
        );
    }
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  if (cachedAccessToken && Date.now() - tokenIssuedAt >= TOKEN_MAX_AGE_MS) {
    cachedAccessToken = null;
    tokenIssuedAt = 0;
  }
  return cachedAccessToken;
};

export const clearCachedToken = () => {
  cachedAccessToken = null;
  tokenIssuedAt = 0;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  tokenIssuedAt = 0;
};
