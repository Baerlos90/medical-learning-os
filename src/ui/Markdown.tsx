import { useMemo, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { TextArea } from './fields';

/** Markdown → HTML sanificato (nessuno script, link esterni in nuova scheda). */
let hooked = false;
export function renderMarkdown(src: string): string {
  if (!hooked) {
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.tagName === 'A') {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    });
    hooked = true;
  }
  const html = marked.parse(src, { async: false, gfm: true, breaks: true }) as string;
  return DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'iframe', 'form', 'input'], FORBID_ATTR: ['style'] });
}

export function MarkdownView({ text }: { text: string }) {
  const html = useMemo(() => renderMarkdown(text), [text]);
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Campo con modalità Anteprima (default se c'è testo) e Scrivi. Tocca l'anteprima per modificare. */
export function MarkdownField({
  value,
  onCommit,
  placeholder,
  rows = 4,
  label,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  rows?: number;
  label: string;
}) {
  const [editing, setEditing] = useState(!value.trim());
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
        <span className="label" style={{ margin: 0 }}>{label}</span>
        <div className="seg">
          <button className={editing ? 'on' : ''} onClick={() => setEditing(true)}>Scrivi</button>
          <button className={!editing ? 'on' : ''} onClick={() => setEditing(false)} disabled={!value.trim()}>
            Anteprima
          </button>
        </div>
      </div>
      {editing ? (
        <>
          <TextArea value={value} rows={rows} placeholder={placeholder} ariaLabel={label} onCommit={onCommit} />
          <div className="faint" style={{ marginTop: 4 }}>Markdown: **grassetto**, *corsivo*, - elenchi, [link](https://…), ## titoli</div>
        </>
      ) : (
        <div className="md-box" role="button" tabIndex={0} title="Tocca per modificare" onClick={(e) => !(e.target as HTMLElement).closest('a') && setEditing(true)} onKeyDown={(e) => e.key === 'Enter' && setEditing(true)}>
          <MarkdownView text={value} />
        </div>
      )}
    </div>
  );
}
