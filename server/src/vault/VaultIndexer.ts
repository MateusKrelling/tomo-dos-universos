import fs from 'node:fs/promises';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import chokidar, { FSWatcher } from 'chokidar';
import matter from 'gray-matter';
import {
  BacklinkItem,
  GraphData,
  GraphEdge,
  GraphNode,
  NoteDetailResponse,
  NoteIndexEntry,
  SearchResultItem,
  TreeNode,
  UniverseSummary,
  UnlinkedMentionItem,
} from '../types.js';

const WIKILINK_REGEX = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
const INLINE_TAG_REGEX = /(?:^|[\s(])#([a-zA-ZÀ-ÿ0-9_-]+)/g;

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase();
}

export class VaultIndexer extends EventEmitter {
  public readonly vaultDir: string;
  public readonly exampleDir: string;
  private watcher: FSWatcher | null = null;
  // Map<universe, Map<relPath, NoteIndexEntry>>
  private index = new Map<string, Map<string, NoteIndexEntry>>();

  constructor(vaultDir: string, exampleDir: string) {
    super();
    this.vaultDir = path.resolve(vaultDir);
    this.exampleDir = path.resolve(exampleDir);
  }

  public async init(): Promise<void> {
    await this.ensureVaultExists();
    await this.rebuildIndex();
    this.startWatcher();
  }

  public async close(): Promise<void> {
    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
  }

  private async ensureVaultExists(): Promise<void> {
    try {
      await fs.access(this.vaultDir);
    } catch {
      await fs.mkdir(this.vaultDir, { recursive: true });
      // Seed from vault-exemplo on first run if available
      try {
        await fs.access(this.exampleDir);
        await fs.cp(this.exampleDir, this.vaultDir, { recursive: true });
      } catch {
        // No example directory available; start with empty vault
      }
    }
  }

  public resolveSafePath(universe: string, relPath = ''): string {
    const cleanUniverse = universe.trim();
    if (!cleanUniverse || cleanUniverse.includes('/') || cleanUniverse.includes('\\') || cleanUniverse === '.' || cleanUniverse === '..') {
      throw new Error('Nome de universo inválido.');
    }
    const universeRoot = path.resolve(this.vaultDir, cleanUniverse);
    if (!universeRoot.startsWith(this.vaultDir + path.sep)) {
      throw new Error('Acesso negado fora da pasta vault.');
    }
    if (!relPath) return universeRoot;

    const target = path.resolve(universeRoot, relPath);
    if (target !== universeRoot && !target.startsWith(universeRoot + path.sep)) {
      throw new Error('Caminho inválido fora do universo.');
    }
    return target;
  }

