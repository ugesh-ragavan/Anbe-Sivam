import { auth } from '../firebase';

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    const token = await currentUser.getIdToken(forceRefresh);
    return token || null;
  } catch {
    return null;
  }
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const buildHeaders = (token: string | null): Headers => {
    const headers = new Headers(init.headers || {});
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  };

  let token = await getFirebaseIdToken(false);
  let res = await fetch(input, {
    ...init,
    headers: buildHeaders(token),
  });

  if (res.status === 401 && auth.currentUser) {
    token = await getFirebaseIdToken(true);
    if (token) {
      res = await fetch(input, {
        ...init,
        headers: buildHeaders(token),
      });
    }
  }

  return res;
}
