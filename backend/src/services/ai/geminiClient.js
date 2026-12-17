import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

/** Minimal REST client for the Gemini API. The key stays server-side (header, not URL). */
export async function geminiFetch(pathAndMethod, body, { timeoutMs = 30000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}/${pathAndMethod}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.geminiApiKey },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || `HTTP ${res.status}`;
      console.error('[gemini] error', res.status, msg);
      throw new ApiError(502, `AI service error: ${msg}`);
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new ApiError(504, 'AI service timed out');
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, `AI service unreachable: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}
