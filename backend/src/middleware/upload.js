import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const uploadDir = path.resolve(env.uploadDir);
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  // Never trust the client filename on disk: use a random name.
  filename: (_req, _file, cb) => cb(null, `${crypto.randomUUID()}.pdf`),
});

export const pdfUpload = multer({
  storage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const okMime = file.mimetype === 'application/pdf';
    const okExt = path.extname(file.originalname).toLowerCase() === '.pdf';
    if (!okMime || !okExt) return cb(ApiError.badRequest('Only PDF files are allowed'));
    cb(null, true);
  },
}).single('file');

/** After multer: verify the file really is a PDF via its magic bytes. */
export const verifyPdfMagic = (req, _res, next) => {
  if (!req.file) return next(ApiError.badRequest('A PDF file is required (field name "file")'));
  const fd = fs.openSync(req.file.path, 'r');
  const buf = Buffer.alloc(5);
  fs.readSync(fd, buf, 0, 5, 0);
  fs.closeSync(fd);
  if (buf.toString('latin1') !== '%PDF-') {
    fs.unlink(req.file.path, () => {});
    return next(ApiError.badRequest('Uploaded file is not a valid PDF'));
  }
  next();
};

export const uploadPath = (storedName) => path.join(uploadDir, path.basename(storedName));