  private parseNote(universe: string, relPath: string, rawContent: string, updatedAt: number): NoteIndexEntry {
    const posixPath = toPosix(relPath);
    const title = path.basename(posixPath, '.md');
    const parts = posixPath.split('/');
    const folder = parts.length > 1 ? parts[0] : '';

    let frontmatter: Record<string, unknown> = {};
    let body = rawContent;

    try {
      const parsed = matter(rawContent);
      if (parsed.data && typeof parsed.data === 'object') {
        frontmatter = parsed.data as Record<string, unknown>;
      }
      body = parsed.content;
    } catch {
      // Malformed YAML frontmatter — treat as plain markdown
      frontmatter = {};
      body = rawContent;
    }

    const tagSet = new Set<string>();
    const fmTags = frontmatter.tags;
    if (Array.isArray(fmTags)) {
      for (const t of fmTags) {
        if (typeof t === 'string' && t.trim()) tagSet.add(t.trim().replace(/^#/, ''));
      }
    } else if (typeof fmTags === 'string') {
      for (const t of fmTags.split(',')) {
        if (t.trim()) tagSet.add(t.trim().replace(/^#/, ''));
      }
    }

    for (const match of body.matchAll(INLINE_TAG_REGEX)) {
      if (match[1]) tagSet.add(match[1]);
    }

    const linkSet = new Set<string>();
    for (const match of rawContent.matchAll(WIKILINK_REGEX)) {
      const target = match[1]?.trim();
      if (target) linkSet.add(target);
    }

    return {
      universe,
      path: posixPath,
      title,
      folder,
      content: rawContent,
      body,
      frontmatter,
      tags: Array.from(tagSet),
      links: Array.from(linkSet),
      updatedAt,
    };
  }

  public async rebuildIndex(): Promise<void> {
    const nextIndex = new Map<string, Map<string, NoteIndexEntry>>();
    const entries = await fs.readdir(this.vaultDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const universe = entry.name;
      const universeMap = new Map<string, NoteIndexEntry>();
      const universeRoot = path.join(this.vaultDir, universe);
      await this.scanDirectory(universe, universeRoot, universeRoot, universeMap);
      nextIndex.set(universe, universeMap);
    }

    this.index = nextIndex;
  }

  private async scanDirectory(
    universe: string,
    universeRoot: string,
    currentDir: string,
    universeMap: Map<string, NoteIndexEntry>,
  ): Promise<void> {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await this.scanDirectory(universe, universeRoot, fullPath, universeMap);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const relPath = toPosix(path.relative(universeRoot, fullPath));
        const [content, stat] = await Promise.all([
          fs.readFile(fullPath, 'utf-8'),
          fs.stat(fullPath),
        ]);
        universeMap.set(relPath, this.parseNote(universe, relPath, content, stat.mtimeMs));
      }
    }
  }

  private startWatcher(): void {
    this.watcher = chokidar.watch(this.vaultDir, {
      ignored: /(^|[/\\])\../,
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 120,
        pollInterval: 50,
      },
    });

    const handleChange = async (eventType: string, fullPath: string) => {
      const relFromVault = toPosix(path.relative(this.vaultDir, fullPath));
      if (!relFromVault || relFromVault.startsWith('..')) return;
      const segments = relFromVault.split('/');
      const universe = segments[0];
      if (!universe || universe.startsWith('.')) return;

      if (eventType === 'addDir' && segments.length === 1) {
        if (!this.index.has(universe)) {
          this.index.set(universe, new Map());
        }
        this.emit('vault:change', { eventType, universe, path: '' });
        return;
      }

      if (eventType === 'unlinkDir' && segments.length === 1) {
        this.index.delete(universe);
        this.emit('vault:change', { eventType, universe, path: '' });
        return;
      }

      const relPath = segments.slice(1).join('/');
      if (eventType === 'add' || eventType === 'change') {
        if (fullPath.endsWith('.md')) {
          try {
            const [content, stat] = await Promise.all([
              fs.readFile(fullPath, 'utf-8'),
              fs.stat(fullPath),
            ]);
            if (!this.index.has(universe)) {
              this.index.set(universe, new Map());
            }
            this.index.get(universe)!.set(relPath, this.parseNote(universe, relPath, content, stat.mtimeMs));
          } catch {
            // File may have been removed before read completed
          }
        }
      } else if (eventType === 'unlink') {
        this.index.get(universe)?.delete(relPath);
      } else if (eventType === 'unlinkDir') {
        const universeMap = this.index.get(universe);
        if (universeMap) {
          const prefix = relPath + '/';
          for (const key of universeMap.keys()) {
            if (key.startsWith(prefix)) universeMap.delete(key);
          }
        }
      }

      this.emit('vault:change', { eventType, universe, path: relPath });
    };

    this.watcher
      .on('add', (p) => void handleChange('add', p))
      .on('change', (p) => void handleChange('change', p))
      .on('unlink', (p) => void handleChange('unlink', p))
      .on('addDir', (p) => void handleChange('addDir', p))
      .on('unlinkDir', (p) => void handleChange('unlinkDir', p));
  }

  public async listUniverses(): Promise<UniverseSummary[]> {
    const entries = await fs.readdir(this.vaultDir, { withFileTypes: true });
    const universes: UniverseSummary[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const notes = this.index.get(entry.name);
      universes.push({
        name: entry.name,
        noteCount: notes ? notes.size : 0,
      });
    }
    return universes.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  public async createUniverse(name: string): Promise<UniverseSummary> {
    const universeRoot = this.resolveSafePath(name);
    await fs.mkdir(universeRoot, { recursive: true });
    if (!this.index.has(name.trim())) {
      this.index.set(name.trim(), new Map());
    }
    return { name: name.trim(), noteCount: 0 };
  }

  public async getTree(universe: string): Promise<TreeNode[]> {
    const universeRoot = this.resolveSafePath(universe);
    return this.buildTree(universeRoot, universeRoot);
  }

  private async buildTree(universeRoot: string, currentDir: string): Promise<TreeNode[]> {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    const folders: TreeNode[] = [];
    const files: TreeNode[] = [];

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = toPosix(path.relative(universeRoot, fullPath));
      if (entry.isDirectory()) {
        const children = await this.buildTree(universeRoot, fullPath);
        folders.push({
          name: entry.name,
          path: relPath,
          type: 'folder',
          children,
        });
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        files.push({
          name: entry.name,
          path: relPath,
          type: 'file',
        });
      }
    }

    folders.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    files.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return [...folders, ...files];
  }

  public getUniverseNotes(universe: string): Array<{ path: string; title: string; folder: string; tags: string[] }> {
    const map = this.index.get(universe);
    if (!map) return [];
    return Array.from(map.values())
      .map((n) => ({ path: n.path, title: n.title, folder: n.folder, tags: n.tags }))
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }

  public resolveNoteByTitle(universe: string, target: string): NoteIndexEntry | undefined {
    const map = this.index.get(universe);
    if (!map) return undefined;
    const normalized = normalizeTitleKey(target.replace(/\.md$/i, ''));
    for (const note of map.values()) {
      if (normalizeTitleKey(note.title) === normalized || normalizeTitleKey(note.path.replace(/\.md$/i, '')) === normalized) {
        return note;
      }
    }
    return undefined;
  }

  public async readNote(universe: string, relPath: string): Promise<NoteDetailResponse> {
    const fullPath = this.resolveSafePath(universe, relPath);
    const [content, stat] = await Promise.all([
      fs.readFile(fullPath, 'utf-8'),
      fs.stat(fullPath),
    ]);
    const posixPath = toPosix(relPath);
    const entry = this.parseNote(universe, posixPath, content, stat.mtimeMs);

    if (!this.index.has(universe)) {
      this.index.set(universe, new Map());
    }
    this.index.get(universe)!.set(posixPath, entry);

    const { backlinks, unlinkedMentions } = this.computeReferences(universe, entry);

    return {
      universe: entry.universe,
      path: entry.path,
      title: entry.title,
      content: entry.content,
      body: entry.body,
      frontmatter: entry.frontmatter,
      tags: entry.tags,
      updatedAt: entry.updatedAt,
      backlinks,
      unlinkedMentions,
    };
  }

  private computeReferences(
    universe: string,
    targetNote: NoteIndexEntry,
  ): { backlinks: BacklinkItem[]; unlinkedMentions: UnlinkedMentionItem[] } {
    const map = this.index.get(universe);
    if (!map) return { backlinks: [], unlinkedMentions: [] };

    const backlinks: BacklinkItem[] = [];
    const unlinkedMentions: UnlinkedMentionItem[] = [];
    const targetKey = normalizeTitleKey(targetNote.title);
    const targetPathKey = normalizeTitleKey(targetNote.path.replace(/\.md$/i, ''));

    // Avoid noisy single-character unlinked mentions
    const canMatchUnlinked = targetNote.title.trim().length >= 3;
    const mentionRegex = canMatchUnlinked
      ? new RegExp(`(?<![\\wÀ-ÿ])${escapeRegExp(targetNote.title)}(?![\\wÀ-ÿ])`, 'i')
      : null;

    for (const other of map.values()) {
      if (other.path === targetNote.path) continue;

      const lines = other.body.split(/\r?\n/);
      let hasDirectLink = false;

      // Check direct wikilinks (including in frontmatter)
      const linksMatch = other.links.some((l) => {
        const lk = normalizeTitleKey(l);
        return lk === targetKey || lk === targetPathKey;
      });

      if (linksMatch) {
        hasDirectLink = true;
        const matchingLine =
          lines.find((line) => {
            for (const m of line.matchAll(WIKILINK_REGEX)) {
              const lk = normalizeTitleKey(m[1] ?? '');
              if (lk === targetKey || lk === targetPathKey) return true;
            }
            return false;
          }) ?? `Referenciado nos metadados de ${other.title}`;

        backlinks.push({
          sourcePath: other.path,
          sourceTitle: other.title,
          context: matchingLine.trim().slice(0, 180),
        });
      }

      if (mentionRegex) {
        for (const line of lines) {
          // Strip existing wikilinks from the line before checking for unlinked mentions
          const stripped = line.replace(WIKILINK_REGEX, ' ');
          const m = stripped.match(mentionRegex);
          if (m) {
            unlinkedMentions.push({
              sourcePath: other.path,
              sourceTitle: other.title,
              context: line.trim().slice(0, 180),
              matchedText: m[0],
            });
            break; // One representative mention per source note
          }
        }
      }

      void hasDirectLink;
    }

    return { backlinks, unlinkedMentions };
  }

  public async writeNote(universe: string, relPath: string, content: string): Promise<NoteDetailResponse> {
    const normalizedRel = relPath.endsWith('.md') ? relPath : `${relPath}.md`;
    const fullPath = this.resolveSafePath(universe, normalizedRel);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, 'utf-8');
    return this.readNote(universe, normalizedRel);
  }

