import { env, isDemoMode } from '../../config/env.js';
import { geminiFetch } from './geminiClient.js';

/**
 * Embedding providers share one interface: { name, embedDocuments(texts), embedQuery(text) }.
 * Vectors are L2-normalised so cosine similarity == dot product.
 */

export const normalize = (v) => {
  const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / n);
};

// ---------- Gemini embeddings ----------
const GEMINI_DIM = 768;
const geminiProvider = {
  get name() { return `gemini:${env.geminiEmbeddingModel}:${GEMINI_DIM}`; },
  async embed(texts, taskType) {
    const model = `models/${env.geminiEmbeddingModel}`;
    const out = [];
    for (let i = 0; i < texts.length; i += 100) {
      const batch = texts.slice(i, i + 100);
      const data = await geminiFetch(`${model}:batchEmbedContents`, {
        requests: batch.map((text) => ({ model, content: { parts: [{ text }] }, taskType, outputDimensionality: GEMINI_DIM })),
      });
      out.push(...data.embeddings.map((e) => normalize(e.values)));
    }
    return out;
  },
  embedDocuments(texts) { return this.embed(texts, 'RETRIEVAL_DOCUMENT'); },
  async embedQuery(text) { return (await this.embed([text], 'RETRIEVAL_QUERY'))[0]; },
};

// ---------- Local (demo-mode) embeddings ----------
// Feature hashing over stemmed unigrams + bigrams. No network, deterministic.
const LOCAL_DIM = 1024;
const STOP = new Set('a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those i you he she we they my your our their me us them do does did can could will would shall should may might must have has had not no so than then there here what which who whom how when where why all any each about into over under up down out off per via also such'.split(' '));
const SYNONYMS = { wfh: 'remote', telework: 'remote', home: 'remote', vacation: 'earn', holiday: 'holiday', pto: 'leav', ill: 'sick', illness: 'sick', unwell: 'sick', mother: 'matern', pregnancy: 'matern', pregnant: 'matern', father: 'patern', leaves: 'leav', many: 'number', entitled: 'entitl', entitlement: 'entitl', pay: 'salari', salary: 'salari', compensation: 'salari', days: 'day' };

// Tiny suffix-stripping stemmer: good enough to match leave/leaves, apply/applying, policy/policies.
export const stem = (w) => {
  if (w.length <= 3 || /^\d+$/.test(w)) return w;
  const s = w
    .replace(/i(es|ed)$/, 'y')
    .replace(/(ization|ational|fulness|iveness|ments?|ness|ings?|edly|ed|ly|es|s|ity|ive|en)$/, '')
    .replace(/(.)\1$/, '$1')
    .replace(/e$/, '');
  return s.length >= 3 ? s : w;
};

export function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter((w) => !STOP.has(w) && w.length > 1)
    .map((w) => SYNONYMS[w] || stem(w));
}

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

function localEmbed(text) {
  const v = new Array(LOCAL_DIM).fill(0);
  const toks = tokenize(text);
  const add = (feat, w) => { const h = hash(feat); v[h % LOCAL_DIM] += (h & 0x80000000 ? 1 : -1) * w; };
  const tf = {};
  toks.forEach((t) => { tf[t] = (tf[t] || 0) + 1; });
  // Sub-linear TF so repeated words don't dominate.
  Object.entries(tf).forEach(([t, c]) => add(t, 1 + Math.log(c)));
  for (let i = 0; i < toks.length - 1; i++) add(`${toks[i]}_${toks[i + 1]}`, 0.5);
  return normalize(v);
}

const localProvider = {
  name: `local-hash-v1:${LOCAL_DIM}`,
  async embedDocuments(texts) { return texts.map(localEmbed); },
  async embedQuery(text) { return localEmbed(text); },
};

export const getEmbedder = () => (isDemoMode() ? localProvider : geminiProvider);
