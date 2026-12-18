'use client';

import axios from 'axios';
import { tokenStorage } from '@/infrastructure/auth/tokenStorage';
import { resolveBaseUrl } from '@/infrastructure/api/apiBaseUrl';
import { useDemoModeStore } from '@/infrastructure/stores/demoModeStore';
import { DemoModeBlockedError, demoBlockMessage, maskDemoResponse } from '@/infrastructure/api/demoMask';
import { toast } from '@/infrastructure/stores/toastStore';
import { salePausePrompt } from '@/infrastructure/stores/salePauseStore';

export const axiosInstance = axios.create({
  baseURL: resolveBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosInstance.interceptors.request.use((config) => {
  // FEATURE_2612_05 D4 · D9: demo mode sends reads only (login and refresh pass) — see demoMask.ts.
  if (useDemoModeStore.getState().enabled) {
    const demoBlock = demoBlockMessage(config.method, config.url, config.responseType);
    if (demoBlock !== null) {
      toast.error(demoBlock);
      throw new DemoModeBlockedError(demoBlock);
    }
  }
  const token = tokenStorage.getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let queue: Array<(token: string | null) => void> = [];

const flushQueue = (token: string | null) => {
  queue.forEach((cb) => cb(token));
  queue = [];
};

function clearAndRedirect() {
  tokenStorage.removeToken();
  tokenStorage.removeRefreshToken();
  window.location.href = '/login';
}

axiosInstance.interceptors.response.use(
  // FEATURE_2612_05 D5~D7 · D13~D20: demo mode masks success bodies only.
  (r) => {
    // FEATURE_2612_13 / D66: a human save that raised a product stock lists the options still paused.
    const paused = r.data?.pausedOptions;
    if (Array.isArray(paused) && paused.length > 0) salePausePrompt.show(paused);
    if (!useDemoModeStore.getState().enabled) return r;
    return { ...r, data: maskDemoResponse(r.data, r.config.url) };
  },
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || original._retry) return Promise.reject(error);

    const refreshToken = tokenStorage.getRefreshToken();
    if (!refreshToken) {
      clearAndRedirect();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      // While a refresh is in flight, queue this request and retry once a new token lands.
      return new Promise((resolve, reject) => {
        queue.push((token) => {
          if (!token) return reject(error);
          original.headers.Authorization = `Bearer ${token}`;
          original._retry = true;
          resolve(axiosInstance(original));
        });
      });
    }

    isRefreshing = true;
    original._retry = true;
    try {
      // Use a plain axios call (no interceptors) to avoid an infinite refresh loop.
      const res = await axios.post(
        `${axiosInstance.defaults.baseURL}/api/auth/refresh`,
        { refreshToken }
      );
      const newToken = res.data.data.token;
      tokenStorage.setToken(newToken);
      tokenStorage.setRefreshToken(res.data.data.refreshToken);
      flushQueue(newToken);
      original.headers.Authorization = `Bearer ${newToken}`;
      return axiosInstance(original);
    } catch (e) {
      flushQueue(null);
      clearAndRedirect();
      return Promise.reject(e);
    } finally {
      isRefreshing = false;
    }
  }
);
