let accessToken: string | null = null;

const REFRESH_TOKEN_KEY = "bhini_refresh_token";
const AUTH_CHANGE_EVENT = "bhini-auth-change";

function notifyAuthChange() {
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function setAccessToken(token: string) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function clearAccessToken() {
  accessToken = null;
}

export function setRefreshToken(token: string) {
  if (typeof window !== "undefined") {
    sessionStorage.setItem(REFRESH_TOKEN_KEY, token);
    notifyAuthChange();
  }
}

export function getRefreshToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return sessionStorage.getItem(REFRESH_TOKEN_KEY);
}

export function clearRefreshToken() {
  if (typeof window !== "undefined") {
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    notifyAuthChange();
  }
}

export function subscribeToAuth(listener: () => void) {
  window.addEventListener(AUTH_CHANGE_EVENT, listener);
  return () => window.removeEventListener(AUTH_CHANGE_EVENT, listener);
}

export function clearAuth() {
  clearAccessToken();
  clearRefreshToken();
}
