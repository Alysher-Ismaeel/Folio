import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Check,
  Copy,
  Folder as FolderIcon,
  FolderInput,
  FolderPlus,
  Grid,
  LayoutList,
  List,
  MoreHorizontal,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatLocationPath, getSubtreeNoteCount } from '../lib/navigation';
import { formatRelativeDate, timestampToMillis } from '../lib/utils';
import { Breadcrumbs } from './Breadcrumbs';
import { Button, IconButton, SelectInput } from './ui';
import type {
  BreadcrumbItem,
  DateFilter,
  Folder,
  Note,
  Notebook,
  NoteViewMode,
  SortOption,
  Tag,
  WorkspaceView,
} from '../types';

interface NotesCollectionViewProps {
  title: string;
  subtitle?: string;
  view: WorkspaceView;
  notes: Note[];
  allNotes: Note[];
  notebooks: Notebook[];
  folders: Folder[];
  tags: Tag[];
  viewMode: NoteViewMode;
  breadcrumbs: BreadcrumbItem[];
  canGoBack: boolean;
  canGoForward: boolean;
  backLabel?: string;
  highlightedNoteId?: string | null;
  recentMode?: 'edited' | 'viewed';
  onChangeRecentMode?: (mode: 'edited' | 'viewed') => void;
  onBack: () => void;
  onForward: () => void;
  onChangeViewMode: (mode: NoteViewMode) => void;
  onOpenNote: (noteId: string, orderedNoteIds?: string[]) => void;
  onOpenFolder: (folderId: string) => void;
  onCreateNote: () => void;
  onCreateFolderHere?: (name: string) => void;
  onTogglePin: (note: Note) => void;
  onToggleFavorite: (note: Note) => void;
  onToggleArchive: (note: Note) => void;
  onDuplicateNote: (note: Note) => void;
  onRequestMoveNotes: (noteIds: string[], title: string, nbId?: string | null, fldId?: string | null) => void;
  onDropMoveNotes: (noteIds: string[], notebookId: string | null, folderId: string | null) => void;
  onTrashNote: (note: Note) => void;
  onRestoreNote: (note: Note) => void;
  onDeleteForever: (note: Note) => void;
  onBulkPin: (noteIds: string[], pin: boolean) => void;
  onBulkArchive: (noteIds: string[], archive: boolean) => void;
  onBulkTrash: (noteIds: string[]) => void;
  onBulkRestore: (noteIds: string[]) => void;
  onBulkDeleteForever: (noteIds: string[]) => void;
  onEmptyTrash?: () => void;
}

