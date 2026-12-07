import React, { useEffect, useRef, useState } from 'react';
import { Search, Globe, Folder, X } from 'lucide-react';
import { api } from '../api';
import { SearchResultItem } from '../types';

interface SearchModalProps {
  open: boolean;
  currentUniverse: string;
  onClose: () => void;
  onSelectResult: (universe: string, path: string, openInNewTab: boolean) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  currentUniverse,
  onClose,
  onSelectResult,
}) => {
  const [query, setQuery] = useState('');
  const [allUniverses, setAllUniverses] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.search(query, allUniverses ? undefined : currentUniverse);
        if (!cancelled) {
          setResults(res);
          setSelectedIdx(0);
        }
      } catch {
        if (!cancelled) setResults([]);
      }
    }, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query, allUniverses, currentUniverse]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIdx]) {
      e.preventDefault();
      const item = results[selectedIdx];
      onSelectResult(item.universe, item.path, e.ctrlKey || e.metaKey || e.shiftKey);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="search-input-wrap">
          <Search size={18} color="#8b7cf6" />
          <input
            ref={inputRef}
            className="search-input"
            placeholder="Buscar por título, conteúdo, pasta ou #tag..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className={`icon-btn ${allUniverses ? 'active' : ''}`}
            onClick={() => setAllUniverses((v) => !v)}
            title="Alternar entre universo atual e todos os universos"
          >
            <Globe size={14} />
            {allUniverses ? 'Todos' : currentUniverse}
          </button>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="search-results">
          {results.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              Nenhum resultado encontrado.
            </div>
          ) : (
            results.map((item, idx) => (
              <div
                key={`${item.universe}::${item.path}`}
                className={`search-result-item ${idx === selectedIdx ? 'active' : ''}`}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={(e) => {
                  onSelectResult(item.universe, item.path, e.ctrlKey || e.metaKey || e.shiftKey);
                  onClose();
                }}
              >
                <div className="search-result-top">
                  <span className="search-result-title">{item.title}</span>
                  <span className="search-result-meta" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Folder size={12} />
                    {allUniverses ? `${item.universe} / ` : ''}
                    {item.folder || 'Raiz'}
                  </span>
                </div>
                {item.snippet && <div className="search-result-snippet">{item.snippet}</div>}
                {item.tags.length > 0 && (
                  <div className="tag-list" style={{ marginTop: 2 }}>
                    {item.tags.slice(0, 5).map((t) => (
                      <span key={t} className="tag-pill">
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div
          style={{
            padding: '8px 14px',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 11.5,
            color: 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>
            <span className="kbd">Enter</span> abrir no painel ativo &nbsp;·&nbsp; <span className="kbd">Shift+Enter</span>{' '}
            nova aba
          </span>
          <span>
            <span className="kbd">Esc</span> fechar
          </span>
        </div>
      </div>
    </div>
  );
};
