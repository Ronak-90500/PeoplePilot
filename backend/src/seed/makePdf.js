import fs from 'node:fs';
import PDFDocument from 'pdfkit';

export function writePolicyPdf(policy, outPath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 60, info: { Title: policy.title, Author: 'Acme Corp HR' } });
    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);
    doc.fontSize(20).font('Helvetica-Bold').text(`Acme Corp ${policy.title}`, { align: 'left' });
    doc.moveDown(0.3).fontSize(10).font('Helvetica').fillColor('#555').text('Effective 1 January 2026 · Owner: Human Resources');
    doc.fillColor('#000').moveDown();
    for (const [heading, body] of policy.sections) {
      doc.fontSize(13).font('Helvetica-Bold').text(heading);
      doc.moveDown(0.3).fontSize(11).font('Helvetica').text(body, { align: 'justify' });
      doc.moveDown();
    }
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}
