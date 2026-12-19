// Markdown minimale e sicuro (nessun HTML interpretato): ## / ### titoli,
// - elenchi, **grassetto**, [testo](https://link), paragrafi separati da
// riga vuota. Usato per il testo delle pagine campionato (19/12/2026).

function inline(text, keyBase) {
  const out = [];
  const re = /(\*\*([^*]+)\*\*)|(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let last = 0, m, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={keyBase + '-b' + i++}>{m[2]}</strong>);
    else out.push(<a key={keyBase + '-a' + i++} href={m[5]} target="_blank" rel="noopener noreferrer">{m[4]}</a>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function SimpleMarkdown({ text, className }) {
  if (!text) return null;
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/);
  return (
    <div className={className}>
      {blocks.map((b, bi) => {
        const lines = b.split('\n').filter(l => l.trim());
        if (!lines.length) return null;
        if (lines.every(l => /^\s*[-*]\s+/.test(l))) {
          return <ul key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-*]\s+/, ''), `${bi}-${li}`)}</li>)}</ul>;
        }
        const h = lines[0].match(/^(#{2,3})\s+(.*)$/);
        if (h && lines.length === 1) {
          return h[1].length === 2 ? <h3 key={bi}>{inline(h[2], bi)}</h3> : <h4 key={bi}>{inline(h[2], bi)}</h4>;
        }
        return <p key={bi}>{lines.map((l, li) => <span key={li}>{li > 0 && <br />}{inline(l, `${bi}-${li}`)}</span>)}</p>;
      })}
    </div>
  );
}
