import PolicyDocument from '../models/PolicyDocument.js';
import { extractPdfText } from './pdfService.js';
import { chunkText } from './ai/chunker.js';
import { getEmbedder } from './ai/embeddings.js';
import { invalidateVectorCache } from './ai/vectorStore.js';
import { uploadPath } from '../middleware/upload.js';

const embedInput = (title, text) => `${title}\n${text}`;

/** Extract → chunk → embed → store. Marks the document ready or failed. */
export async function processPolicyDocument(docId) {
  const doc = await PolicyDocument.findById(docId);
  if (!doc) return null;
  try {
    doc.status = 'processing';
    doc.error = '';
    await doc.save();

    const { text, pageCount } = await extractPdfText(uploadPath(doc.storedName));
    const pieces = chunkText(text);
    if (!pieces.length) throw new Error('No extractable text found in PDF (scanned/image-only PDFs are not supported)');

    const embedder = getEmbedder();
    const vectors = await embedder.embedDocuments(pieces.map((p) => embedInput(doc.title, p)));

    doc.chunks = pieces.map((t, i) => ({ index: i, text: t, embedding: vectors[i] }));
    doc.chunkCount = pieces.length;
    doc.pageCount = pageCount;
    doc.embeddingModel = embedder.name;
    doc.status = 'ready';
    await doc.save();
  } catch (err) {
    console.error(`[ingest] ${doc.fileName} failed:`, err.message);
    doc.status = 'failed';
    doc.error = err.message.slice(0, 500);
    await doc.save();
  } finally {
    invalidateVectorCache();
  }
  return doc;
}

/**
 * Re-embed stored chunks of any document whose vectors came from a different
 * embedder (e.g. after adding a GEMINI_API_KEY). Runs at startup.
 */
export async function reembedStaleDocuments() {
  const embedder = getEmbedder();
  const stale = await PolicyDocument.find({ status: 'ready', embeddingModel: { $ne: embedder.name } }).select('+chunks');
  for (const doc of stale) {
    try {
      const vectors = await embedder.embedDocuments(doc.chunks.map((c) => embedInput(doc.title, c.text)));
      doc.chunks.forEach((c, i) => { c.embedding = vectors[i]; });
      doc.embeddingModel = embedder.name;
      doc.markModified('chunks');
      await doc.save();
      console.log(`[ingest] re-embedded "${doc.title}" with ${embedder.name}`);
    } catch (err) {
      console.error(`[ingest] re-embed of "${doc.title}" failed:`, err.message);
    }
  }
  invalidateVectorCache();
}
