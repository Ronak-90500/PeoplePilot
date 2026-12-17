import PolicyDocument from '../../models/PolicyDocument.js';

/**
 * Vector store backed by the `chunks` array on PolicyDocument, with an in-process
 * cache and brute-force cosine search. Fine for hundreds of documents; swap this
 * module for MongoDB Atlas Vector Search / pgvector / etc. without touching callers.
 */
let cache = null; // { model, items: [{documentId, title, chunkIndex, text, embedding}] }

export const invalidateVectorCache = () => { cache = null; };

async function load(model) {
  if (cache && cache.model === model) return cache.items;
  const docs = await PolicyDocument.find({ status: 'ready', embeddingModel: model }).select('+chunks title').lean();
  const items = docs.flatMap((d) =>
    d.chunks.map((c) => ({ documentId: d._id, title: d.title, chunkIndex: c.index, text: c.text, embedding: c.embedding }))
  );
  cache = { model, items };
  return items;
}

const dot = (a, b) => {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
};

export async function similaritySearch(queryVector, model, k = 4) {
  const items = await load(model);
  return items
    .map((it) => ({ ...it, score: dot(queryVector, it.embedding) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map(({ embedding, ...rest }) => rest);
}

export async function countIndexedChunks(model) {
  return (await load(model)).length;
}
