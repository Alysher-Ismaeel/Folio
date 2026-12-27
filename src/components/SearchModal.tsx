import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Clock, FileText, Folder as FolderIcon, Paperclip, Plus, Search, Star, X } from 'lucide-react';
import { formatLocationPath, getDescendantFolderIds } from '../lib/navigation';
import { formatRelativeDate, parseSearchQuery, scoreNotesForSearch } from '../lib/utils';
import { Button, IconButton } from './ui';
import type { Attachment, Folder, Note, Notebook, SearchScope, Tag } from '../types';

interface SearchModalProps {
  open: boolean;
  notes: Note[];
  notebooks: Notebook[];
  folders: Folder[];
  tags: Tag[];
  attachments: Attachment[];
  recentSearches: string[];
  recentlyViewedNoteIds: string[];
  currentNotebookId?: string | null;
  currentFolderId?: string | null;
  onClose: () => void;
  onOpenNote: (noteId: string) => void;
  onOpenNotebook: (notebookId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onCreateNoteWithTitle: (title: string) => void;
  onSaveRecentSearch: (q: string) => void;
  onClearRecentSearches: () => void;
}

function HighlightedText({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length || !text) return <>{text}</>;
  const escaped = terms.filter((t) => t.length >= 2).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return <>{text}</>;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  return (
    <>
      {text.split(regex).map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="bg-amber-200/75 dark:bg-amber-500/30 text-ink rounded-[2px] px-0.5">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

type SearchResultEntry =
  | { kind: 'note'; id: string; note: Note; snippet: string; matchedAttachment?: string }
  | { kind: 'notebook'; id: string; notebook: Notebook }
  | { kind: 'folder'; id: string; folder: Folder; notebookTitle: string };

export function SearchModal({
  open,
  notes,
  notebooks,
  folders,
  tags,
  attachments,
  recentSearches,
  recentlyViewedNoteIds,
  currentNotebookId,
  currentFolderId,
  onClose,
  onOpenNote,
  onOpenNotebook,
  onOpenFolder,
  onCreateNoteWithTitle,
  onSaveRecentSearch,
  onClearRecentSearches,
}: SearchModalProps) {
  const [rawQuery, setRawQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setRawQuery('');
      setDebouncedQuery('');
      setScope('all');
      setOnlyFavorites(false);
      setIncludeArchived(false);
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(rawQuery);
      setActiveIndex(0);
    }, 80);
    return () => clearTimeout(t);
  }, [rawQuery]);

  const parsed = useMemo(() => parseSearchQuery(debouncedQuery), [debouncedQuery]);
  const nbMap = useMemo(() => new Map(notebooks.map((n) => [n.id, n])), [notebooks]);
  const currentNotebook = currentNotebookId ? nbMap.get(currentNotebookId) : null;
  const currentFolder = currentFolderId ? folders.find((f) => f.id === currentFolderId) : null;

  const scopedNotes = useMemo(() => {
    let pool = notes.filter((n) => !n.isTrashed && (includeArchived || !n.isArchived));
    if (onlyFavorites) pool = pool.filter((n) => n.isFavorite);
    if (scope === 'notebook' && currentNotebookId) {
      pool = pool.filter((n) => n.notebookId === currentNotebookId);
    } else if (scope === 'folder' && currentFolderId) {
      const ids = new Set([currentFolderId, ...getDescendantFolderIds(currentFolderId, folders)]);
      pool = pool.filter((n) => n.folderId && ids.has(n.folderId));
    }
    return pool;
  }, [notes, scope, currentNotebookId, currentFolderId, folders, onlyFavorites, includeArchived]);

  const entries: SearchResultEntry[] = useMemo(() => {
    const q = debouncedQuery.trim();
    if (!q) {
      // Show recently viewed notes first, falling back to recent notes
      const noteMap = new Map(scopedNotes.map((n) => [n.id, n]));
      const viewed: Note[] = [];
      for (const id of recentlyViewedNoteIds) {
        const n = noteMap.get(id);
        if (n) viewed.push(n);
      }
      const fallback = scopedNotes.filter((n) => !recentlyViewedNoteIds.includes(n.id));
      return [...viewed, ...fallback].slice(0, 8).map((note) => ({
        kind: 'note' as const,
        id: note.id,
        note,
        snippet: note.excerpt,
      }));
    }

    const qLower = q.toLowerCase();
    const out: SearchResultEntry[] = [];

    if (scope === 'all' && !onlyFavorites) {
      notebooks
        .filter((nb) => nb.title.toLowerCase().includes(qLower))
        .slice(0, 3)
        .forEach((notebook) => out.push({ kind: 'notebook', id: notebook.id, notebook }));
      folders
        .filter((f) => f.name.toLowerCase().includes(qLower))
        .slice(0, 3)
        .forEach((folder) =>
          out.push({
            kind: 'folder',
            id: folder.id,
            folder,
            notebookTitle: nbMap.get(folder.notebookId)?.title || 'Notebook',
          }),
        );
    }

    const scored = scoreNotesForSearch(q, scopedNotes, notebooks, folders, tags, attachments).slice(0, 18);
    scored.forEach((s) =>
      out.push({
        kind: 'note',
        id: s.note.id,
        note: s.note,
        snippet: s.snippet,
        matchedAttachment: s.matchedAttachment,
      }),
    );

    return out;
  }, [debouncedQuery, scopedNotes, recentlyViewedNoteIds, scope, onlyFavorites, notebooks, folders, nbMap, tags, attachments]);

  if (!open) return null;

  const selectEntry = (entry: SearchResultEntry) => {
    if (rawQuery.trim()) onSaveRecentSearch(rawQuery.trim());
    if (entry.kind === 'note') onOpenNote(entry.id);
    else if (entry.kind === 'notebook') onOpenNotebook(entry.id);
    else onOpenFolder(entry.id);
    onClose();
  };

  const hasScopeFilters = scope !== 'all' || onlyFavorites || includeArchived;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4 bg-black/40" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          else if (e.key === 'ArrowDown' && entries.length > 0) {
            e.preventDefault();
            setActiveIndex((i) => (i + 1) % entries.length);
          } else if (e.key === 'ArrowUp' && entries.length > 0) {
            e.preventDefault();
            setActiveIndex((i) => (i - 1 + entries.length) % entries.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (entries[activeIndex]) selectEntry(entries[activeIndex]);
            else if (rawQuery.trim()) {
              onCreateNoteWithTitle(rawQuery.trim());
              onClose();
            }
          }
        }}
        className="w-full max-w-xl rounded-xl bg-surface border border-border-strong shadow-2xl overflow-hidden folio-fade-in"
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-border">
          <Search className="w-4 h-4 text-ink-faint shrink-0" strokeWidth={1.6} />
          <input
            ref={inputRef}
            type="text"
            value={rawQuery}
            onChange={(e) => setRawQuery(e.target.value)}
            placeholder={
              scope === 'folder' && currentFolder
                ? `Search in “${currentFolder.name}”…`
                : scope === 'notebook' && currentNotebook
                  ? `Search in “${currentNotebook.title}”…`
                  : 'Search notes, notebooks, folders, tags, attachments…'
            }
            className="flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink-faint focus:outline-none"
          />
          {rawQuery && (
            <IconButton size="sm" onClick={() => setRawQuery('')} aria-label="Clear">
              <X className="w-3.5 h-3.5" />
            </IconButton>
          )}
        </div>

        {/* Scope & Quick Filters Bar */}
        <div className="px-4 py-2 border-b border-border/70 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`h-6 px-2 rounded cursor-pointer ${
                scope === 'all' ? 'bg-surface-active text-ink font-medium' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
              }`}
            >
              All
            </button>
            {currentNotebook && (
              <button
                type="button"
                onClick={() => setScope('notebook')}
                className={`h-6 px-2 rounded cursor-pointer truncate max-w-[140px] ${
                  scope === 'notebook' ? 'bg-surface-active text-ink font-medium' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
                }`}
              >
                {currentNotebook.title}
              </button>
            )}
            {currentFolder && (
              <button
                type="button"
                onClick={() => setScope('folder')}
                className={`h-6 px-2 rounded cursor-pointer truncate max-w-[140px] ${
                  scope === 'folder' ? 'bg-surface-active text-ink font-medium' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
                }`}
              >
                {currentFolder.name}
              </button>
            )}
            <span className="w-px h-3 bg-border mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`h-6 px-2 rounded inline-flex items-center gap-1 cursor-pointer ${
                onlyFavorites ? 'bg-accent-soft text-accent font-medium' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
              }`}
            >
              <Star className="w-3 h-3" />
              Favorites
            </button>
            <button
              type="button"
              onClick={() => setIncludeArchived((v) => !v)}
              className={`h-6 px-2 rounded cursor-pointer ${
                includeArchived ? 'bg-accent-soft text-accent font-medium' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
              }`}
            >
              Archived
            </button>
          </div>
          {hasScopeFilters && (
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setOnlyFavorites(false);
                setIncludeArchived(false);
              }}
              className="text-accent hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <div className="max-h-[48vh] overflow-y-auto p-1.5">
          {!rawQuery.trim() && recentSearches.length > 0 && (
            <div className="px-2.5 py-2 mb-1 border-b border-border/60 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-ink-faint">Recent searches:</span>
                {recentSearches.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setRawQuery(q)}
                    className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <Clock className="w-3 h-3 text-ink-faint" />
                    {q}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onClearRecentSearches}
                className="text-[11px] text-ink-faint hover:text-ink cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {!rawQuery.trim() && entries.length > 0 && (
            <p className="px-3 pt-1.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
              {recentlyViewedNoteIds.length > 0 ? 'Recently viewed' : 'Recent notes'}
            </p>
          )}

          {entries.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-[13px] text-ink-muted">
                No matches{rawQuery.trim() ? ` for “${rawQuery}”` : ''}.
              </p>
              {rawQuery.trim() && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    onCreateNoteWithTitle(rawQuery.trim());
                    onClose();
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create “{rawQuery.trim()}”
                </Button>
              )}
            </div>
          ) : (
            entries.map((entry, idx) => {
              const selected = idx === activeIndex;
              if (entry.kind === 'notebook') {
                return (
                  <button
                    key={`nb:${entry.id}`}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectEntry(entry)}
                    className={`w-full text-left px-3 py-2 rounded-md flex items-center justify-between gap-3 cursor-pointer ${
                      selected ? 'bg-surface-active' : 'hover:bg-surface-hover/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="w-3.5 h-3.5 text-ink-faint shrink-0" />
                      <span className="text-[13px] font-medium text-ink truncate">{entry.notebook.title}</span>
                    </span>
                    <span className="text-[11px] text-ink-faint shrink-0">Notebook</span>
                  </button>
                );
              }
              if (entry.kind === 'folder') {
                return (
                  <button
                    key={`fld:${entry.id}`}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectEntry(entry)}
                    className={`w-full text-left px-3 py-2 rounded-md flex items-center justify-between gap-3 cursor-pointer ${
                      selected ? 'bg-surface-active' : 'hover:bg-surface-hover/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <FolderIcon className="w-3.5 h-3.5 text-ink-faint shrink-0" />
                      <span className="text-[13px] font-medium text-ink truncate">{entry.folder.name}</span>
                    </span>
                    <span className="text-[11px] text-ink-faint shrink-0 truncate max-w-[160px]">
                      {entry.notebookTitle} · Folder
                    </span>
                  </button>
                );
              }
              const pathLabel = formatLocationPath(entry.note, notebooks, folders);
              return (
                <button
                  key={`note:${entry.id}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectEntry(entry)}
                  className={`w-full text-left px-3 py-2 rounded-md flex items-start justify-between gap-3 cursor-pointer ${
                    selected ? 'bg-surface-active' : 'hover:bg-surface-hover/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <FileText className="w-3.5 h-3.5 text-ink-faint mt-1 shrink-0" strokeWidth={1.6} />
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[13px] font-medium text-ink truncate">
                        <HighlightedText text={entry.note.title || 'Untitled Note'} terms={parsed.terms} />
                      </p>
                      {entry.snippet && (
                        <p className="text-[12px] text-ink-muted line-clamp-1">
                          <HighlightedText text={entry.snippet} terms={parsed.terms} />
                        </p>
                      )}
                      {entry.matchedAttachment && (
                        <p className="text-[11px] text-accent flex items-center gap-1">
                          <Paperclip className="w-3 h-3" />
                          {entry.matchedAttachment}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 mt-0.5">
                    <p className="text-[11px] text-ink-faint tabular-nums whitespace-nowrap">
                      {formatRelativeDate(entry.note.updatedAt)}
                    </p>
                    <p className="text-[10.5px] text-ink-faint/80 truncate max-w-[140px]" title={pathLabel}>
                      {pathLabel}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 h-8 border-t border-border/70 flex items-center justify-between gap-4 text-[10.5px] text-ink-faint font-mono bg-canvas/50">
          <div className="flex items-center gap-4">
            <span>↑↓ navigate</span>
            <span>↵ open</span>
            <span>esc close</span>
          </div>
          <span className="hidden sm:inline">tag: · in: · is:pinned</span>
        </div>
      </div>
    </div>
  );
}