  public async createFolder(universe: string, relPath: string): Promise<void> {
    const fullPath = this.resolveSafePath(universe, relPath);
    await fs.mkdir(fullPath, { recursive: true });
  }

  public async renameOrMove(universe: string, fromPath: string, toPath: string): Promise<void> {
    const src = this.resolveSafePath(universe, fromPath);
    const dst = this.resolveSafePath(universe, toPath);
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await fs.rename(src, dst);
    await this.rebuildIndex();
  }

  public async duplicateFile(universe: string, relPath: string): Promise<string> {
    const src = this.resolveSafePath(universe, relPath);
    const dir = path.dirname(relPath);
    const ext = path.extname(relPath);
    const base = path.basename(relPath, ext);

    let counter = 1;
    let candidateRel = '';
    while (true) {
      const suffix = counter === 1 ? ' (Cópia)' : ` (Cópia ${counter})`;
      candidateRel = toPosix(dir === '.' ? `${base}${suffix}${ext}` : path.join(dir, `${base}${suffix}${ext}`));
      const candidateFull = this.resolveSafePath(universe, candidateRel);
      try {
        await fs.access(candidateFull);
        counter++;
      } catch {
        await fs.copyFile(src, candidateFull);
        break;
      }
    }

    await this.rebuildIndex();
    return candidateRel;
  }

