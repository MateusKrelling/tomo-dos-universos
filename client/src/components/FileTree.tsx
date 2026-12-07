import React, { useState, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  FileText,
  Folder,
  FolderOpen,
  MoreHorizontal,
  FilePlus,
  FolderPlus,
  Pencil,
  Copy,
  Trash2,
} from 'lucide-react';
import { TreeNode } from '../types';

interface FileTreeProps {
  tree: TreeNode[];
  selectedPath: string | null;
  onSelectFile: (path: string) => void;
  onRequestNewNote: (folderPath: string) => void;
  onRequestNewFolder: (parentFolder: string) => void;
  onRenameItem: (node: TreeNode) => void;
  onDuplicateFile: (path: string) => void;
  onDeleteItem: (node: TreeNode) => void;
  onMoveItem: (fromPath: string, targetFolder: string) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  node: TreeNode;
}

export const FileTree: React.FC<FileTreeProps> = ({
  tree,
  selectedPath,
  onSelectFile,
  onRequestNewNote,
  onRequestNewFolder,
  onRenameItem,
  onDuplicateFile,
  onDeleteItem,
  onMoveItem,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  const toggleFolder = (folderPath: string) => {
    setExpanded((prev) => ({ ...prev, [folderPath]: !(prev[folderPath] ?? true) }));
  };

  const openMenu = (e: React.MouseEvent, node: TreeNode) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const renderNode = (node: TreeNode, depth: number) => {
    const isFolder = node.type === 'folder';
    const isExpanded = expanded[node.path] ?? true;
    const isSelected = !isFolder && selectedPath === node.path;
    const displayName = isFolder ? node.name : node.name.replace(/\.md$/i, '');

    return (
      <div key={node.path}>
        <div
          className={`tree-item ${isSelected ? 'selected' : ''} ${dragOverPath === node.path ? 'drag-over' : ''}`}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('text/plain', node.path);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            if (!isFolder) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setDragOverPath(node.path);
          }}
          onDragLeave={() => {
            if (dragOverPath === node.path) setDragOverPath(null);
          }}
          onDrop={(e) => {
            if (!isFolder) return;
            e.preventDefault();
            setDragOverPath(null);
            const fromPath = e.dataTransfer.getData('text/plain');
            if (fromPath && fromPath !== node.path && !node.path.startsWith(fromPath + '/')) {
              onMoveItem(fromPath, node.path);
            }
          }}
          onClick={() => {
            if (isFolder) toggleFolder(node.path);
            else onSelectFile(node.path);
          }}
          onContextMenu={(e) => openMenu(e, node)}
        >
          {isFolder ? (
            <>
              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              {isExpanded ? <FolderOpen size={15} color="#8b7cf6" /> : <Folder size={15} color="#8b7cf6" />}
            </>
          ) : (
            <>
              <span style={{ width: 14, display: 'inline-block' }} />
              <FileText size={14} color={isSelected ? '#7dd3fc' : '#66708a'} />
            </>
          )}
          <span className="tree-item-label" title={node.path}>
            {displayName}
          </span>
          <button
            className="tree-item-menu-btn"
            onClick={(e) => openMenu(e, node)}
            title="Opções"
            aria-label="Opções"
          >
            <MoreHorizontal size={14} />
          </button>
        </div>

        {isFolder && isExpanded && node.children && node.children.length > 0 && (
          <div>{node.children.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  return (
    <div
      className="tree-container"
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        // Drop on root moves item to universe root
        if (e.target === e.currentTarget) {
          e.preventDefault();
          const fromPath = e.dataTransfer.getData('text/plain');
          if (fromPath && fromPath.includes('/')) {
            onMoveItem(fromPath, '');
          }
        }
      }}
    >
      {tree.length === 0 ? (
        <div style={{ padding: '16px 10px', color: 'var(--text-muted)', fontSize: 12.5 }}>
          Nenhuma nota ainda. Crie um arquivo ou pasta acima.
        </div>
      ) : (
        tree.map((node) => renderNode(node, 0))
      )}

      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: Math.min(contextMenu.x, window.innerWidth - 200), top: Math.min(contextMenu.y, window.innerHeight - 220) }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.node.type === 'folder' && (
            <>
              <button
                className="context-menu-item"
                onClick={() => {
                  onRequestNewNote(contextMenu.node.path);
                  setContextMenu(null);
                }}
              >
                <FilePlus size={14} /> Nova nota aqui
              </button>
              <button
                className="context-menu-item"
                onClick={() => {
                  onRequestNewFolder(contextMenu.node.path);
                  setContextMenu(null);
                }}
              >
                <FolderPlus size={14} /> Nova subpasta
              </button>
              <div className="context-menu-sep" />
            </>
          )}
          <button
            className="context-menu-item"
            onClick={() => {
              onRenameItem(contextMenu.node);
              setContextMenu(null);
            }}
          >
            <Pencil size={14} /> Renomear / Mover
          </button>
          {contextMenu.node.type === 'file' && (
            <button
              className="context-menu-item"
              onClick={() => {
                onDuplicateFile(contextMenu.node.path);
                setContextMenu(null);
              }}
            >
              <Copy size={14} /> Duplicar
            </button>
          )}
          <div className="context-menu-sep" />
          <button
            className="context-menu-item danger"
            onClick={() => {
              onDeleteItem(contextMenu.node);
              setContextMenu(null);
            }}
          >
            <Trash2 size={14} /> Excluir
          </button>
        </div>
      )}
    </div>
  );
};
