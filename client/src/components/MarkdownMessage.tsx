import type { ReactNode } from 'react';

function safeHref(value: string): string | null {
  const href = value.trim();
  if (/^(https?:|mailto:)/i.test(href) || href.startsWith('/') || href.startsWith('#')) return href;
  return null;
}

function inlineMarkdown(text: string): ReactNode[] {
  const token = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`|\[[^\]]+\]\([^)]+\)|<br\s*\/?>)/gi;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = token.exec(text))) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const value = match[0];
    const key = `inline-${match.index}`;
    if (/^<br/i.test(value)) nodes.push(<br key={key} />);
    else if (value.startsWith('**') || value.startsWith('__')) nodes.push(<strong key={key}>{value.slice(2, -2)}</strong>);
    else if (value.startsWith('`')) nodes.push(<code key={key} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em]">{value.slice(1, -1)}</code>);
    else if (value.startsWith('*') || value.startsWith('_')) nodes.push(<em key={key}>{value.slice(1, -1)}</em>);
    else {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(value);
      const href = link && safeHref(link[2]);
      nodes.push(href
        ? <a key={key} href={href} target="_blank" rel="noreferrer" className="text-indigo-700 underline underline-offset-2">{link[1]}</a>
        : value);
    }
    cursor = match.index + value.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

export function MarkdownMessage({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }

    if (i + 1 < lines.length && line.includes('|') && isTableSeparator(lines[i + 1])) {
      const cells = (row: string) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
      const headers = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={`table-${i}`} className="my-3 max-w-full overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-[0.95em]">
            <thead className="bg-slate-50"><tr>{headers.map((cell, index) => <th key={index} className="border-b border-slate-200 px-3 py-2 font-semibold">{inlineMarkdown(cell)}</th>)}</tr></thead>
            <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex} className="odd:bg-white even:bg-slate-50/50">{headers.map((_, colIndex) => <td key={colIndex} className="border-b border-slate-100 px-3 py-2 align-top">{inlineMarkdown(row[colIndex] || '')}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }

    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const className = level <= 2 ? 'mt-3 mb-1 text-base font-semibold text-slate-900' : 'mt-2 mb-1 font-semibold text-slate-900';
      blocks.push(<div key={`heading-${i++}`} role={`heading`} aria-level={level} className={className}>{inlineMarkdown(heading[2])}</div>);
      continue;
    }

    const listMatch = /^\s*(?:([-+*])|(\d+)[.)])\s+/.exec(line);
    if (listMatch) {
      const ordered = Boolean(listMatch[2]);
      const items: ReactNode[] = [];
      while (i < lines.length) {
        const item = /^\s*(?:([-+*])|(\d+)[.)])\s+(.+)$/.exec(lines[i]);
        if (!item || Boolean(item[2]) !== ordered) break;
        items.push(<li key={i}>{inlineMarkdown(item[3])}</li>);
        i += 1;
      }
      const List = ordered ? 'ol' : 'ul';
      blocks.push(<List key={`list-${i}`} className={`my-2 space-y-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>{items}</List>);
      continue;
    }

    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6})\s+/.test(lines[i]) && !/^\s*(?:([-+*])|(\d+)[.)])\s+/.test(lines[i]) && !(i + 1 < lines.length && lines[i].includes('|') && isTableSeparator(lines[i + 1]))) {
      paragraph.push(lines[i++]);
    }
    blocks.push(<p key={`paragraph-${i}`} className="my-2 whitespace-normal">{paragraph.map((part, index) => <span key={index}>{index > 0 && <br />}{inlineMarkdown(part)}</span>)}</p>);
  }
  return <div className="[&_a]:break-words [&_li]:pl-0.5 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0">{blocks}</div>;
}