  public async deleteItem(universe: string, relPath: string): Promise<void> {
    const target = this.resolveSafePath(universe, relPath);
    await fs.rm(target, { recursive: true, force: true });
    await this.rebuildIndex();
  }

  public async linkMention(universe: string, sourcePath: string, targetTitle: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(universe, sourcePath);
    const raw = await fs.readFile(fullPath, 'utf-8');
    const regex = new RegExp(`(?<![\\wÀ-ÿ])${escapeRegExp(targetTitle)}(?![\\wÀ-ÿ])`, 'i');

    // Replace first occurrence outside of [[...]] and outside frontmatter
    let frontmatterEnd = 0;
    if (raw.startsWith('---\n') || raw.startsWith('---\r\n')) {
      const endIdx = raw.indexOf('\n---', 3);
      if (endIdx !== -1) {
        frontmatterEnd = endIdx + 4;
      }
    }

    const head = raw.slice(0, frontmatterEnd);
    const body = raw.slice(frontmatterEnd);

    // Split body into wikilink segments and plain text segments
    const parts = body.split(/(\[\[[^\]]+\]\])/g);
    let replaced = false;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith('[[') && parts[i].endsWith(']]')) continue;
      if (regex.test(parts[i])) {
        parts[i] = parts[i].replace(regex, (match) =>
          match === targetTitle ? `[[${targetTitle}]]` : `[[${targetTitle}|${match}]]`,
        );
        replaced = true;
        break;
      }
    }

    if (!replaced) return false;
    await fs.writeFile(fullPath, head + parts.join(''), 'utf-8');
    await this.readNote(universe, sourcePath);
    return true;
  }

  public search(query: string, universe?: string): SearchResultItem[] {
    const q = query.trim().toLowerCase();
    const results: SearchResultItem[] = [];

    const universesToSearch = universe ? [universe] : Array.from(this.index.keys());

    for (const u of universesToSearch) {
      const map = this.index.get(u);
      if (!map) continue;

      for (const note of map.values()) {
        if (!q) {
          results.push({
            universe: note.universe,
            path: note.path,
            title: note.title,
            folder: note.folder,
            tags: note.tags,
            snippet: note.body.replace(/\s+/g, ' ').trim().slice(0, 140),
            score: 1,
          });
          continue;
        }

        let score = 0;
        const titleLower = note.title.toLowerCase();
        const folderLower = note.folder.toLowerCase();
        const bodyLower = note.body.toLowerCase();

        if (titleLower === q) score += 100;
        else if (titleLower.startsWith(q)) score += 60;
        else if (titleLower.includes(q)) score += 40;

        if (note.tags.some((t) => t.toLowerCase().includes(q.replace(/^#/, '')))) {
          score += 30;
        }

        if (folderLower.includes(q)) {
          score += 15;
        }

        const bodyIdx = bodyLower.indexOf(q);
        if (bodyIdx !== -1) {
          score += 20;
        }

        if (score > 0) {
          let snippet = '';
          if (bodyIdx !== -1) {
            const start = Math.max(0, bodyIdx - 50);
            const end = Math.min(note.body.length, bodyIdx + q.length + 90);
            snippet = (start > 0 ? '…' : '') + note.body.slice(start, end).replace(/\s+/g, ' ').trim() + (end < note.body.length ? '…' : '');
          } else {
            snippet = note.body.replace(/\s+/g, ' ').trim().slice(0, 140);
          }

          results.push({
            universe: note.universe,
            path: note.path,
            title: note.title,
            folder: note.folder,
            tags: note.tags,
            snippet,
            score,
          });
        }
      }
    }

    return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'pt-BR')).slice(0, 60);
  }

  public getGraph(universe: string): GraphData {
    const map = this.index.get(universe);
    if (!map) return { nodes: [], edges: [], folders: [], tags: [] };

    const nodesMap = new Map<string, GraphNode>();
    const edges: GraphEdge[] = [];
    const edgeKeys = new Set<string>();
    const folderSet = new Set<string>();
    const tagSet = new Set<string>();

    // Index existing notes
    for (const note of map.values()) {
      const id = `note:${note.path}`;
      const folder = note.folder || 'Raiz';
      folderSet.add(folder);
      for (const t of note.tags) tagSet.add(t);

      nodesMap.set(id, {
        id,
        label: note.title,
        path: note.path,
        folder,
        tags: note.tags,
        exists: true,
        degree: 0,
      });
    }

    // Wikilink edges (and ghost nodes for unresolved links)
    for (const note of map.values()) {
      const sourceId = `note:${note.path}`;
      for (const linkTarget of note.links) {
        const resolved = this.resolveNoteByTitle(universe, linkTarget);
        let targetId: string;
        if (resolved) {
          targetId = `note:${resolved.path}`;
        } else {
          targetId = `ghost:${normalizeTitleKey(linkTarget)}`;
          if (!nodesMap.has(targetId)) {
            nodesMap.set(targetId, {
              id: targetId,
              label: linkTarget,
              path: null,
              folder: 'Não criadas',
              tags: [],
              exists: false,
              degree: 0,
            });
          }
        }

        if (sourceId === targetId) continue;
        const key = `wl:${sourceId}->${targetId}`;
        if (!edgeKeys.has(key)) {
          edgeKeys.add(key);
          edges.push({ id: key, source: sourceId, target: targetId, kind: 'wikilink' });
          nodesMap.get(sourceId)!.degree++;
          nodesMap.get(targetId)!.degree++;
        }
      }
    }

    // Shared tag edges between notes
    const notesList = Array.from(map.values());
    for (let i = 0; i < notesList.length; i++) {
      for (let j = i + 1; j < notesList.length; j++) {
        const a = notesList[i];
        const b = notesList[j];
        const shared = a.tags.filter((t) => b.tags.includes(t));
        if (shared.length > 0) {
          const sourceId = `note:${a.path}`;
          const targetId = `note:${b.path}`;
          const key = `tag:${sourceId}<->${targetId}`;
          if (!edgeKeys.has(key)) {
            edgeKeys.add(key);
            edges.push({
              id: key,
              source: sourceId,
              target: targetId,
              kind: 'tag',
              label: `#${shared[0]}`,
            });
          }
        }
      }
    }

    return {
      nodes: Array.from(nodesMap.values()),
      edges,
      folders: Array.from(folderSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      tags: Array.from(tagSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    };
  }

  public async saveAsset(universe: string, originalName: string, data: Buffer): Promise<string> {
    const ext = path.extname(originalName).toLowerCase() || '.png';
    const baseRaw = path.basename(originalName, path.extname(originalName));
    const safeBase = baseRaw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'imagem';

    let candidateRel = `_assets/${safeBase}${ext}`;
    let counter = 1;
    while (true) {
      const fullPath = this.resolveSafePath(universe, candidateRel);
      try {
        await fs.access(fullPath);
        candidateRel = `_assets/${safeBase}-${counter}${ext}`;
        counter++;
      } catch {
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, data);
        return candidateRel;
      }
    }
  }
}
