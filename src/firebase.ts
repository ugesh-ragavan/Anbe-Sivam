import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

interface RuntimeFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

declare global {
  interface Window {
    __ANBESIVAM_FIREBASE_CONFIG__?: RuntimeFirebaseConfig;
  }
}

const runtimeConfig =
  (typeof window !== 'undefined' ? window.__ANBESIVAM_FIREBASE_CONFIG__ : undefined) || {};

const envApiKey =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_FIREBASE_API_KEY) ||
  '';

const resolvedApiKey = (runtimeConfig.apiKey || envApiKey || '').trim();
export const isFirebaseApiKeyConfigured = Boolean(resolvedApiKey);

export const FIRESTORE_DATABASE_ID =
  runtimeConfig.firestoreDatabaseId ||
  'ai-studio-anbesivam-22fda578-7a5f-4554-af6c-a878f75bc3dd';

export const FIREBASE_PROJECT_ID = runtimeConfig.projectId || 'anbesivam-9fc48';

const firebaseConfig = {
  apiKey: resolvedApiKey || 'MISSING_FIREBASE_API_KEY',
  authDomain: runtimeConfig.authDomain || 'anbesivam-9fc48.firebaseapp.com',
  projectId: FIREBASE_PROJECT_ID,
  storageBucket: runtimeConfig.storageBucket || 'anbesivam-9fc48.firebasestorage.app',
  messagingSenderId: runtimeConfig.messagingSenderId || '208808822517',
  appId: runtimeConfig.appId || '1:208808822517:web:79917e7e67761be85127bc',
  measurementId: runtimeConfig.measurementId || 'G-R5DNKPCQ3Y',
};

const app = initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(app, FIRESTORE_DATABASE_ID);

if (typeof window !== 'undefined' && isFirebaseApiKeyConfigured) {
  void isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(app);
      }
    })
    .catch(() => undefined);
}

let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
}
export const auth = authInstance;

export async function ensureLocalAuthPersistence(): Promise<void> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // Fallback to initialized IndexedDB/local persistence if browser restricts localStorage
  }
}

export const googleProvider = new GoogleAuthProvider();

export const googleSwitchProvider = new GoogleAuthProvider();
googleSwitchProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (isFirebaseApiKeyConfigured) {
  void testConnection();
}
