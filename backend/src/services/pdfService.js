import fs from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Extract plain text from a PDF using Mozilla pdf.js.
 * Line breaks are rebuilt from text-item positions; a larger vertical gap becomes a paragraph break.
 */
export async function extractPdfText(filePath) {
  const data = new Uint8Array(await fs.readFile(filePath));
  const pdf = await getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  const pages = [];
  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const { items } = await page.getTextContent();
      let out = '';
      let lastY = null;
      let lastH = 12;
      const ensure = (nl) => { if (out && !out.endsWith(nl)) out = out.replace(/\n*$/, nl); };
      for (const it of items) {
        if (!('str' in it)) continue;
        const y = it.transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 1) {
          ensure(Math.abs(y - lastY) > lastH * 1.5 ? '\n\n' : '\n');
        }
        out += it.str;
        if (it.hasEOL) ensure('\n');
        lastY = y;
        if (it.height) lastH = it.height;
      }
      pages.push(out.trim());
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }
  return { text: pages.join('\n\n'), pageCount: pdf.numPages };
}
