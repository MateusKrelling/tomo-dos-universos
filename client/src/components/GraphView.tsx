import React, { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape, { Core } from 'cytoscape';
import { X, ZoomIn, ZoomOut, Maximize2, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { GraphData } from '../types';

interface GraphViewProps {
  universe: string;
  onClose: () => void;
  onOpenNote: (path: string) => void;
  onCreateGhostNote: (title: string) => void;
}

const FOLDER_PALETTE = [
  '#8b7cf6',
  '#38bdf8',
  '#34d399',
  '#f472b6',
  '#fbbf24',
  '#fb7185',
  '#a78bfa',
  '#2dd4bf',
];

export const GraphView: React.FC<GraphViewProps> = ({
  universe,
  onClose,
  onOpenNote,
  onCreateGhostNote,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const [data, setData] = useState<GraphData>({ nodes: [], edges: [], folders: [], tags: [] });
  const [folderFilter, setFolderFilter] = useState<string>('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [showTagEdges, setShowTagEdges] = useState<boolean>(true);
  const [showGhosts, setShowGhosts] = useState<boolean>(true);

  const loadGraph = async () => {
    const g = await api.getGraph(universe);
    setData(g);
  };

  useEffect(() => {
    void loadGraph();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [universe]);

  const folderColors = useMemo(() => {
    const map: Record<string, string> = {};
    data.folders.forEach((f, idx) => {
      map[f] = FOLDER_PALETTE[idx % FOLDER_PALETTE.length];
    });
    map['Não criadas'] = '#64748b';
    return map;
  }, [data.folders]);

  useEffect(() => {
    if (!containerRef.current) return;

    const visibleNodes = data.nodes.filter((n) => {
      if (!showGhosts && !n.exists) return false;
      if (folderFilter && n.folder !== folderFilter) return false;
      if (tagFilter && !n.tags.includes(tagFilter)) return false;
      return true;
    });

    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    const visibleEdges = data.edges.filter((e) => {
      if (e.kind === 'tag' && !showTagEdges) return false;
      return visibleIds.has(e.source) && visibleIds.has(e.target);
    });

    const cy = cytoscape({
      container: containerRef.current,
      elements: [
        ...visibleNodes.map((n) => ({
          data: {
            id: n.id,
            label: n.label,
            path: n.path,
            exists: n.exists,
            color: folderColors[n.folder] ?? '#8b7cf6',
            size: Math.min(48, 20 + n.degree * 4),
          },
        })),
        ...visibleEdges.map((e) => ({
          data: {
            id: e.id,
            source: e.source,
            target: e.target,
            kind: e.kind,
          },
        })),
      ],
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'background-color': 'data(color)',
            width: 'data(size)',
            height: 'data(size)',
            color: '#eceff6',
            'font-size': 11,
            'font-family': 'Inter, sans-serif',
            'text-valign': 'bottom',
            'text-margin-y': 6,
            'text-outline-color': '#0d0f14',
            'text-outline-width': 2,
            'border-width': 2,
            'border-color': '#0d0f14',
          },
        },
        {
          selector: 'node[!exists]',
          style: {
            'background-opacity': 0.35,
            'border-style': 'dashed',
            'border-color': '#f59e0b',
            color: '#f59e0b',
          },
        },
        {
          selector: 'edge[kind = "wikilink"]',
          style: {
            width: 1.8,
            'line-color': '#4b5575',
            'target-arrow-color': '#4b5575',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            opacity: 0.85,
          },
        },
        {
          selector: 'edge[kind = "tag"]',
          style: {
            width: 1,
            'line-color': '#8b7cf6',
            'line-style': 'dashed',
            'curve-style': 'bezier',
            opacity: 0.35,
          },
        },
      ],
      layout: {
        name: 'cose',
        animate: true,
        animationDuration: 450,
        nodeRepulsion: () => 9000,
        idealEdgeLength: () => 110,
        padding: 40,
      },
    });

    cy.on('tap', 'node', (evt) => {
      const node = evt.target;
      const path = node.data('path') as string | null;
      const label = node.data('label') as string;
      const exists = node.data('exists') as boolean;
      if (exists && path) {
        onOpenNote(path);
        onClose();
      } else {
        onCreateGhostNote(label);
        onClose();
      }
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [data, folderFilter, tagFilter, showTagEdges, showGhosts, folderColors, onOpenNote, onCreateGhostNote, onClose]);

  return (
    <div className="graph-overlay">
      <div className="graph-toolbar">
        <div className="graph-controls">
          <strong style={{ fontSize: 14 }}>Grafo de Conhecimento — {universe}</strong>

          <select
            className="universe-select"
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            aria-label="Filtrar por pasta"
          >
            <option value="">Todas as pastas</option>
            {data.folders.map((f) => (
              <option key={f} value={f}>
                Pasta: {f}
              </option>
            ))}
          </select>

          <select
            className="universe-select"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            aria-label="Filtrar por tag"
          >
            <option value="">Todas as tags</option>
            {data.tags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input type="checkbox" checked={showTagEdges} onChange={(e) => setShowTagEdges(e.target.checked)} />
            Conexões por tags
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input type="checkbox" checked={showGhosts} onChange={(e) => setShowGhosts(e.target.checked)} />
            Links não criados
          </label>
        </div>

        <div className="graph-controls">
          <button
            className="icon-btn"
            onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 1.25)}
            title="Aproximar"
          >
            <ZoomIn size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 0.8)}
            title="Afastar"
          >
            <ZoomOut size={15} />
          </button>
          <button className="icon-btn" onClick={() => cyRef.current?.fit(undefined, 40)} title="Ajustar à tela">
            <Maximize2 size={15} />
          </button>
          <button className="icon-btn" onClick={() => void loadGraph()} title="Recarregar">
            <RefreshCw size={15} />
          </button>
          <button className="icon-btn primary" onClick={onClose}>
            <X size={15} /> Fechar Grafo
          </button>
        </div>
      </div>

      <div ref={containerRef} className="graph-canvas" />

      <div className="graph-legend">
        {data.folders.map((f) => (
          <span key={f} className="legend-item">
            <span className="legend-dot" style={{ background: folderColors[f] }} />
            {f}
          </span>
        ))}
        <span className="legend-item">
          <span className="legend-dot" style={{ background: '#f59e0b', opacity: 0.6 }} />
          Não criada (clique para criar)
        </span>
      </div>
    </div>
  );
};
