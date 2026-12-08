import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Columns2,
  FilePlus,
  FolderPlus,
  Maximize2,
  Minimize2,
  Network,
  PanelLeft,
  PanelRight,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { api } from './api';
import {
  NoteDetail,
  NoteSummary,
  OpenTab,
  PaneState,
  TemplateInfo,
  TreeNode,
  UniverseSummary,
  ViewMode,
} from './types';
import { FileTree } from './components/FileTree';
import { EditorPane } from './components/EditorPane';
import { BacklinksPanel } from './components/BacklinksPanel';
import { SearchModal } from './components/SearchModal';
import { GraphView } from './components/GraphView';
import { NewNoteModal } from './components/NewNoteModal';
import { ImportModal } from './components/ImportModal';

const makeTabId = (universe: string, path: string) => `${universe}::${path}`;

export default function App() {
  const [universes, setUniverses] = useState<UniverseSummary[]>([]);
  const [currentUniverse, setCurrentUniverse] = useState<string>('');
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [universeNotes, setUniverseNotes] = useState<NoteSummary[]>([]);
  const [templates, setTemplates] = useState<TemplateInfo[]>([]);

  // Cache of loaded notes keyed by `${universe}::${path}`
  const [noteCache, setNoteCache] = useState<Record<string, NoteDetail>>({});

  // Split View & Multi-tab state
  const [splitEnabled, setSplitEnabled] = useState<boolean>(false);
  const [focusedPane, setFocusedPane] = useState<'left' | 'right'>('left');
  const [panes, setPanes] = useState<{ left: PaneState; right: PaneState }>({
    left: { id: 'left', tabs: [], activeTabId: null },
    right: { id: 'right', tabs: [], activeTabId: null },
  });

  // UI toggles
  const [showLeftSidebar, setShowLeftSidebar] = useState<boolean>(true);
  const [showRightSidebar, setShowRightSidebar] = useState<boolean>(true);
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [graphOpen, setGraphOpen] = useState<boolean>(false);
  const [newNoteModal, setNewNoteModal] = useState<{ open: boolean; folder: string }>({
    open: false,
    folder: '',
  });
  const [importOpen, setImportOpen] = useState<boolean>(false);

  const loadUniverseData = useCallback(async (universe: string) => {
    if (!universe) return;
    const [nextTree, nextNotes] = await Promise.all([api.getTree(universe), api.getNotes(universe)]);
    setTree(nextTree);
    setUniverseNotes(nextNotes);
  }, []);

  const refreshUniverses = useCallback(async (selectName?: string) => {
    const list = await api.listUniverses();
    setUniverses(list);
    if (selectName) {
      setCurrentUniverse(selectName);
    } else if (!currentUniverse && list.length > 0) {
      setCurrentUniverse(list[0].name);
    }
  }, [currentUniverse]);

  // Initial load
  useEffect(() => {
    void api.getTemplates().then(setTemplates);
    void refreshUniverses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load tree & notes when universe changes
  useEffect(() => {
    if (currentUniverse) {
      void loadUniverseData(currentUniverse);
    }
  }, [currentUniverse, loadUniverseData]);

  // Live filesystem sync via SSE (chokidar)
  useEffect(() => {
    const es = new EventSource('/api/events');
    es.addEventListener('vault-change', () => {
      void refreshUniverses();
      if (currentUniverse) {
        void loadUniverseData(currentUniverse);
      }
    });
    return () => es.close();
  }, [currentUniverse, loadUniverseData, refreshUniverses]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setSplitEnabled((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const fetchNoteIntoCache = useCallback(async (universe: string, path: string): Promise<NoteDetail> => {
    const detail = await api.readNote(universe, path);
    const id = makeTabId(universe, path);
    setNoteCache((prev) => ({ ...prev, [id]: detail }));
    return detail;
  }, []);

  const openNoteInPane = useCallback(
    async (
      universe: string,
      path: string,
      targetPaneId: 'left' | 'right' = focusedPane,
      forceNewTab = true,
      initialMode: ViewMode = 'edit',
    ) => {
      const detail = await fetchNoteIntoCache(universe, path);
      const tabId = makeTabId(universe, path);

      if (universe !== currentUniverse) {
        setCurrentUniverse(universe);
      }

      setPanes((prev) => {
        const pane = prev[targetPaneId];
        const exists = pane.tabs.some((t) => t.id === tabId);
        let nextTabs: OpenTab[];
        if (exists) {
          nextTabs = pane.tabs;
        } else if (!forceNewTab && pane.activeTabId) {
          nextTabs = pane.tabs.map((t) =>
            t.id === pane.activeTabId
              ? { id: tabId, universe, path, title: detail.title, viewMode: t.viewMode }
              : t,
          );
        } else {
          nextTabs = [...pane.tabs, { id: tabId, universe, path, title: detail.title, viewMode: initialMode }];
        }
        return {
          ...prev,
          [targetPaneId]: { ...pane, tabs: nextTabs, activeTabId: tabId },
        };
      });
      setFocusedPane(targetPaneId);
    },
    [currentUniverse, fetchNoteIntoCache, focusedPane],
  );

  const handleCloseTab = (paneId: 'left' | 'right', tabId: string) => {
    setPanes((prev) => {
      const pane = prev[paneId];
      const idx = pane.tabs.findIndex((t) => t.id === tabId);
      const nextTabs = pane.tabs.filter((t) => t.id !== tabId);
      let nextActive = pane.activeTabId;
      if (pane.activeTabId === tabId) {
        nextActive = nextTabs[Math.max(0, idx - 1)]?.id ?? null;
      }
      return {
        ...prev,
        [paneId]: { ...pane, tabs: nextTabs, activeTabId: nextActive },
      };
    });
  };

  const handleChangeViewMode = (paneId: 'left' | 'right', tabId: string, mode: ViewMode) => {
    setPanes((prev) => {
      const pane = prev[paneId];
      return {
        ...prev,
        [paneId]: {
          ...pane,
          tabs: pane.tabs.map((t) => (t.id === tabId ? { ...t, viewMode: mode } : t)),
        },
      };
    });
  };

  const handleSaveContent = useCallback(
    async (universe: string, path: string, content: string) => {
      const updated = await api.saveNote(universe, path, content);
      const id = makeTabId(universe, path);
      setNoteCache((prev) => ({ ...prev, [id]: updated }));
      if (universe === currentUniverse) {
        void loadUniverseData(universe);
      }
    },
    [currentUniverse, loadUniverseData],
  );

  const handleClickWikilink = useCallback(
    async (universe: string, target: string) => {
      const resolved = await api.resolveLink(universe, target, true);
      if (resolved.created) {
        await loadUniverseData(universe);
      }
      await openNoteInPane(universe, resolved.path, focusedPane, true, resolved.created ? 'edit' : 'read');
    },
    [focusedPane, loadUniverseData, openNoteInPane],
  );

  const handleCreateUniverse = async () => {
    const name = window.prompt('Nome do novo Universo / Tomo:');
    if (!name || !name.trim()) return;
    await api.createUniverse(name.trim());
    await refreshUniverses(name.trim());
  };

  const handleCreateNote = async (title: string, folder: string, templateId: string) => {
    if (!currentUniverse) return;
    const relPath = folder ? `${folder}/${title}.md` : `${title}.md`;
    await api.createNoteFromTemplate(currentUniverse, relPath, templateId, title);
    setNewNoteModal({ open: false, folder: '' });
    await loadUniverseData(currentUniverse);
    await refreshUniverses();
    await openNoteInPane(currentUniverse, relPath, focusedPane, true, 'edit');
  };

  const handleCreateFolder = async (parentFolder: string) => {
    if (!currentUniverse) return;
    const name = window.prompt('Nome da nova pasta:');
    if (!name || !name.trim()) return;
    const relPath = parentFolder ? `${parentFolder}/${name.trim()}` : name.trim();
    await api.createFolder(currentUniverse, relPath);
    await loadUniverseData(currentUniverse);
  };

  const handleRenameItem = async (node: TreeNode) => {
    if (!currentUniverse) return;
    const nextPath = window.prompt('Novo caminho / nome (relativo ao universo):', node.path);
    if (!nextPath || !nextPath.trim() || nextPath.trim() === node.path) return;
    const cleanNext = node.type === 'file' && !nextPath.trim().endsWith('.md') ? `${nextPath.trim()}.md` : nextPath.trim();
    await api.renameOrMove(currentUniverse, node.path, cleanNext);
    await loadUniverseData(currentUniverse);

    // Update any open tabs referencing the renamed path
    const oldId = makeTabId(currentUniverse, node.path);
    const newId = makeTabId(currentUniverse, cleanNext);
    const newTitle = cleanNext.split('/').pop()?.replace(/\.md$/i, '') ?? cleanNext;
    setPanes((prev) => {
      const updatePane = (p: PaneState): PaneState => ({
        ...p,
        activeTabId: p.activeTabId === oldId ? newId : p.activeTabId,
        tabs: p.tabs.map((t) => (t.id === oldId ? { ...t, id: newId, path: cleanNext, title: newTitle } : t)),
      });
      return { left: updatePane(prev.left), right: updatePane(prev.right) };
    });
    if (node.type === 'file') {
      void fetchNoteIntoCache(currentUniverse, cleanNext);
    }
  };

  const handleMoveItem = async (fromPath: string, targetFolder: string) => {
    if (!currentUniverse) return;
    const baseName = fromPath.split('/').pop() ?? fromPath;
    const toPath = targetFolder ? `${targetFolder}/${baseName}` : baseName;
    if (fromPath === toPath) return;
    await api.renameOrMove(currentUniverse, fromPath, toPath);
    await loadUniverseData(currentUniverse);
  };

  const handleDuplicateFile = async (relPath: string) => {
    if (!currentUniverse) return;
    const res = await api.duplicateFile(currentUniverse, relPath);
    await loadUniverseData(currentUniverse);
    await openNoteInPane(currentUniverse, res.path, focusedPane, true, 'edit');
  };

  const handleDeleteItem = async (node: TreeNode) => {
    if (!currentUniverse) return;
    const ok = window.confirm(`Excluir "${node.path}" permanentemente do disco?`);
    if (!ok) return;
    await api.deleteItem(currentUniverse, node.path);
    await loadUniverseData(currentUniverse);
    await refreshUniverses();

    const deletedId = makeTabId(currentUniverse, node.path);
    handleCloseTab('left', deletedId);
    handleCloseTab('right', deletedId);
  };

  const handleLinkMention = async (universe: string, sourcePath: string, targetTitle: string) => {
    await api.linkMention(universe, sourcePath, targetTitle);
    const activeTabId = panes[focusedPane].activeTabId;
    if (activeTabId && noteCache[activeTabId]) {
      const n = noteCache[activeTabId];
      await fetchNoteIntoCache(n.universe, n.path);
    }
    // Also refresh source note if cached
    const sourceId = makeTabId(universe, sourcePath);
    if (noteCache[sourceId]) {
      await fetchNoteIntoCache(universe, sourcePath);
    }
  };

  const activePaneState = panes[focusedPane];
  const focusedNote = activePaneState.activeTabId ? noteCache[activePaneState.activeTabId] ?? null : null;
  const leftNote = panes.left.activeTabId ? noteCache[panes.left.activeTabId] ?? null : null;
  const rightNote = panes.right.activeTabId ? noteCache[panes.right.activeTabId] ?? null : null;

  const selectedTreePath = useMemo(() => {
    if (!focusedNote || focusedNote.universe !== currentUniverse) return null;
    return focusedNote.path;
  }, [focusedNote, currentUniverse]);

  const effectiveLeftVisible = !focusMode && showLeftSidebar;
  const effectiveRightVisible = !focusMode && showRightSidebar;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <BookMarked size={16} className="brand-icon" />
            <span>Tomo dos Universos</span>
          </div>

          <select
            className="universe-select"
            value={currentUniverse}
            onChange={(e) => setCurrentUniverse(e.target.value)}
            aria-label="Selecionar Universo"
          >
            {universes.map((u) => (
              <option key={u.name} value={u.name}>
                {u.name} ({u.noteCount})
              </option>
            ))}
          </select>

          <button className="icon-btn" onClick={handleCreateUniverse} title="Criar novo Universo">
            <Plus size={14} /> Universo
          </button>
        </div>

        <div className="topbar-center">
          <button className="search-trigger" onClick={() => setSearchOpen(true)}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Search size={14} /> Buscar notas, tags...
            </span>
            <span className="kbd">Ctrl+K</span>
          </button>
        </div>

        <div className="topbar-right">
          <button
            className={`icon-btn ${graphOpen ? 'active' : ''}`}
            onClick={() => setGraphOpen((v) => !v)}
            title="Abrir Grafo Interativo do Universo"
          >
            <Network size={15} /> Grafo
          </button>

          <button
            className={`icon-btn ${splitEnabled ? 'active' : ''}`}
            onClick={() => setSplitEnabled((v) => !v)}
            title="Tela Dividida (Ctrl+\)"
          >
            <Columns2 size={15} /> Split
          </button>

          <button
            className={`icon-btn ${focusMode ? 'active' : ''}`}
            onClick={() => setFocusMode((v) => !v)}
            title="Modo Foco (Ctrl+Shift+F)"
          >
            {focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />} Foco
          </button>

          <button
            className={`icon-btn ${effectiveLeftVisible ? 'active' : ''}`}
            onClick={() => {
              setFocusMode(false);
              setShowLeftSidebar((v) => !v);
            }}
            title="Alternar Explorador"
          >
            <PanelLeft size={15} />
          </button>

          <button
            className={`icon-btn ${effectiveRightVisible ? 'active' : ''}`}
            onClick={() => {
              setFocusMode(false);
              setShowRightSidebar((v) => !v);
            }}
            title="Alternar Painel de Backlinks"
          >
            <PanelRight size={15} />
          </button>
        </div>
      </header>

      <main className="workspace">
        {effectiveLeftVisible && (
          <aside className="sidebar-left">
            <div className="sidebar-header">
              <span>Explorador</span>
              <div className="sidebar-actions">
                <button
                  className="icon-btn"
                  style={{ padding: 4 }}
                  onClick={() => setNewNoteModal({ open: true, folder: '' })}
                  title="Nova nota (com templates)"
                >
                  <FilePlus size={15} />
                </button>
                <button
                  className="icon-btn"
                  style={{ padding: 4 }}
                  onClick={() => setImportOpen(true)}
                  title="Upload / Importar arquivos existentes"
                >
                  <Upload size={15} />
                </button>
                <button
                  className="icon-btn"
                  style={{ padding: 4 }}
                  onClick={() => void handleCreateFolder('')}
                  title="Nova pasta"
                >
                  <FolderPlus size={15} />
                </button>
              </div>
            </div>

            <FileTree
              tree={tree}
              selectedPath={selectedTreePath}
              onSelectFile={(p) => void openNoteInPane(currentUniverse, p, focusedPane, true, 'edit')}
              onRequestNewNote={(folder) => setNewNoteModal({ open: true, folder })}
              onRequestNewFolder={(folder) => void handleCreateFolder(folder)}
              onRenameItem={(node) => void handleRenameItem(node)}
              onDuplicateFile={(p) => void handleDuplicateFile(p)}
              onDeleteItem={(node) => void handleDeleteItem(node)}
              onMoveItem={(from, folder) => void handleMoveItem(from, folder)}
            />
          </aside>
        )}

        <div className="panes-container">
          <EditorPane
            pane={panes.left}
            isFocused={focusedPane === 'left'}
            activeNote={leftNote}
            universeNotes={universeNotes}
            onFocusPane={() => setFocusedPane('left')}
            onSelectTab={(tabId) => {
              setPanes((prev) => ({ ...prev, left: { ...prev.left, activeTabId: tabId } }));
              const tab = panes.left.tabs.find((t) => t.id === tabId);
              if (tab) void fetchNoteIntoCache(tab.universe, tab.path);
            }}
            onCloseTab={(tabId) => handleCloseTab('left', tabId)}
            onChangeViewMode={(tabId, mode) => handleChangeViewMode('left', tabId, mode)}
            onSaveContent={handleSaveContent}
            onClickWikilink={(u, target) => void handleClickWikilink(u, target)}
          />

          {splitEnabled && (
            <EditorPane
              pane={panes.right}
              isFocused={focusedPane === 'right'}
              activeNote={rightNote}
              universeNotes={universeNotes}
              onFocusPane={() => setFocusedPane('right')}
              onSelectTab={(tabId) => {
                setPanes((prev) => ({ ...prev, right: { ...prev.right, activeTabId: tabId } }));
                const tab = panes.right.tabs.find((t) => t.id === tabId);
                if (tab) void fetchNoteIntoCache(tab.universe, tab.path);
              }}
              onCloseTab={(tabId) => handleCloseTab('right', tabId)}
              onChangeViewMode={(tabId, mode) => handleChangeViewMode('right', tabId, mode)}
              onSaveContent={handleSaveContent}
              onClickWikilink={(u, target) => void handleClickWikilink(u, target)}
            />
          )}
        </div>

        {effectiveRightVisible && (
          <BacklinksPanel
            note={focusedNote}
            onOpenNote={(u, p) => void openNoteInPane(u, p, focusedPane, true, 'read')}
            onLinkMention={(u, src, title) => void handleLinkMention(u, src, title)}
          />
        )}
      </main>

      <SearchModal
        open={searchOpen}
        currentUniverse={currentUniverse}
        onClose={() => setSearchOpen(false)}
        onSelectResult={(u, p, inNewTab) => void openNoteInPane(u, p, focusedPane, inNewTab, 'edit')}
      />

      <NewNoteModal
        open={newNoteModal.open}
        templates={templates}
        initialFolder={newNoteModal.folder}
        onClose={() => setNewNoteModal({ open: false, folder: '' })}
        onCreate={(title, folder, tplId) => void handleCreateNote(title, folder, tplId)}
      />

      <ImportModal
        open={importOpen}
        templates={templates}
        onClose={() => setImportOpen(false)}
        onImport={async (payload) => {
          if (!currentUniverse) return;
          const res = await api.importFiles(currentUniverse, payload);
          await loadUniverseData(currentUniverse);
          await refreshUniverses();
          if (res.imported.length > 0) {
            await openNoteInPane(currentUniverse, res.imported[0], focusedPane, true, 'edit');
          }
        }}
      />

      {graphOpen && currentUniverse && (
        <GraphView
          universe={currentUniverse}
          onClose={() => setGraphOpen(false)}
          onOpenNote={(p) => void openNoteInPane(currentUniverse, p, focusedPane, true, 'read')}
          onCreateGhostNote={(title) => void handleClickWikilink(currentUniverse, title)}
        />
      )}
    </div>
  );
}
