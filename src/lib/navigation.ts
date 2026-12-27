import type { Folder, Note, Notebook, Tag, WorkspaceView } from '../types';

export function viewToHash(view: WorkspaceView, noteId: string | null): string {
  if (noteId) return `#/note/${encodeURIComponent(noteId)}`;
  switch (view.type) {
    case 'dashboard':
      return '#/';
    case 'all':
      return '#/all';
    case 'recent':
      return '#/recent';
    case 'favorites':
      return '#/favorites';
    case 'pinned':
      return '#/pinned';
    case 'archive':
      return '#/archive';
    case 'tasks':
      return '#/tasks';
    case 'reminders':
      return '#/reminders';
    case 'trash':
      return '#/trash';
    case 'settings':
      return '#/settings';
    case 'notebook':
      return `#/notebook/${encodeURIComponent(view.id)}`;
    case 'folder':
      return `#/folder/${encodeURIComponent(view.id)}`;
    case 'tag':
      return `#/tag/${encodeURIComponent(view.id)}`;
    default:
      return '#/';
  }
}

export function parseHashRoute(hash: string): { view: WorkspaceView; noteId: string | null } {
  const clean = (hash || '').replace(/^#\/?/, '').trim();
  if (!clean) return { view: { type: 'dashboard' }, noteId: null };

  const parts = clean.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });

  if (parts[0] === 'note' && parts[1]) {
    return { view: { type: 'all' }, noteId: parts[1] };
  }
  if (parts[0] === 'notebook' && parts[1]) {
    return { view: { type: 'notebook', id: parts[1] }, noteId: null };
  }
  if (parts[0] === 'folder' && parts[1]) {
    return { view: { type: 'folder', id: parts[1] }, noteId: null };
  }
  if (parts[0] === 'tag' && parts[1]) {
    return { view: { type: 'tag', id: parts[1] }, noteId: null };
  }
  switch (parts[0]) {
    case 'all':
      return { view: { type: 'all' }, noteId: null };
    case 'recent':
      return { view: { type: 'recent' }, noteId: null };
    case 'favorites':
      return { view: { type: 'favorites' }, noteId: null };
    case 'pinned':
      return { view: { type: 'pinned' }, noteId: null };
    case 'archive':
      return { view: { type: 'archive' }, noteId: null };
    case 'tasks':
      return { view: { type: 'tasks' }, noteId: null };
    case 'reminders':
      return { view: { type: 'reminders' }, noteId: null };
    case 'trash':
      return { view: { type: 'trash' }, noteId: null };
    case 'settings':
      return { view: { type: 'settings' }, noteId: null };
    default:
      return { view: { type: 'dashboard' }, noteId: null };
  }
}

export function getFolderAncestorChain(folderId: string | null | undefined, folders: Folder[]): Folder[] {
  if (!folderId) return [];
  const map = new Map(folders.map((f) => [f.id, f]));
  const chain: Folder[] = [];
  const visited = new Set<string>();
  let curr = map.get(folderId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentFolderId ? map.get(curr.parentFolderId) : undefined;
  }
  return chain;
}

export function getDescendantFolderIds(folderId: string, folders: Folder[]): string[] {
  const result: string[] = [];
  const queue = [folderId];
  const visited = new Set<string>([folderId]);
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const f of folders) {
      if ((f.parentFolderId || null) === curr && !visited.has(f.id)) {
        visited.add(f.id);
        result.push(f.id);
        queue.push(f.id);
      }
    }
  }
  return result;
}

export function getSubtreeNoteCount(folderId: string, folders: Folder[], notes: Note[]): number {
  const ids = new Set([folderId, ...getDescendantFolderIds(folderId, folders)]);
  return notes.filter((n) => !n.isTrashed && !n.isArchived && n.folderId && ids.has(n.folderId)).length;
}

export function getFolderDepth(folderId: string, folders: Folder[]): number {
  return Math.max(0, getFolderAncestorChain(folderId, folders).length - 1);
}

export function getOrderedFlatFolders(notebookId: string, folders: Folder[]): Array<{ folder: Folder; depth: number }> {
  const result: Array<{ folder: Folder; depth: number }> = [];
  const visit = (parentId: string | null, depth: number) => {
    const children = folders
      .filter((f) => f.notebookId === notebookId && (f.parentFolderId || null) === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    for (const child of children) {
      result.push({ folder: child, depth });
      visit(child.id, depth + 1);
    }
  };
  visit(null, 0);
  return result;
}

export function formatLocationPath(
  note: Pick<Note, 'notebookId' | 'folderId'>,
  notebooks: Notebook[],
  folders: Folder[],
): string {
  const nb = note.notebookId ? notebooks.find((n) => n.id === note.notebookId) : null;
  if (!nb) return 'Unfiled';
  const chain = getFolderAncestorChain(note.folderId, folders);
  if (chain.length === 0) return nb.title;
  return [nb.title, ...chain.map((f) => f.name)].join(' / ');
}

export function getViewLabel(
  view: WorkspaceView,
  notebooks: Notebook[],
  folders: Folder[],
  tags: Tag[],
): string {
  switch (view.type) {
    case 'dashboard':
      return 'Home';
    case 'all':
      return 'All Notes';
    case 'recent':
      return 'Recent';
    case 'favorites':
      return 'Favorites';
    case 'pinned':
      return 'Pinned';
    case 'archive':
      return 'Archive';
    case 'tasks':
      return 'Tasks';
    case 'reminders':
      return 'Reminders';
    case 'trash':
      return 'Trash';
    case 'settings':
      return 'Settings';
    case 'notebook':
      return notebooks.find((n) => n.id === view.id)?.title || 'Notebook';
    case 'folder':
      return folders.find((f) => f.id === view.id)?.name || 'Folder';
    case 'tag': {
      const t = tags.find((tg) => tg.id === view.id);
      return t ? `#${t.name}` : 'Tag';
    }
  }
}

export function loadRecentlyViewedIds(uid: string): string[] {
  try {
    const raw = localStorage.getItem(`folio_recent_viewed_${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveRecentlyViewedId(uid: string, noteId: string): string[] {
  const prev = loadRecentlyViewedIds(uid);
  const next = [noteId, ...prev.filter((id) => id !== noteId)].slice(0, 20);
  try {
    localStorage.setItem(`folio_recent_viewed_${uid}`, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function isSameView(a: WorkspaceView, b: WorkspaceView): boolean {
  if (a.type !== b.type) return false;
  if ('id' in a && 'id' in b) return a.id === b.id;
  return true;
}
