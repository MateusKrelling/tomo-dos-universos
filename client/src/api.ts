import {
  GraphData,
  NoteDetail,
  NoteSummary,
  SearchResultItem,
  TemplateInfo,
  TreeNode,
  UniverseSummary,
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? `Erro HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

const enc = (s: string) => encodeURIComponent(s);

export const api = {
  getTemplates: () => request<TemplateInfo[]>('/api/templates'),

  listUniverses: () => request<UniverseSummary[]>('/api/universes'),

  createUniverse: (name: string) =>
    request<UniverseSummary>('/api/universes', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getTree: (universe: string) => request<TreeNode[]>(`/api/universes/${enc(universe)}/tree`),

  getNotes: (universe: string) => request<NoteSummary[]>(`/api/universes/${enc(universe)}/notes`),

  readNote: (universe: string, path: string) =>
    request<NoteDetail>(`/api/universes/${enc(universe)}/file?path=${enc(path)}`),

  saveNote: (universe: string, path: string, content: string) =>
    request<NoteDetail>(`/api/universes/${enc(universe)}/file`, {
      method: 'PUT',
      body: JSON.stringify({ path, content }),
    }),

  createNoteFromTemplate: (universe: string, path: string, templateId: string, title?: string) =>
    request<NoteDetail>(`/api/universes/${enc(universe)}/file`, {
      method: 'PUT',
      body: JSON.stringify({ path, templateId, title }),
    }),

  resolveLink: (universe: string, target: string, createIfMissing = true) =>
    request<{ path: string; created: boolean }>(`/api/universes/${enc(universe)}/resolve-link`, {
      method: 'POST',
      body: JSON.stringify({ target, createIfMissing }),
    }),

  createFolder: (universe: string, path: string) =>
    request<{ ok: boolean }>(`/api/universes/${enc(universe)}/folder`, {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),

  renameOrMove: (universe: string, fromPath: string, toPath: string) =>
    request<{ ok: boolean }>(`/api/universes/${enc(universe)}/rename`, {
      method: 'POST',
      body: JSON.stringify({ fromPath, toPath }),
    }),

  duplicateFile: (universe: string, path: string) =>
    request<{ ok: boolean; path: string }>(`/api/universes/${enc(universe)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),

  deleteItem: (universe: string, path: string) =>
    request<{ ok: boolean }>(`/api/universes/${enc(universe)}/item?path=${enc(path)}`, {
      method: 'DELETE',
    }),

  linkMention: (universe: string, sourcePath: string, targetTitle: string) =>
    request<{ ok: boolean }>(`/api/universes/${enc(universe)}/link-mention`, {
      method: 'POST',
      body: JSON.stringify({ sourcePath, targetTitle }),
    }),

  search: (q: string, universe?: string) => {
    const params = new URLSearchParams({ q });
    if (universe) params.set('universe', universe);
    return request<SearchResultItem[]>(`/api/search?${params.toString()}`);
  },

  getGraph: (universe: string) => request<GraphData>(`/api/universes/${enc(universe)}/graph`),

  uploadAsset: (universe: string, filename: string, dataBase64: string) =>
    request<{ path: string; url: string }>(`/api/universes/${enc(universe)}/assets`, {
      method: 'POST',
      body: JSON.stringify({ filename, dataBase64 }),
    }),

  importFiles: (
    universe: string,
    payload: {
      folder: string;
      templateId: string;
      extraTags: string[];
      files: Array<{ name: string; content: string }>;
    },
  ) =>
    request<{ imported: string[] }>(`/api/universes/${enc(universe)}/import`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
