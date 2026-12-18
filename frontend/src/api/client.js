import axios from 'axios';

const TOKEN_KEY = 'hrc_token';
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// All requests go to our own backend; the Gemini key never reaches the browser.
// VITE_API_URL may be given with or without the trailing /api (e.g. https://my-api.onrender.com).
// `npm run dev` always uses /api, which Vite proxies to the backend (see vite.config.js), so there is no CORS locally.
const apiBase = (() => {
  if (import.meta.env.DEV) return '/api';
  const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
})();
const api = axios.create({ baseURL: apiBase, timeout: 90000 });

api.interceptors.request.use((config) => {
  const t = tokenStore.get();
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      tokenStore.clear();
      window.dispatchEvent(new Event('auth:logout'));
    }
    return Promise.reject(err);
  }
);

export const errorMessage = (err, fallback = 'Something went wrong') =>
  err?.response?.data?.message || (err?.code === 'ECONNABORTED' ? 'Request timed out' : err?.message === 'Network Error' ? 'Cannot reach the server. Is the backend running?' : fallback);

export default api;
