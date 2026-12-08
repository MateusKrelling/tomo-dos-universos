import React, { useEffect, useRef, useState } from 'react';
import { X, Edit3, Columns, BookOpen, Check, Loader2, FileText, Table, ImagePlus } from 'lucide-react';
import { NoteDetail, NoteSummary, OpenTab, PaneState, ViewMode } from '../types';
import { MarkdownEditor, MarkdownEditorHandle } from './MarkdownEditor';
import { WikiPreview } from './WikiPreview';
import { api } from '../api';

interface EditorPaneProps {
  pane: PaneState;
  isFocused: boolean;
  activeNote: NoteDetail | null;
  universeNotes: NoteSummary[];
  onFocusPane: () => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onChangeViewMode: (tabId: string, mode: ViewMode) => void;
  onSaveContent: (universe: string, path: string, content: string) => Promise<void>;
  onClickWikilink: (universe: string, target: string) => void;
}

function buildMarkdownTable(cols: number, rows: number): string {
  const header = `| ${Array.from({ length: cols }, (_, i) => `Coluna ${i + 1}`).join(' | ')} |`;
  const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
  const bodyRows = Array.from({ length: rows }, () => `| ${Array.from({ length: cols }, () => ' ').join(' | ')} |`);
  return `\n${header}\n${sep}\n${bodyRows.join('\n')}\n`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  pane,
  isFocused,
  activeNote,
  universeNotes,
  onFocusPane,
  onSelectTab,
  onCloseTab,
  onChangeViewMode,
  onSaveContent,
  onClickWikilink,
}) => {
  const activeTab: OpenTab | undefined = pane.tabs.find((t) => t.id === pane.activeTabId);
  const [draft, setDraft] = useState<string>('');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const loadedKeyRef = useRef<string>('');
  const editorRef = useRef<MarkdownEditorHandle>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!activeNote) {
      setDraft('');
      loadedKeyRef.current = '';
      setSaveState('idle');
      return;
    }
    const key = `${activeNote.universe}::${activeNote.path}`;
    if (loadedKeyRef.current !== key) {
      loadedKeyRef.current = key;
      setDraft(activeNote.content);
      setSaveState('idle');
    } else if (saveState !== 'saving' && activeNote.content !== draft) {
      setDraft(activeNote.content);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNote?.universe, activeNote?.path, activeNote?.updatedAt]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleEditorChange = (nextVal: string) => {
    setDraft(nextVal);
    if (!activeTab) return;
    setSaveState('saving');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const { universe, path } = activeTab;
    timerRef.current = window.setTimeout(async () => {
      try {
        await onSaveContent(universe, path, nextVal);
        setSaveState('saved');
      } catch {
        setSaveState('idle');
      }
    }, 600);
  };

  const handleUploadImage = async (file: File) => {
    if (!activeTab) return;
    const base64 = await fileToBase64(file);
    const res = await api.uploadAsset(activeTab.universe, file.name, base64);
    const alt = file.name.replace(/\.[^.]+$/, '');
    editorRef.current?.insertAtCursor(`\n![${alt}](${res.path})\n`);
  };

  const handleInsertTable = (cols: number, rows: number) => {
    editorRef.current?.insertAtCursor(buildMarkdownTable(cols, rows));
    setTableMenuOpen(false);
  };

  // Strip frontmatter locally for instant live preview while typing in split mode
  const liveBody = React.useMemo(() => {
    if (draft.startsWith('---\n') || draft.startsWith('---\r\n')) {
      const end = draft.indexOf('\n---', 3);
      if (end !== -1) {
        return draft.slice(end + 4).replace(/^\r?\n/, '');
      }
    }
    return draft;
  }, [draft]);

  return (
    <section className={`pane ${isFocused ? 'focused' : ''}`} onMouseDown={onFocusPane}>
      <div className="tab-bar">
        {pane.tabs.map((tab) => {
          const isActive = tab.id === pane.activeTabId;
          return (
            <div
              key={tab.id}
              className={`tab-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelectTab(tab.id)}
              title={`${tab.universe} / ${tab.path}`}
            >
              <FileText size={13} color={isActive ? '#8b7cf6' : '#66708a'} />
              <span className="tab-title">{tab.title}</span>
              <button
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                aria-label="Fechar aba"
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {!activeTab || !activeNote ? (
        <div className="empty-state">
          <FileText size={36} strokeWidth={1.4} />
          <h3>Nenhuma nota aberta neste painel</h3>
          <p>
            Selecione um arquivo no explorador à esquerda, pressione <span className="kbd">Ctrl+K</span> para buscar, ou
            crie uma nova nota.
          </p>
        </div>
      ) : (
        <>
          <div className="pane-toolbar">
            <div className="breadcrumb" title={`${activeTab.universe}/${activeTab.path}`}>
              <span>{activeTab.universe}</span>
              <span>/</span>
              <span style={{ color: 'var(--text-secondary)' }}>{activeTab.path}</span>
            </div>

            <div className="pane-toolbar-right">
              {(activeTab.viewMode === 'edit' || activeTab.viewMode === 'split') && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, position: 'relative' }}>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setTableMenuOpen((v) => !v)}
                    title="Inserir tabela Markdown"
                  >
                    <Table size={14} /> Tabela
                  </button>

                  {tableMenuOpen && (
                    <div className="table-popover" onMouseLeave={() => setTableMenuOpen(false)}>
                      <div className="table-popover-title">Inserir tabela</div>
                      {[
                        [2, 2],
                        [3, 3],
                        [4, 4],
                        [3, 5],
                      ].map(([c, r]) => (
                        <button
                          key={`${c}x${r}`}
                          type="button"
                          className="context-menu-item"
                          onClick={() => handleInsertTable(c, r)}
                        >
                          {c} colunas × {r} linhas
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => imageInputRef.current?.click()}
                    title="Inserir imagem (ou cole com Ctrl+V)"
                  >
                    <ImagePlus size={14} /> Imagem
                  </button>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadImage(file);
                      e.target.value = '';
                    }}
                  />
                </div>
              )}

              <span className={`save-badge ${saveState}`}>
                {saveState === 'saving' && (
                  <>
                    <Loader2 size={12} /> Salvando...
                  </>
                )}
                {saveState === 'saved' && (
                  <>
                    <Check size={12} /> Salvo
                  </>
                )}
              </span>

              <div className="mode-group">
                <button
                  className={`mode-btn ${activeTab.viewMode === 'edit' ? 'active' : ''}`}
                  onClick={() => onChangeViewMode(activeTab.id, 'edit')}
                  title="Modo Edição"
                >
                  <Edit3 size={13} /> Edição
                </button>
                <button
                  className={`mode-btn ${activeTab.viewMode === 'split' ? 'active' : ''}`}
                  onClick={() => onChangeViewMode(activeTab.id, 'split')}
                  title="Lado a Lado"
                >
                  <Columns size={13} /> Lado a Lado
                </button>
                <button
                  className={`mode-btn ${activeTab.viewMode === 'read' ? 'active' : ''}`}
                  onClick={() => onChangeViewMode(activeTab.id, 'read')}
                  title="Modo Leitura (Wiki)"
                >
                  <BookOpen size={13} /> Leitura
                </button>
              </div>
            </div>
          </div>

          <div className="pane-body">
            {(activeTab.viewMode === 'edit' || activeTab.viewMode === 'split') && (
              <MarkdownEditor
                ref={editorRef}
                value={draft}
                notes={universeNotes}
                onChange={handleEditorChange}
                onClickWikilink={(target) => onClickWikilink(activeTab.universe, target)}
                onUploadImage={handleUploadImage}
              />
            )}

            {activeTab.viewMode === 'split' && <div className="split-divider" />}

            {(activeTab.viewMode === 'read' || activeTab.viewMode === 'split') && (
              <WikiPreview
                universe={activeTab.universe}
                title={activeNote.title}
                body={liveBody}
                frontmatter={activeNote.frontmatter}
                tags={activeNote.tags}
                notes={universeNotes}
                onClickWikilink={(target) => onClickWikilink(activeTab.universe, target)}
              />
            )}
          </div>
        </>
      )}
    </section>
  );
};
