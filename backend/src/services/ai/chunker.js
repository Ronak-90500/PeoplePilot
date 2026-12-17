/**
 * Split text into overlapping chunks along paragraph/sentence boundaries.
 * Sizes are in characters (~4 chars per token): 900 chars ≈ 225 tokens.
 */
// Join the lines of a paragraph. A short line without end punctuation is treated as a
// heading and joined with ": " so it stays attached to the text it introduces.
function joinLines(para) {
  const lines = para.split('\n').map((l) => l.trim().replace(/^\d+(\.\d+)*\.?\s+(?=[A-Z])/, '')).filter(Boolean);
  return lines.reduce((acc, line, i) => {
    if (i === 0) return line;
    const prev = lines[i - 1];
    const isHeading = prev.length < 60 && !/[.!?:,;)\-]$/.test(prev) && /^[A-Z0-9]/.test(prev);
    return acc + (isHeading ? ': ' : ' ') + line;
  }, '');
}

export function chunkText(raw, { chunkSize = 900, overlap = 150 } = {}) {
  const text = raw
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/-\n(?=[a-z])/g, '-') // re-join words split across lines at a hyphen
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!text) return [];

  // Break into sentence-ish units, keeping paragraph breaks as boundaries.
  const units = text
    .split(/\n\s*\n/)
    .map(joinLines)
    .flatMap((para) => para.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || [para])
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (/[.!?:;]$/.test(s) ? s : `${s}.`)); // so standalone lines stay separate sentences

  const chunks = [];
  let current = '';
  for (const unit of units) {
    // A single unit longer than chunkSize gets hard-split.
    if (unit.length > chunkSize) {
      if (current) { chunks.push(current); current = ''; }
      for (let i = 0; i < unit.length; i += chunkSize - overlap) chunks.push(unit.slice(i, i + chunkSize));
      continue;
    }
    if ((current + ' ' + unit).trim().length > chunkSize) {
      chunks.push(current);
      // Carry the tail of the previous chunk forward as overlap (at a word boundary).
      const tail = current.slice(-overlap);
      current = (tail.includes(' ') ? tail.slice(tail.indexOf(' ') + 1) : '') + ' ' + unit;
    } else {
      current = (current + ' ' + unit).trim();
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.map((c) => c.trim()).filter((c) => c.length > 20);
}
