// Minimal, safe markdown-ish renderer for AI answers: paragraphs, bullet/numbered lists, **bold**.
// Builds React elements; never injects HTML.
const inline = (text, key) =>
  text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={`${key}-${i}`} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong> : part
  );

export default function RichText({ text }) {
  const blocks = [];
  let list = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*(?:[-*•])\s+(.*)$/);
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (!list || list.type !== type) { list = { type, items: [] }; blocks.push(list); }
      list.items.push(inline((bullet || numbered)[bullet ? 1 : 2], i));
      return;
    }
    list = null;
    if (line.trim()) blocks.push({ type: 'p', content: inline(line.replace(/^#+\s*/, ''), i) });
  });
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((b, i) => {
        if (b.type === 'p') return <p key={i}>{b.content}</p>;
        const Tag = b.type;
        return <Tag key={i} className={`space-y-1 pl-5 ${b.type === 'ul' ? 'list-disc' : 'list-decimal'} marker:text-slate-400`}>{b.items.map((it, j) => <li key={j}>{it}</li>)}</Tag>;
      })}
    </div>
  );
}
