export interface TreeNode {
  name: string;
  path: string; // relative to universe root, using forward slashes
  type: 'file' | 'folder';
  children?: TreeNode[];
}

export interface NoteIndexEntry {
  universe: string;
  path: string; // relative to universe root, e.g. "Personagens/Lyra Valen.md"
  title: string; // filename without .md
  folder: string; // top-level folder or ""
  content: string; // raw markdown including frontmatter
  body: string; // markdown without frontmatter
  frontmatter: Record<string, unknown>;
  tags: string[];
  links: string[]; // normalized wikilink targets (without alias)
  updatedAt: number;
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

export interface NoteDetailResponse {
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

export interface UniverseSummary {
  name: string;
  noteCount: number;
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
  path: string | null; // null for ghost/unresolved nodes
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

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  defaultFolder: string;
  content: (title: string) => string;
}
