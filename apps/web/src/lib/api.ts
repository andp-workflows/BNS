import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

import { plainError } from "./words";
import {
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setRefreshToken,
  clearAuth,
} from "./auth";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

let isRefreshing = false;
let refreshPromise: Promise<string | null> | null = null;

function redirectToLogin() {
  clearAuth();

  if (typeof window !== "undefined" && window.location.pathname !== "/login") {
    // Outside React (no router here): a full reload to /login after an auth
    // failure is intended, so every page state is dropped.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();

  if (!refreshToken) {
    redirectToLogin();
    return null;
  }

  if (isRefreshing && refreshPromise) {
    return refreshPromise;
  }

  isRefreshing = true;

  refreshPromise = axios
    .post(
      `${process.env.NEXT_PUBLIC_API_URL}/auth/refresh`,
      { refreshToken },
      {
        headers: {
          "Content-Type": "application/json",
        },
      },
    )
    .then((response) => {
      const newAccessToken = response.data?.data?.accessToken;
      const newRefreshToken = response.data?.data?.refreshToken;

      if (!newAccessToken || !newRefreshToken) {
        throw new Error("Refresh endpoint did not return both tokens.");
      }

      setAccessToken(newAccessToken);
      setRefreshToken(newRefreshToken);

      return newAccessToken;
    })
    .catch((error) => {
      // TASK-27: only a refused session signs you out. No signal at the market, or a busy server, is not that:
      // the page then says what is wrong and you stay signed in.
      const status = axios.isAxiosError(error) ? error.response?.status : 401;
      if (status === undefined || status === 429 || status >= 500) throw error;
      redirectToLogin();
      return null;
    })
    .finally(() => {
      isRefreshing = false;
      refreshPromise = null;
    });

  return refreshPromise;
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // The JSON default above would turn a file upload into text; the browser writes the right header itself.
  if (config.data instanceof FormData) config.headers.delete("Content-Type");

  return config;
});

api.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    // Every screen shows one of these two; here they become plain words with what to do (TASK-29).
    const data = error.response?.data as { message?: unknown } | undefined;
    error.message = plainError(error.response?.status, data?.message);
    if (data && typeof data === "object" && !(data instanceof Blob)) data.message = error.message;

    // Nobody knows who is signed in now: the frame says so, else an Owner page would say "Not permitted".
    if (originalRequest?.url === "/users/me" && error.response?.status !== 401 && typeof window !== "undefined")
      window.dispatchEvent(new CustomEvent("bhini:who", { detail: error.message }));

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url ?? "";

    // Invalid login credentials should not trigger token refresh.
    if (
      requestUrl.includes("/auth/login") ||
      requestUrl.includes("/auth/refresh")
    ) {
      return Promise.reject(error);
    }

    if (originalRequest._retry) {
      redirectToLogin();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    const newAccessToken = await refreshAccessToken();

    if (!newAccessToken) {
      return Promise.reject(error);
    }

    originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;

    return api(originalRequest);
  },
);

export default api;
