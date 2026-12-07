export interface UniverseSummary {
  name: string;
  noteCount: number;
}

export interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
}

export interface NoteSummary {
  path: string;
  title: string;
  folder: string;
  tags: string[];
}

export interface BacklinkItem {
  sourcePath: string;
  sourceTitle: string;
  context: string;
}

export interface UnlinkedMentionItem {
  sourcePath: string;
  sourceTitle: string;
  context: string;
  matchedText: string;
}

export interface NoteDetail {
  universe: string;
  path: string;
  title: string;
  content: string;
  body: string;
  frontmatter: Record<string, unknown>;
  tags: string[];
  updatedAt: number;
  backlinks: BacklinkItem[];
  unlinkedMentions: UnlinkedMentionItem[];
}

export interface SearchResultItem {
  universe: string;
  path: string;
  title: string;
  folder: string;
  tags: string[];
  snippet: string;
  score: number;
}

export interface GraphNode {
  id: string;
  label: string;
  path: string | null;
  folder: string;
  tags: string[];
  exists: boolean;
  degree: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: 'wikilink' | 'tag';
  label?: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  folders: string[];
  tags: string[];
}

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  defaultFolder: string;
}

export type ViewMode = 'edit' | 'split' | 'read';

export interface OpenTab {
  id: string; // `${universe}::${path}`
  universe: string;
  path: string;
  title: string;
  viewMode: ViewMode;
}

export interface PaneState {
  id: 'left' | 'right';
  tabs: OpenTab[];
  activeTabId: string | null;
}