export function NotesCollectionView({
  title,
  subtitle,
  view,
  notes,
  allNotes,
  notebooks,
  folders,
  tags,
  viewMode,
  breadcrumbs,
  canGoBack,
  canGoForward,
  backLabel,
  highlightedNoteId,
  recentMode = 'edited',
  onChangeRecentMode,
  onBack,
  onForward,
  onChangeViewMode,
  onOpenNote,
  onOpenFolder,
  onCreateNote,
  onCreateFolderHere,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onDuplicateNote,
  onRequestMoveNotes,
  onDropMoveNotes,
  onTrashNote,
  onRestoreNote,
  onDeleteForever,
  onBulkPin,
  onBulkArchive,
  onBulkTrash,
  onBulkRestore,
  onBulkDeleteForever,
  onEmptyTrash,
}: NotesCollectionViewProps) {
  const [sortBy, setSortBy] = useState<SortOption>('updatedAt');
  const [searchText, setSearchText] = useState('');
  const [filterNotebookId, setFilterNotebookId] = useState('');
  const [filterTagId, setFilterTagId] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [dropFolderId, setDropFolderId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const isTrash = view.type === 'trash';
  const isArchive = view.type === 'archive';
  const isRecent = view.type === 'recent';

  // Reset transient selection and scoped search when switching views
  const viewKey = 'id' in view ? `${view.type}:${view.id}` : view.type;
  useEffect(() => {
    setSelectedIds(new Set());
    setLastClickedId(null);
    setSearchText('');
    setFilterNotebookId('');
    setFilterTagId('');
    setDateFilter('all');
    setOnlyFavorites(false);
    setAddingFolder(false);
    setOpenMenuId(null);
  }, [viewKey]);

  useEffect(() => {
    if (!openMenuId) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [openMenuId]);

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const childFolders = useMemo(() => {
    if (view.type === 'notebook') {
      return folders
        .filter((f) => f.notebookId === view.id && !f.parentFolderId)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    }
    if (view.type === 'folder') {
      return folders
        .filter((f) => f.parentFolderId === view.id)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    }
    return [];
  }, [view, folders]);

  const filteredNotes = useMemo(() => {
    let list = notes.slice();
    const q = searchText.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (n) =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.contentText || '').toLowerCase().includes(q) ||
          (n.excerpt || '').toLowerCase().includes(q),
      );
    }
    if (filterNotebookId) list = list.filter((n) => n.notebookId === filterNotebookId);
    if (filterTagId) list = list.filter((n) => n.tagIds.includes(filterTagId));
    if (onlyFavorites) list = list.filter((n) => n.isFavorite);
    if (dateFilter !== 'all') {
      const now = Date.now();
      const cutoff =
        dateFilter === 'today'
          ? now - 24 * 60 * 60 * 1000
          : dateFilter === 'week'
            ? now - 7 * 24 * 60 * 60 * 1000
            : now - 30 * 24 * 60 * 60 * 1000;
      list = list.filter((n) => timestampToMillis(n.updatedAt) >= cutoff);
    }

    if (isRecent && recentMode === 'viewed') {
      return list;
    }

    return list.sort((a, b) => {
      if (!isTrash && !isArchive && a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      switch (sortBy) {
        case 'createdAt':
          return timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt);
        case 'titleAsc':
          return (a.title || 'Untitled').localeCompare(b.title || 'Untitled');
        case 'titleDesc':
          return (b.title || 'Untitled').localeCompare(a.title || 'Untitled');
        case 'sortOrder':
          return (a.sortOrder || 0) - (b.sortOrder || 0);
        case 'updatedAt':
        default:
          return timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt);
      }
    });
  }, [notes, searchText, filterNotebookId, filterTagId, dateFilter, onlyFavorites, sortBy, isTrash, isArchive, isRecent, recentMode]);

  const orderedIds = useMemo(() => filteredNotes.map((n) => n.id), [filteredNotes]);
  const hasActiveFilters = Boolean(searchText.trim() || filterNotebookId || filterTagId || dateFilter !== 'all' || onlyFavorites);

  const clearFilters = () => {
    setSearchText('');
    setFilterNotebookId('');
    setFilterTagId('');
    setDateFilter('all');
    setOnlyFavorites(false);
  };

  const toggleSelect = (noteId: string, shiftKey: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (shiftKey && lastClickedId) {
        const a = orderedIds.indexOf(lastClickedId);
        const b = orderedIds.indexOf(noteId);
        if (a !== -1 && b !== -1) {
          const [start, end] = a < b ? [a, b] : [b, a];
          for (let i = start; i <= end; i++) next.add(orderedIds[i]);
          return next;
        }
      }
      if (next.has(noteId)) next.delete(noteId);
      else next.add(noteId);
      return next;
    });
    setLastClickedId(noteId);
  };

  const allSelected = filteredNotes.length > 0 && selectedIds.size === filteredNotes.length;
  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(orderedIds));
  };

  const handleDragStartNote = (e: React.DragEvent, noteId: string) => {
    const ids = selectedIds.has(noteId) ? Array.from(selectedIds) : [noteId];
    e.dataTransfer.setData('application/x-folio-note', JSON.stringify(ids));
    e.dataTransfer.effectAllowed = 'move';
  };

  const searchPlaceholder =
    view.type === 'notebook'
      ? 'Search in this notebook…'
      : view.type === 'folder'
        ? 'Search in this folder…'
        : 'Filter notes…';

  const renderMetadata = (note: Note) => {
    const noteTags = note.tagIds.map((id) => tagMap.get(id)).filter(Boolean) as Tag[];
    const pathText = view.type !== 'folder' ? formatLocationPath(note, notebooks, folders) : '';

    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-ink-faint tabular-nums">
        <span>{formatRelativeDate(isTrash ? note.trashedAt || note.updatedAt : note.updatedAt)}</span>
        {pathText && (
          <>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[260px]" title={pathText}>
              {pathText}
            </span>
          </>
        )}
        {note.wordCount > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>{note.wordCount} words</span>
          </>
        )}
        {noteTags.slice(0, 3).map((t) => (
          <span key={t.id} className="inline-flex items-center gap-1 text-ink-muted">
            <span aria-hidden="true">·</span>
            <span className="w-1.5 h-1.5 rounded-[2px] inline-block" style={{ backgroundColor: t.color }} />
            <span>{t.name}</span>
          </span>
        ))}
      </div>
    );
  };

  const renderActions = (note: Note) => (
    <div
      className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity relative"
      onClick={(e) => e.stopPropagation()}
    >
      {isTrash ? (
        <>
          <IconButton size="sm" onClick={() => onRestoreNote(note)} title="Restore note" aria-label="Restore note">
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
          </IconButton>
          <IconButton
            size="sm"
            onClick={() => onDeleteForever(note)}
            title="Delete permanently"
            aria-label="Delete permanently"
            className="hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
          </IconButton>
        </>
      ) : (
        <>
          <IconButton
            size="sm"
            onClick={() => onTogglePin(note)}
            title={note.isPinned ? 'Unpin' : 'Pin'}
            aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
            className={note.isPinned ? 'text-accent opacity-100' : ''}
          >
            <Pin className={`w-3.5 h-3.5 ${note.isPinned ? 'fill-current' : ''}`} strokeWidth={1.6} />
          </IconButton>
          <IconButton
            size="sm"
            onClick={() => onToggleFavorite(note)}
            title={note.isFavorite ? 'Remove favorite' : 'Favorite'}
            aria-label={note.isFavorite ? 'Remove favorite' : 'Favorite note'}
            className={note.isFavorite ? 'text-amber-600 dark:text-amber-400 opacity-100' : ''}
          >
            <Star className={`w-3.5 h-3.5 ${note.isFavorite ? 'fill-current' : ''}`} strokeWidth={1.6} />
          </IconButton>
          <div className="relative" ref={openMenuId === note.id ? menuRef : undefined}>
            <IconButton
              size="sm"
              active={openMenuId === note.id}
              onClick={() => setOpenMenuId((prev) => (prev === note.id ? null : note.id))}
              title="More actions"
              aria-label="More actions"
            >
              <MoreHorizontal className="w-3.5 h-3.5" strokeWidth={1.6} />
            </IconButton>
            {openMenuId === note.id && (
              <div className="absolute right-0 mt-1 w-44 rounded-lg bg-surface border border-border-strong shadow-xl py-1 z-40 text-[12.5px] folio-fade-in">
                <button
                  type="button"
                  onClick={() => {
                    onRequestMoveNotes([note.id], `“${note.title || 'Untitled Note'}”`, note.notebookId, note.folderId);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-1.5 text-left text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <FolderInput className="w-3.5 h-3.5 text-ink-faint" />
                  Move to…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateNote(note);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-1.5 text-left text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-ink-faint" />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleArchive(note);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-1.5 text-left text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  {note.isArchived ? (
                    <ArchiveRestore className="w-3.5 h-3.5 text-ink-faint" />
                  ) : (
                    <Archive className="w-3.5 h-3.5 text-ink-faint" />
                  )}
                  {note.isArchived ? 'Unarchive' : 'Archive'}
                </button>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  onClick={() => {
                    onTrashNote(note);
                    setOpenMenuId(null);
                  }}
                  className="w-full px-3 py-1.5 text-left text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Move to Trash
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );

  const renderCheckbox = (noteId: string) => {
    const checked = selectedIds.has(noteId);
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggleSelect(noteId, e.shiftKey);
        }}
        aria-label={checked ? 'Deselect note' : 'Select note'}
        className={`mt-1 w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer transition-opacity ${
          checked
            ? 'bg-accent border-accent text-accent-ink opacity-100'
            : `border-border-strong bg-transparent hover:border-accent ${
                selectedIds.size > 0 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
              }`
        }`}
      >
        {checked && <Check className="w-3 h-3" strokeWidth={2.2} />}
      </button>
    );
  };

  const selectedArray = Array.from(selectedIds);

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-5 folio-fade-in">
      {/* Contextual Breadcrumbs + Back/Forward */}
      <Breadcrumbs
        items={breadcrumbs}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        backLabel={backLabel}
        onBack={onBack}
        onForward={onForward}
      />

      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-0.5">
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
          <p className="text-[12.5px] text-ink-faint tabular-nums">
            {subtitle ? `${subtitle} · ` : ''}
            {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'}
            {childFolders.length > 0 ? ` · ${childFolders.length} ${childFolders.length === 1 ? 'folder' : 'folders'}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isRecent && onChangeRecentMode && (
            <div className="flex items-center rounded-md border border-border p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => onChangeRecentMode('edited')}
                className={`px-2.5 h-7 rounded-[4px] cursor-pointer ${
                  recentMode === 'edited' ? 'bg-surface-active text-ink font-medium' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Edited
              </button>
              <button
                type="button"
                onClick={() => onChangeRecentMode('viewed')}
                className={`px-2.5 h-7 rounded-[4px] cursor-pointer ${
                  recentMode === 'viewed' ? 'bg-surface-active text-ink font-medium' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Viewed
              </button>
            </div>
          )}

          {isTrash && notes.length > 0 && onEmptyTrash && (
            <Button variant="danger" size="sm" onClick={onEmptyTrash}>
              <Trash2 className="w-3.5 h-3.5" />
              Empty Trash
            </Button>
          )}

          {(view.type === 'notebook' || view.type === 'folder') && onCreateFolderHere && (
            <Button variant="secondary" onClick={() => setAddingFolder(true)}>
              <FolderPlus className="w-3.5 h-3.5" />
              Folder
            </Button>
          )}

          {!isTrash && !isArchive && (
            <Button variant="primary" onClick={onCreateNote}>
              <Plus className="w-3.5 h-3.5" />
              New note
            </Button>
          )}
        </div>
      </header>

      {/* Inline Folder / Subfolder Navigation Strip */}
      {(childFolders.length > 0 || addingFolder) && (
        <section className="space-y-2 pb-1">
          <div className="flex flex-wrap items-center gap-2">
            {childFolders.map((fld) => {
              const count = getSubtreeNoteCount(fld.id, folders, allNotes);
              const isDrop = dropFolderId === fld.id;
              return (
                <button
                  key={fld.id}
                  type="button"
                  onClick={() => onOpenFolder(fld.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropFolderId(fld.id);
                  }}
                  onDragLeave={() => {
                    if (dropFolderId === fld.id) setDropFolderId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropFolderId(null);
                    const raw = e.dataTransfer.getData('application/x-folio-note');
                    if (!raw) return;
                    try {
                      const parsed = JSON.parse(raw);
                      const ids = Array.isArray(parsed) ? parsed : [String(parsed)];
                      onDropMoveNotes(ids, fld.notebookId, fld.id);
                    } catch {
                      // ignore
                    }
                  }}
                  className={`inline-flex items-center gap-2 h-9 px-3 rounded-md border text-[13px] cursor-pointer transition-colors ${
                    isDrop
                      ? 'bg-accent-soft border-accent text-accent'
                      : 'bg-surface border-border hover:border-border-strong text-ink'
                  }`}
                >
                  <FolderIcon className="w-3.5 h-3.5 text-ink-faint shrink-0" strokeWidth={1.6} />
                  <span className="truncate max-w-[180px]">{fld.name}</span>
                  <span className="text-[11px] tabular-nums text-ink-faint">{count}</span>
                </button>
              );
            })}

            {addingFolder && onCreateFolderHere && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newFolderName.trim()) return;
                  onCreateFolderHere(newFolderName.trim());
                  setNewFolderName('');
                  setAddingFolder(false);
                }}
                className="inline-flex items-center gap-1.5"
              >
                <input
                  autoFocus
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setNewFolderName('');
                      setAddingFolder(false);
                    }
                  }}
                  onBlur={() => {
                    if (!newFolderName.trim()) setAddingFolder(false);
                  }}
                  placeholder={view.type === 'folder' ? 'Subfolder name…' : 'Folder name…'}
                  className="h-9 w-44 px-2.5 text-[13px] rounded-md bg-surface border border-accent text-ink focus:outline-none"
                />
                <Button type="submit" size="sm" variant="primary" disabled={!newFolderName.trim()}>
                  Add
                </Button>
              </form>
            )}
          </div>
        </section>
      )}

      {/* Scoped Search & Filter Toolbar */}
      <div className="space-y-2.5 pb-3 border-b border-border">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-ink-faint absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full h-8 pl-8 pr-7 text-[12.5px] rounded-md bg-surface border border-border text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {filteredNotes.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="h-7 px-2 rounded text-[11.5px] text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer mr-1"
              >
                {allSelected ? 'Clear selection' : 'Select all'}
              </button>
            )}
            {(
              [
                { mode: 'list', icon: List, label: 'List view' },
                { mode: 'grid', icon: Grid, label: 'Grid view' },
                { mode: 'compact', icon: LayoutList, label: 'Compact view' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <IconButton
                  key={item.mode}
                  size="sm"
                  active={viewMode === item.mode}
                  onClick={() => onChangeViewMode(item.mode)}
                  aria-label={item.label}
                  title={item.label}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={1.6} />
                </IconButton>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!(isRecent && recentMode === 'viewed') && (
            <SelectInput value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)} aria-label="Sort notes">
              <option value="updatedAt">Recently modified</option>
              <option value="createdAt">Created date</option>
              <option value="titleAsc">Title (A–Z)</option>
              <option value="titleDesc">Title (Z–A)</option>
              <option value="sortOrder">Custom order</option>
            </SelectInput>
          )}

          <SelectInput value={dateFilter} onChange={(e) => setDateFilter(e.target.value as DateFilter)} aria-label="Filter by date">
            <option value="all">Any date</option>
            <option value="today">Past 24 hours</option>
            <option value="week">Past 7 days</option>
            <option value="month">Past 30 days</option>
          </SelectInput>

          {view.type !== 'notebook' && view.type !== 'folder' && notebooks.length > 0 && (
            <SelectInput value={filterNotebookId} onChange={(e) => setFilterNotebookId(e.target.value)} aria-label="Filter by notebook">
              <option value="">All notebooks</option>
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title}
                </option>
              ))}
            </SelectInput>
          )}

          {view.type !== 'tag' && tags.length > 0 && (
            <SelectInput value={filterTagId} onChange={(e) => setFilterTagId(e.target.value)} aria-label="Filter by tag">
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </SelectInput>
          )}

          {view.type !== 'favorites' && !isTrash && (
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`h-8 px-2.5 text-[12px] rounded-md border cursor-pointer whitespace-nowrap ${
                onlyFavorites
                  ? 'bg-accent-soft border-accent/40 text-accent font-medium'
                  : 'border-border text-ink-muted hover:text-ink hover:border-border-strong'
              }`}
            >
              Favorites
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-8 px-2 text-[12px] text-accent hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Contextual Bulk Action Bar */}
      {selectedArray.length > 0 && (
        <div className="px-3 py-2 rounded-lg bg-surface border border-border-strong flex flex-wrap items-center justify-between gap-3 text-[12.5px] folio-fade-in">
          <div className="flex items-center gap-2">
            <span className="font-medium text-ink tabular-nums">{selectedArray.length} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-ink-faint hover:text-ink cursor-pointer"
            >
              Deselect
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {isTrash ? (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onBulkRestore(selectedArray);
                    setSelectedIds(new Set());
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    onBulkDeleteForever(selectedArray);
                    setSelectedIds(new Set());
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete forever
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onRequestMoveNotes(selectedArray, `${selectedArray.length} notes`);
                    setSelectedIds(new Set());
                  }}
                >
                  <FolderInput className="w-3.5 h-3.5" />
                  Move
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onBulkPin(selectedArray, true);
                    setSelectedIds(new Set());
                  }}
                >
                  <Pin className="w-3.5 h-3.5" />
                  Pin
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onBulkArchive(selectedArray, !isArchive);
                    setSelectedIds(new Set());
                  }}
                >
                  {isArchive ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                  {isArchive ? 'Unarchive' : 'Archive'}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    onBulkTrash(selectedArray);
                    setSelectedIds(new Set());
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Trash
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {filteredNotes.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <p className="text-[15px] font-medium text-ink">
            {hasActiveFilters
              ? 'No matching notes'
              : isTrash
                ? 'Trash is empty'
                : isArchive
                  ? 'No archived notes'
                  : view.type === 'notebook'
                    ? 'This notebook is ready for your first note'
                    : view.type === 'folder'
                      ? 'This folder is empty'
                      : 'No notes here yet'}
          </p>
          <p className="text-[13px] text-ink-faint max-w-sm mx-auto">
            {hasActiveFilters
              ? 'Try clearing your search or adjusting the active filters.'
              : isTrash
                ? 'Deleted notes remain here until you restore them or delete them permanently.'
                : isArchive
                  ? 'Archive finished projects or older notes to keep your workspace calm.'
                  : 'Create a note here or drag existing notes onto this location in the sidebar.'}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
            {!isTrash && !isArchive && (
              <Button variant="primary" onClick={onCreateNote}>
                <Plus className="w-3.5 h-3.5" />
                New note
              </Button>
            )}
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-4 pt-1">
          {filteredNotes.map((note) => {
            const isHighlighted = highlightedNoteId === note.id || selectedIds.has(note.id);
            return (
              <div
                key={note.id}
                draggable={!isTrash}
                onDragStart={(e) => handleDragStartNote(e, note.id)}
                onClick={() => !isTrash && onOpenNote(note.id, orderedIds)}
                className={`group rounded-lg bg-surface border p-4 flex flex-col justify-between gap-4 ${
                  isHighlighted ? 'border-accent/60 bg-accent-soft/20' : 'border-border'
                } ${isTrash ? '' : 'hover:border-border-strong cursor-pointer'}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[14.5px] font-semibold text-ink leading-snug line-clamp-2 flex-1">
                      {note.title || 'Untitled Note'}
                    </h3>
                    {renderCheckbox(note.id)}
                  </div>
                  <p className="text-[12.5px] text-ink-muted line-clamp-3 leading-relaxed">
                    {note.excerpt || 'Empty note'}
                  </p>
                </div>
                <div className="flex items-end justify-between gap-2 pt-2 border-t border-border/60">
                  <div className="min-w-0 flex-1">{renderMetadata(note)}</div>
                  {renderActions(note)}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'compact' ? (
        <div className="divide-y divide-border/80">
          {filteredNotes.map((note) => {
            const isHighlighted = highlightedNoteId === note.id || selectedIds.has(note.id);
            return (
              <div
                key={note.id}
                draggable={!isTrash}
                onDragStart={(e) => handleDragStartNote(e, note.id)}
                onClick={() => !isTrash && onOpenNote(note.id, orderedIds)}
                className={`group py-2 px-2 -mx-2 rounded-md flex items-center justify-between gap-3 ${
                  isHighlighted ? 'bg-accent-soft/35' : ''
                } ${isTrash ? '' : 'hover:bg-surface-hover/65 cursor-pointer'}`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {renderCheckbox(note.id)}
                  <span className="text-[13.5px] font-medium text-ink truncate shrink-0 max-w-[50%]">
                    {note.title || 'Untitled Note'}
                  </span>
                  <span className="hidden md:inline text-[12px] text-ink-faint truncate">
                    {note.excerpt}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11.5px] text-ink-faint tabular-nums whitespace-nowrap">
                    {formatRelativeDate(isTrash ? note.trashedAt || note.updatedAt : note.updatedAt)}
                  </span>
                  {renderActions(note)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="divide-y divide-border/80">
          {filteredNotes.map((note) => {
            const isHighlighted = highlightedNoteId === note.id || selectedIds.has(note.id);
            return (
              <div
                key={note.id}
                draggable={!isTrash}
                onDragStart={(e) => handleDragStartNote(e, note.id)}
                onClick={() => !isTrash && onOpenNote(note.id, orderedIds)}
                className={`group py-3.5 px-2 -mx-2 rounded-md flex items-start justify-between gap-3 ${
                  isHighlighted ? 'bg-accent-soft/35' : ''
                } ${isTrash ? '' : 'hover:bg-surface-hover/65 cursor-pointer'}`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {renderCheckbox(note.id)}
                  <div className="space-y-1 min-w-0 flex-1">
                    <h3 className="text-[15px] font-semibold text-ink tracking-[-0.01em] truncate">
                      {note.title || 'Untitled Note'}
                    </h3>
                    {note.excerpt && (
                      <p className="text-[13px] text-ink-muted line-clamp-2 leading-relaxed max-w-2xl">
                        {note.excerpt}
                      </p>
                    )}
                    {renderMetadata(note)}
                  </div>
                </div>
                {renderActions(note)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
