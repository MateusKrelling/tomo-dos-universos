import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { NoteSummary } from '../types';

interface WikiPreviewProps {
  universe: string;
  title: string;
  body: string;
  frontmatter: Record<string, unknown>;
  tags: string[];
  notes: NoteSummary[];
  onClickWikilink: (target: string) => void;
}

function preprocessWikilinks(md: string): string {
  // Convert [[Target]] and [[Target|Alias]] into special markdown links handled by custom <a> renderer
  return md.replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_match, target: string, alias?: string) => {
    const cleanTarget = target.trim();
    const label = (alias ?? cleanTarget).trim();
    return `[${label}](wikilink://${encodeURIComponent(cleanTarget)})`;
  });
}

function renderInfoboxValue(
  value: unknown,
  existingTitles: Set<string>,
  onClickWikilink: (target: string) => void,
): React.ReactNode {
  if (Array.isArray(value)) {
    return (
      <div className="tag-list">
        {value.map((item, idx) => (
          <span key={idx} className="tag-pill">
            {String(item)}
          </span>
        ))}
      </div>
    );
  }
  const str = String(value ?? '');
  const wlMatch = str.match(/^\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]$/);
  if (wlMatch) {
    const target = wlMatch[1].trim();
    const label = (wlMatch[2] ?? target).trim();
    const exists = existingTitles.has(target.toLowerCase());
    return (
      <button
        type="button"
        className={`wikilink-btn ${exists ? 'exists' : 'missing'}`}
        onClick={() => onClickWikilink(target)}
        title={exists ? `Abrir ${target}` : `Criar nota "${target}"`}
      >
        {label}
      </button>
    );
  }
  return str;
}

export const WikiPreview: React.FC<WikiPreviewProps> = ({
  universe,
  title,
  body,
  frontmatter,
  tags,
  notes,
  onClickWikilink,
}) => {
  const existingTitles = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      set.add(n.title.toLowerCase());
      set.add(n.path.replace(/\.md$/i, '').toLowerCase());
    }
    return set;
  }, [notes]);

  const processedBody = useMemo(() => preprocessWikilinks(body), [body]);

  const frontmatterEntries = useMemo(
    () =>
      Object.entries(frontmatter).filter(
        ([k, v]) => k !== 'tipo' && v !== undefined && v !== null && String(v).trim() !== '',
      ),
    [frontmatter],
  );

  const hasMetadata = Object.keys(frontmatter).length > 0;
  const noteType = typeof frontmatter.tipo === 'string' ? frontmatter.tipo : 'Registro';

  return (
    <div className="wiki-scroll">
      <div className="wiki-layout">
        <article className="wiki-article">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            urlTransform={(url) => url}
            components={{
              a: ({ href, children }) => {
                if (href && href.startsWith('wikilink://')) {
                  const target = decodeURIComponent(href.slice('wikilink://'.length));
                  const exists = existingTitles.has(target.toLowerCase());
                  return (
                    <button
                      type="button"
                      className={`wikilink-btn ${exists ? 'exists' : 'missing'}`}
                      onClick={() => onClickWikilink(target)}
                      title={exists ? `Abrir "${target}"` : `Nota não existe — clique para criar "${target}"`}
                    >
                      {children}
                    </button>
                  );
                }
                return (
                  <a href={href} target="_blank" rel="noreferrer" style={{ color: 'var(--link-exists)' }}>
                    {children}
                  </a>
                );
              },
              img: ({ src, alt }) => {
                const rawSrc = src ?? '';
                const isExternal =
                  rawSrc.startsWith('http://') ||
                  rawSrc.startsWith('https://') ||
                  rawSrc.startsWith('data:') ||
                  rawSrc.startsWith('/api/');
                const resolvedSrc = isExternal
                  ? rawSrc
                  : `/api/universes/${encodeURIComponent(universe)}/asset?path=${encodeURIComponent(rawSrc)}`;
                return <img src={resolvedSrc} alt={alt ?? ''} loading="lazy" />;
              },
            }}
          >
            {processedBody}
          </ReactMarkdown>
        </article>

        {hasMetadata && (
          <aside className="wiki-infobox">
            <div className="infobox-header">
              <div className="infobox-type">{noteType}</div>
              <div className="infobox-title">{title}</div>
            </div>
            <div className="infobox-rows">
              {frontmatterEntries.map(([key, val]) => (
                <div key={key} className="infobox-row">
                  <div className="infobox-key">{key}</div>
                  <div className="infobox-val">{renderInfoboxValue(val, existingTitles, onClickWikilink)}</div>
                </div>
              ))}
              {tags.length > 0 && !frontmatter.tags && (
                <div className="infobox-row">
                  <div className="infobox-key">tags</div>
                  <div className="tag-list">
                    {tags.map((t) => (
                      <span key={t} className="tag-pill">
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
