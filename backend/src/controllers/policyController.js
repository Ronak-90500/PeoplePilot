import fs from 'node:fs';
import { z } from 'zod';
import PolicyDocument from '../models/PolicyDocument.js';
import { processPolicyDocument } from '../services/policyIngestion.js';
import { invalidateVectorCache } from '../services/ai/vectorStore.js';
import { uploadPath } from '../middleware/upload.js';
import { ApiError, asyncHandler } from '../utils/ApiError.js';
import { logActivity } from '../utils/activity.js';

const metaSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().max(500).optional().default(''),
});

export const uploadPolicy = asyncHandler(async (req, res) => {
  const parsed = metaSchema.safeParse(req.body);
  if (!parsed.success) {
    fs.unlink(req.file.path, () => {});
    throw ApiError.badRequest(parsed.error.issues[0].message);
  }
  const doc = await PolicyDocument.create({
    ...parsed.data,
    fileName: req.file.originalname.replace(/[^\w.\- ()]/g, '_').slice(0, 200),
    storedName: req.file.filename,
    fileSize: req.file.size,
    uploadedBy: req.user._id,
  });
  // Process synchronously so the response tells HR whether it worked.
  const processed = await processPolicyDocument(doc._id);
  await logActivity(req.user._id, 'policy.uploaded', `${req.user.name} uploaded policy "${doc.title}"`);
  res.status(201).json({ policy: processed });
});

export const listPolicies = asyncHandler(async (_req, res) => {
  const items = await PolicyDocument.find().sort({ createdAt: -1 }).populate('uploadedBy', 'name');
  res.json({ items });
});

export const getPolicyChunks = asyncHandler(async (req, res) => {
  const doc = await PolicyDocument.findById(req.params.id).select('+chunks');
  if (!doc) throw ApiError.notFound('Policy not found');
  res.json({ title: doc.title, chunks: doc.chunks.map((c) => ({ index: c.index, text: c.text })) });
});

export const downloadPolicy = asyncHandler(async (req, res) => {
  const doc = await PolicyDocument.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Policy not found');
  const p = uploadPath(doc.storedName);
  if (!fs.existsSync(p)) throw ApiError.notFound('File is missing on the server');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.fileName.replace(/"/g, '')}"`);
  fs.createReadStream(p).pipe(res);
});

export const reprocessPolicy = asyncHandler(async (req, res) => {
  const doc = await PolicyDocument.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Policy not found');
  const processed = await processPolicyDocument(doc._id);
  res.json({ policy: processed });
});

export const deletePolicy = asyncHandler(async (req, res) => {
  const doc = await PolicyDocument.findById(req.params.id);
  if (!doc) throw ApiError.notFound('Policy not found');
  await doc.deleteOne();
  fs.unlink(uploadPath(doc.storedName), () => {});
  invalidateVectorCache();
  await logActivity(req.user._id, 'policy.deleted', `${req.user.name} deleted policy "${doc.title}"`);
  res.json({ message: 'Policy deleted' });
});
