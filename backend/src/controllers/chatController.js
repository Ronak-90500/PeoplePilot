import { z } from 'zod';
import ChatMessage from '../models/ChatMessage.js';
import { answerQuestion } from '../services/ai/rag.js';
import { getEmbedder } from '../services/ai/embeddings.js';
import { countIndexedChunks } from '../services/ai/vectorStore.js';
import { isDemoMode, env } from '../config/env.js';
import { asyncHandler } from '../utils/ApiError.js';

export const chatSchema = z.object({ message: z.string().trim().min(2, 'Please enter a question').max(2000, 'Question is too long') });

export const ask = asyncHandler(async (req, res) => {
  const recent = await ChatMessage.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(3).lean();
  const result = await answerQuestion(req.body.message, recent.reverse());
  const saved = await ChatMessage.create({ userId: req.user._id, question: req.body.message, ...result });
  res.status(201).json({ message: saved });
});

export const history = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const items = await ChatMessage.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(limit);
  res.json({ items: items.reverse() });
});

export const clearHistory = asyncHandler(async (req, res) => {
  await ChatMessage.deleteMany({ userId: req.user._id });
  res.json({ message: 'Chat history cleared' });
});

export const status = asyncHandler(async (req, res) => {
  const embedder = getEmbedder();
  const indexedChunks = await countIndexedChunks(embedder.name);
  // AI provider/model details are configuration info: only HR admins see them.
  if (req.user.role !== 'hr') return res.json({ indexedChunks });
  res.json({
    mode: isDemoMode() ? 'demo' : 'gemini',
    model: isDemoMode() ? null : env.geminiModel,
    embeddingModel: embedder.name,
    indexedChunks,
  });
});
