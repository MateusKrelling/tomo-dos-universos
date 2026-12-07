import React from 'react';
import { Link2, Unlink, Hash, ArrowUpRight } from 'lucide-react';
import { NoteDetail } from '../types';

interface BacklinksPanelProps {
  note: NoteDetail | null;
  onOpenNote: (universe: string, path: string) => void;
  onLinkMention: (universe: string, sourcePath: string, targetTitle: string) => void;
}

export const BacklinksPanel: React.FC<BacklinksPanelProps> = ({ note, onOpenNote, onLinkMention }) => {
  if (!note) {
    return (
      <aside className="sidebar-right">
        <div className="panel-section">
          <div className="panel-section-title">Conexões</div>
          <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
            Abra uma nota para ver backlinks, menções não linkadas e tags.
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className="sidebar-right">
      <div className="panel-section">
        <div className="panel-section-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Link2 size={13} /> Backlinks
          </span>
          <span className="count-badge">{note.backlinks.length}</span>
        </div>

        {note.backlinks.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
            Nenhuma outra nota cita <strong style={{ color: 'var(--text-secondary)' }}>{note.title}</strong> com{' '}
            <code>[[ ]]</code>.
          </div>
        ) : (
          note.backlinks.map((bl) => (
            <div
              key={bl.sourcePath}
              className="backlink-card"
              onClick={() => onOpenNote(note.universe, bl.sourcePath)}
            >
              <div className="backlink-title">
                <span>{bl.sourceTitle}</span>
                <ArrowUpRight size={13} color="#66708a" />
              </div>
              <div className="backlink-context">{bl.context}</div>
            </div>
          ))
        )}
      </div>

      <div className="panel-section">
        <div className="panel-section-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Unlink size={13} /> Menções não linkadas
          </span>
          <span className="count-badge">{note.unlinkedMentions.length}</span>
        </div>

        {note.unlinkedMentions.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Nenhuma menção solta encontrada.</div>
        ) : (
          note.unlinkedMentions.map((m) => (
            <div key={m.sourcePath} className="backlink-card" onClick={() => onOpenNote(note.universe, m.sourcePath)}>
              <div className="backlink-title">
                <span>{m.sourceTitle}</span>
                <ArrowUpRight size={13} color="#66708a" />
              </div>
              <div className="backlink-context">{m.context}</div>
              <button
                type="button"
                className="link-mention-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onLinkMention(note.universe, m.sourcePath, note.title);
                }}
              >
                Converter em [[{note.title}]]
              </button>
            </div>
          ))
        )}
      </div>

      <div className="panel-section">
        <div className="panel-section-title">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Hash size={13} /> Tags
          </span>
          <span className="count-badge">{note.tags.length}</span>
        </div>
        {note.tags.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Sem tags.</div>
        ) : (
          <div className="tag-list">
            {note.tags.map((t) => (
              <span key={t} className="tag-pill">
                #{t}
              </span>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
