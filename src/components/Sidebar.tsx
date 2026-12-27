import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Bell,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  FilePlus2,
  FileText,
  Folder as FolderIcon,
  FolderInput,
  FolderPlus,
  Home,
  LogOut,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  Pin,
  Plus,
  Search,
  Settings,
  SquarePen,
  Star,
  Sun,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { TAG_PALETTE } from '../lib/constants';
import { getDescendantFolderIds, getFolderAncestorChain, getSubtreeNoteCount } from '../lib/navigation';
import { NotebookIcon } from './NotebookIcon';
import { IconButton } from './ui';
import type { Folder, Note, Notebook, Tag, TaskItem, ThemeMode, UserProfile, WorkspaceView } from '../types';

interface SidebarProps {
  profile: UserProfile | null;
  theme: ThemeMode;
  activeView: WorkspaceView;
  activeNoteId: string | null;
  notebooks: Notebook[];
  folders: Folder[];
  tags: Tag[];
  notes: Note[];
  tasks: TaskItem[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCollapse: () => void;
  onToggleTheme: () => void;
  onSelectView: (view: WorkspaceView) => void;
  onQuickCreateNote: (opts?: { notebookId?: string | null; folderId?: string | null }) => void;
  onOpenQuickCapture: () => void;
  onOpenCreateNotebookModal: () => void;
  onOpenEditNotebookModal: (nb: Notebook) => void;
  onOpenSearch: () => void;
  onCreateFolder: (name: string, notebookId: string, parentFolderId?: string | null) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onRequestMoveFolder: (folder: Folder) => void;
  onRequestDeleteFolder: (folder: Folder) => void;
  onDropMoveNotes: (noteIds: string[], notebookId: string | null, folderId: string | null) => void;
  onDropMoveFolder: (folderId: string, targetNotebookId: string, targetParentFolderId: string | null) => void;
  onReorderNotebooks: (orderedIds: string[]) => void;
  onToggleFavoriteNotebook: (nb: Notebook) => void;
  onToggleArchiveNotebook: (nb: Notebook) => void;
  onRequestDeleteNotebook: (nb: Notebook) => void;
  onCreateTag: (name: string, color: string) => void;
  onSignOut: () => void;
}

type ContextMenuState =
  | { kind: 'notebook'; notebook: Notebook; top: number; left: number }
  | { kind: 'folder'; folder: Folder; top: number; left: number };

export function Sidebar({
  profile,
  theme,
  activeView,
  activeNoteId,
  notebooks,
  folders,
  tags,
  notes,
  tasks,
  mobileOpen,
  onCloseMobile,
  onCollapse,
  onToggleTheme,
  onSelectView,
  onQuickCreateNote,
  onOpenQuickCapture,
  onOpenCreateNotebookModal,
  onOpenEditNotebookModal,
  onOpenSearch,
  onCreateFolder,
  onRenameFolder,
  onRequestMoveFolder,
  onRequestDeleteFolder,
  onDropMoveNotes,
  onDropMoveFolder,
  onReorderNotebooks,
  onToggleFavoriteNotebook,
  onToggleArchiveNotebook,
  onRequestDeleteNotebook,
  onCreateTag,
  onSignOut,
}: SidebarProps) {
  const [sectionsOpen, setSectionsOpen] = useState({
    workspace: true,
    library: true,
    tags: true,
    productivity: true,
    archivedNotebooks: false,
  });
  const [expandedNotebooks, setExpandedNotebooks] = useState<Record<string, boolean>>({});
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});

  const [addingFolderTarget, setAddingFolderTarget] = useState<{ notebookId: string; parentFolderId: string | null } | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState('');

  const [addingTag, setAddingTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_PALETTE[0]);

  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const quickMenuRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  const activeNotes = useMemo(() => notes.filter((n) => !n.isTrashed && !n.isArchived), [notes]);
  const archivedCount = useMemo(
    () => notes.filter((n) => !n.isTrashed && n.isArchived).length,
    [notes],
  );
  const trashedCount = useMemo(() => notes.filter((n) => n.isTrashed).length, [notes]);
  const openTasksCount = useMemo(() => tasks.filter((t) => !t.isCompleted).length, [tasks]);
  const upcomingRemindersCount = useMemo(
    () => tasks.filter((t) => !t.isCompleted && Boolean(t.reminderAt)).length,
    [tasks],
  );
  const favoriteCount = useMemo(() => activeNotes.filter((n) => n.isFavorite).length, [activeNotes]);
  const pinnedCount = useMemo(() => activeNotes.filter((n) => n.isPinned).length, [activeNotes]);

  const sortedActiveNotebooks = useMemo(
    () =>
      notebooks
        .filter((nb) => !nb.isArchived)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)),
    [notebooks],
  );
  const sortedArchivedNotebooks = useMemo(
    () =>
      notebooks
        .filter((nb) => nb.isArchived)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)),
    [notebooks],
  );

  // Auto-expand ancestor notebook & folders for active view or active note
  useEffect(() => {
    const activeNote = activeNoteId ? notes.find((n) => n.id === activeNoteId) : null;
    const targetNbId =
      activeNote?.notebookId ||
      (activeView.type === 'notebook'
        ? activeView.id
        : activeView.type === 'folder'
          ? folders.find((f) => f.id === activeView.id)?.notebookId
          : null);
    const targetFolderId =
      activeNote?.folderId || (activeView.type === 'folder' ? activeView.id : null);

    if (targetNbId) {
      setExpandedNotebooks((prev) => (prev[targetNbId] ? prev : { ...prev, [targetNbId]: true }));
    }
    if (targetFolderId) {
      const chain = getFolderAncestorChain(targetFolderId, folders);
      if (chain.length > 0) {
        setExpandedFolders((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const f of chain) {
            if (!next[f.id]) {
              next[f.id] = true;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    }
  }, [activeNoteId, activeView, notes, folders]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!quickMenuOpen && !contextMenu) return;
    const onDown = (e: MouseEvent) => {
      if (quickMenuOpen && quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setQuickMenuOpen(false);
      }
      if (contextMenu && contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickMenuOpen(false);
        setContextMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [quickMenuOpen, contextMenu]);

  const isSelected = (v: WorkspaceView) => {
    if (activeNoteId) return false;
    if (activeView.type !== v.type) return false;
    if ('id' in activeView && 'id' in v) return activeView.id === v.id;
    return true;
  };

  const navClass = (selected: boolean) =>
    `w-full h-[30px] flex items-center justify-between gap-2 px-2 rounded-md text-[13px] cursor-pointer ${
      selected
        ? 'bg-surface-active text-ink font-medium'
        : 'text-ink-muted hover:bg-surface-hover hover:text-ink'
    }`;

  const handleNav = (v: WorkspaceView) => {
    onSelectView(v);
    onCloseMobile();
  };

  const openNotebookMenu = (e: React.MouseEvent, notebook: Notebook) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setContextMenu({
      kind: 'notebook',
      notebook,
      top: Math.min(rect.bottom + 4, window.innerHeight - 290),
      left: Math.min(Math.max(8, rect.left), window.innerWidth - 210),
    });
  };

  const openFolderMenu = (e: React.MouseEvent, folder: Folder) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setContextMenu({
      kind: 'folder',
      folder,
      top: Math.min(rect.bottom + 4, window.innerHeight - 250),
      left: Math.min(Math.max(8, rect.left), window.innerWidth - 205),
    });
  };

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim() || !addingFolderTarget) return;
    onCreateFolder(newFolderName.trim(), addingFolderTarget.notebookId, addingFolderTarget.parentFolderId);
    setExpandedNotebooks((prev) => ({ ...prev, [addingFolderTarget.notebookId]: true }));
    if (addingFolderTarget.parentFolderId) {
      setExpandedFolders((prev) => ({ ...prev, [addingFolderTarget.parentFolderId!]: true }));
    }
    setNewFolderName('');
    setAddingFolderTarget(null);
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    onCreateTag(newTagName.trim(), newTagColor);
    setNewTagName('');
    setAddingTag(false);
  };

  const handleDropOnTarget = (e: React.DragEvent, targetNotebookId: string, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetKey(null);

    const noteData = e.dataTransfer.getData('application/x-folio-note');
    if (noteData) {
      try {
        const parsed = JSON.parse(noteData);
        const ids = Array.isArray(parsed) ? parsed : [String(parsed)];
        onDropMoveNotes(ids, targetNotebookId, targetFolderId);
      } catch {
        // ignore invalid payload
      }
      return;
    }

    const draggedFolderId = e.dataTransfer.getData('application/x-folio-folder');
    if (draggedFolderId) {
      if (draggedFolderId === targetFolderId) return;
      if (targetFolderId && getDescendantFolderIds(draggedFolderId, folders).includes(targetFolderId)) return;
      onDropMoveFolder(draggedFolderId, targetNotebookId, targetFolderId);
      return;
    }

    const draggedNbId = e.dataTransfer.getData('application/x-folio-notebook');
    if (draggedNbId && targetFolderId === null && draggedNbId !== targetNotebookId) {
      const ids = sortedActiveNotebooks.map((n) => n.id);
      const fromIdx = ids.indexOf(draggedNbId);
      const toIdx = ids.indexOf(targetNotebookId);
      if (fromIdx === -1 || toIdx === -1) return;
      ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, draggedNbId);
      onReorderNotebooks(ids);
    }
  };

  const moveNotebookStep = (nbId: string, dir: -1 | 1) => {
    const ids = sortedActiveNotebooks.map((n) => n.id);
    const idx = ids.indexOf(nbId);
    const nextIdx = idx + dir;
    if (idx === -1 || nextIdx < 0 || nextIdx >= ids.length) return;
    [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];
    onReorderNotebooks(ids);
  };

  const SectionToggle = ({
    label,
    isOpen,
    onToggle,
    action,
  }: {
    label: string;
    isOpen: boolean;
    onToggle: () => void;
    action?: React.ReactNode;
  }) => (
    <div className="px-1.5 flex items-center justify-between gap-1">
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 text-[10.5px] font-semibold tracking-[0.06em] uppercase text-ink-faint hover:text-ink-muted cursor-pointer"
      >
        {isOpen ? <ChevronDown className="w-2.5 h-2.5" /> : <ChevronRight className="w-2.5 h-2.5" />}
        <span>{label}</span>
      </button>
      {action}
    </div>
  );

  const renderFolderBranch = (notebookId: string, parentId: string | null, depth: number) => {
    const children = folders
      .filter((f) => f.notebookId === notebookId && (f.parentFolderId || null) === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

    const showInlineAddHere =
      addingFolderTarget &&
      addingFolderTarget.notebookId === notebookId &&
      (addingFolderTarget.parentFolderId || null) === parentId;

    if (children.length === 0 && !showInlineAddHere) return null;

    return (
      <div className="space-y-px">
        {children.map((folder) => {
          const hasChildren = folders.some((f) => f.parentFolderId === folder.id);
          const isOpen = Boolean(expandedFolders[folder.id]);
          const folderCount = getSubtreeNoteCount(folder.id, folders, notes);
          const selected = isSelected({ type: 'folder', id: folder.id });
          const isDropTarget = dropTargetKey === `fld:${folder.id}`;

          return (
            <div key={folder.id}>
              {renamingFolderId === folder.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (renameFolderValue.trim()) onRenameFolder(folder.id, renameFolderValue.trim());
                    setRenamingFolderId(null);
                  }}
                  style={{ paddingLeft: `${Math.min(depth * 14 + 14, 68)}px` }}
                  className="pr-1.5 py-0.5"
                >
                  <input
                    autoFocus
                    type="text"
                    value={renameFolderValue}
                    onChange={(e) => setRenameFolderValue(e.target.value)}
                    onBlur={() => {
                      if (renameFolderValue.trim()) onRenameFolder(folder.id, renameFolderValue.trim());
                      setRenamingFolderId(null);
                    }}
                    className="w-full h-7 px-2 text-[12px] rounded-md bg-surface border border-accent text-ink focus:outline-none"
                  />
                </form>
              ) : (
                <div
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    e.dataTransfer.setData('application/x-folio-folder', folder.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDropTargetKey(`fld:${folder.id}`);
                  }}
                  onDragLeave={() => {
                    if (dropTargetKey === `fld:${folder.id}`) setDropTargetKey(null);
                  }}
                  onDrop={(e) => handleDropOnTarget(e, notebookId, folder.id)}
                  onContextMenu={(e) => openFolderMenu(e, folder)}
                  className={`group h-[28px] flex items-center gap-1 pr-1 rounded-md text-[12.5px] ${
                    isDropTarget
                      ? 'bg-accent-soft ring-1 ring-accent text-accent'
                      : selected
                        ? 'bg-surface-active text-ink font-medium'
                        : 'text-ink-muted hover:bg-surface-hover hover:text-ink'
                  }`}
                  style={{ paddingLeft: `${Math.min(depth * 14 + 14, 68)}px` }}
                >
                  <button
                    type="button"
                    onClick={() => setExpandedFolders((p) => ({ ...p, [folder.id]: !p[folder.id] }))}
                    className="p-0.5 rounded hover:bg-border/70 shrink-0 cursor-pointer text-ink-faint"
                    aria-label={isOpen ? 'Collapse folder' : 'Expand folder'}
                  >
                    {hasChildren ? (
                      isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />
                    ) : (
                      <span className="w-3 h-3 block" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav({ type: 'folder', id: folder.id })}
                    className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                  >
                    <FolderIcon className="w-3.5 h-3.5 shrink-0 text-ink-faint" strokeWidth={1.6} />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <span className="text-[11px] tabular-nums text-ink-faint group-hover:hidden pr-1">
                    {folderCount > 0 ? folderCount : ''}
                  </span>
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => openFolderMenu(e, folder)}
                      title="Folder options"
                      aria-label={`Options for ${folder.name}`}
                      className="p-0.5 rounded hover:bg-border text-ink-faint hover:text-ink cursor-pointer"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
              {isOpen && renderFolderBranch(notebookId, folder.id, depth + 1)}
            </div>
          );
        })}

        {showInlineAddHere && (
          <form
            onSubmit={handleAddFolder}
            style={{ paddingLeft: `${Math.min(depth * 14 + 26, 76)}px` }}
            className="pr-2 py-1"
          >
            <input
              autoFocus
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onBlur={() => !newFolderName.trim() && setAddingFolderTarget(null)}
              placeholder={parentId ? 'Subfolder name…' : 'Folder name…'}
              className="w-full h-7 px-2 text-[12px] rounded-md bg-surface border border-accent text-ink focus:outline-none"
            />
          </form>
        )}
      </div>
    );
  };

  const renderNotebookRow = (nb: Notebook, isArchivedSection = false) => {
    const isOpen = expandedNotebooks[nb.id] ?? false;
    const count = activeNotes.filter((n) => n.notebookId === nb.id).length;
    const selected = isSelected({ type: 'notebook', id: nb.id });
    const isDropTarget = dropTargetKey === `nb:${nb.id}`;
    const hasFolders = folders.some((f) => f.notebookId === nb.id && !f.parentFolderId);

    return (
      <div key={nb.id}>
        <div
          draggable={!isArchivedSection}
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-folio-notebook', nb.id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDropTargetKey(`nb:${nb.id}`);
          }}
          onDragLeave={() => {
            if (dropTargetKey === `nb:${nb.id}`) setDropTargetKey(null);
          }}
          onDrop={(e) => handleDropOnTarget(e, nb.id, null)}
          onContextMenu={(e) => openNotebookMenu(e, nb)}
          className={`group h-[30px] flex items-center gap-1 px-1 rounded-md text-[13px] ${
            isDropTarget
              ? 'bg-accent-soft ring-1 ring-accent text-accent'
              : selected
                ? 'bg-surface-active text-ink font-medium'
                : 'text-ink-muted hover:bg-surface-hover hover:text-ink'
          } ${isArchivedSection ? 'opacity-70' : ''}`}
        >
          <button
            type="button"
            onClick={() => setExpandedNotebooks((p) => ({ ...p, [nb.id]: !isOpen }))}
            className="p-0.5 rounded hover:bg-border/70 shrink-0 cursor-pointer text-ink-faint"
            aria-label={isOpen ? 'Collapse notebook' : 'Expand notebook'}
          >
            {hasFolders ? (
              isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />
            ) : (
              <span className="w-3 h-3 block" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleNav({ type: 'notebook', id: nb.id })}
            className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            <NotebookIcon icon={nb.icon} color={nb.accentColor} />
            <span className="truncate">{nb.title}</span>
          </button>
          <span className="text-[11px] tabular-nums text-ink-faint group-hover:hidden pr-1">
            {count > 0 ? count : ''}
          </span>
          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setExpandedNotebooks((p) => ({ ...p, [nb.id]: true }));
                setAddingFolderTarget({ notebookId: nb.id, parentFolderId: null });
              }}
              title="New folder"
              aria-label={`New folder in ${nb.title}`}
              className="p-0.5 rounded hover:bg-border text-ink-faint hover:text-ink cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => openNotebookMenu(e, nb)}
              title="Notebook options"
              aria-label={`Options for ${nb.title}`}
              className="p-0.5 rounded hover:bg-border text-ink-faint hover:text-ink cursor-pointer"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        {(isOpen || (addingFolderTarget?.notebookId === nb.id && !addingFolderTarget.parentFolderId)) &&
          renderFolderBranch(nb.id, null, 1)}
      </div>
    );
  };

  const sidebarContent = (
    <aside className="w-[252px] h-full flex flex-col bg-sidebar border-r border-border select-none shrink-0">
      {/* Calm brand + Quick Create menu */}
      <div className="h-12 px-3 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => handleNav({ type: 'dashboard' })}
          className="px-1.5 font-display text-[17px] font-semibold tracking-tight text-ink whitespace-nowrap cursor-pointer"
        >
          Folio
        </button>
        <div className="flex items-center gap-0.5">
          <div className="relative" ref={quickMenuRef}>
            <IconButton
              type="button"
              size="sm"
              active={quickMenuOpen}
              onClick={() => setQuickMenuOpen((v) => !v)}
              title="Quick create"
              aria-label="Quick create menu"
            >
              <SquarePen className="w-[15px] h-[15px] text-ink-muted" strokeWidth={1.6} />
            </IconButton>
            {quickMenuOpen && (
              <div className="absolute right-0 mt-1 w-48 rounded-lg bg-surface border border-border-strong shadow-lg py-1 z-50 folio-fade-in">
                <button
                  type="button"
                  onClick={() => {
                    onQuickCreateNote();
                    setQuickMenuOpen(false);
                    onCloseMobile();
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-ink-faint" />
                  New note
                  <span className="ml-auto font-mono text-[10px] text-ink-faint">⌘N</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenQuickCapture();
                    setQuickMenuOpen(false);
                    onCloseMobile();
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-ink-faint" />
                  Quick capture
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCreateNotebookModal();
                    setQuickMenuOpen(false);
                    onCloseMobile();
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-ink-faint" />
                  New notebook
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleNav({ type: 'tasks' });
                    setQuickMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-ink-faint" />
                  New task
                </button>
              </div>
            )}
          </div>
          <IconButton
            type="button"
            size="sm"
            onClick={onCollapse}
            title="Collapse sidebar (Cmd/Ctrl + \)"
            className="hidden lg:inline-flex"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="w-[15px] h-[15px]" strokeWidth={1.6} />
          </IconButton>
          <IconButton
            type="button"
            size="sm"
            onClick={onCloseMobile}
            className="lg:hidden"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </IconButton>
        </div>
      </div>

      {/* Subtle search trigger */}
      <div className="px-2.5 pb-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            onOpenSearch();
            onCloseMobile();
          }}
          className="w-full h-8 flex items-center justify-between gap-2 px-2.5 rounded-md bg-canvas/70 border border-border text-[12.5px] text-ink-faint hover:text-ink-muted hover:border-border-strong cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
            Search…
          </span>
          <kbd className="font-mono text-[10px] text-ink-faint shrink-0">⌘K</kbd>
        </button>
      </div>

      {/* Structured Navigation Groups */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-5">
        {/* WORKSPACE */}
        <div className="space-y-1">
          <SectionToggle
            label="Workspace"
            isOpen={sectionsOpen.workspace}
            onToggle={() => setSectionsOpen((s) => ({ ...s, workspace: !s.workspace }))}
          />
          {sectionsOpen.workspace && (
            <div className="space-y-px">
              <button type="button" onClick={() => handleNav({ type: 'dashboard' })} className={navClass(isSelected({ type: 'dashboard' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <Home className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'dashboard' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Home
                </span>
              </button>
              <button type="button" onClick={() => handleNav({ type: 'all' })} className={navClass(isSelected({ type: 'all' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <FileText className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'all' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  All Notes
                </span>
                <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{activeNotes.length}</span>
              </button>
              <button type="button" onClick={() => handleNav({ type: 'recent' })} className={navClass(isSelected({ type: 'recent' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <Clock className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'recent' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Recent
                </span>
              </button>
              <button type="button" onClick={() => handleNav({ type: 'favorites' })} className={navClass(isSelected({ type: 'favorites' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <Star className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'favorites' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Favorites
                </span>
                {favoriteCount > 0 && <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{favoriteCount}</span>}
              </button>
              <button type="button" onClick={() => handleNav({ type: 'pinned' })} className={navClass(isSelected({ type: 'pinned' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <Pin className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'pinned' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Pinned
                </span>
                {pinnedCount > 0 && <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{pinnedCount}</span>}
              </button>
              <button type="button" onClick={() => handleNav({ type: 'archive' })} className={navClass(isSelected({ type: 'archive' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <Archive className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'archive' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Archive
                </span>
                {archivedCount > 0 && <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{archivedCount}</span>}
              </button>
            </div>
          )}
        </div>

        {/* LIBRARY: Notebooks & Folders */}
        <div className="space-y-1">
          <SectionToggle
            label="Library"
            isOpen={sectionsOpen.library}
            onToggle={() => setSectionsOpen((s) => ({ ...s, library: !s.library }))}
            action={
              <button
                type="button"
                onClick={onOpenCreateNotebookModal}
                title="New notebook"
                aria-label="New notebook"
                className="p-0.5 rounded text-ink-faint hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            }
          />
          {sectionsOpen.library && (
            <div className="space-y-px">
              {sortedActiveNotebooks.map((nb) => renderNotebookRow(nb))}
              {sortedActiveNotebooks.length === 0 && (
                <button
                  type="button"
                  onClick={onOpenCreateNotebookModal}
                  className="w-full px-2 py-1.5 text-left text-[12px] text-ink-faint hover:text-ink cursor-pointer"
                >
                  + Create your first notebook
                </button>
              )}

              {sortedArchivedNotebooks.length > 0 && (
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => setSectionsOpen((s) => ({ ...s, archivedNotebooks: !s.archivedNotebooks }))}
                    className="w-full px-2 py-1 flex items-center gap-1.5 text-[11px] text-ink-faint hover:text-ink-muted cursor-pointer"
                  >
                    {sectionsOpen.archivedNotebooks ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    <span>Archived notebooks ({sortedArchivedNotebooks.length})</span>
                  </button>
                  {sectionsOpen.archivedNotebooks && (
                    <div className="space-y-px pt-0.5">
                      {sortedArchivedNotebooks.map((nb) => renderNotebookRow(nb, true))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* TAGS */}
        <div className="space-y-1">
          <SectionToggle
            label="Tags"
            isOpen={sectionsOpen.tags}
            onToggle={() => setSectionsOpen((s) => ({ ...s, tags: !s.tags }))}
            action={
              <button
                type="button"
                onClick={() => {
                  setSectionsOpen((s) => ({ ...s, tags: true }));
                  setAddingTag((v) => !v);
                }}
                title="New tag"
                aria-label="New tag"
                className="p-0.5 rounded text-ink-faint hover:text-ink hover:bg-surface-hover cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            }
          />
          {sectionsOpen.tags && (
            <div className="space-y-px">
              {addingTag && (
                <form onSubmit={handleAddTag} className="px-1.5 space-y-1.5 pb-1">
                  <input
                    autoFocus
                    type="text"
                    value={newTagName}
                    onChange={(e) => setNewTagName(e.target.value)}
                    placeholder="Tag name…"
                    className="w-full h-7 px-2 text-[12.5px] rounded-md bg-surface border border-accent text-ink focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <div className="flex items-center gap-1.5">
                      {TAG_PALETTE.slice(0, 6).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewTagColor(c)}
                          className={`w-3.5 h-3.5 rounded-full cursor-pointer ${newTagColor === c ? 'ring-1.5 ring-offset-1 ring-ink' : ''}`}
                          style={{ backgroundColor: c }}
                          aria-label={`Color ${c}`}
                        />
                      ))}
                    </div>
                    <button type="submit" className="text-[11.5px] font-medium text-accent hover:underline cursor-pointer">
                      Add
                    </button>
                  </div>
                </form>
              )}
              {tags
                .slice()
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((tag) => {
                  const count = activeNotes.filter((n) => n.tagIds.includes(tag.id)).length;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => handleNav({ type: 'tag', id: tag.id })}
                      className={navClass(isSelected({ type: 'tag', id: tag.id }))}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 truncate">
                        <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ backgroundColor: tag.color }} />
                        <span className="truncate">{tag.name}</span>
                      </span>
                      {count > 0 && <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{count}</span>}
                    </button>
                  );
                })}
              {tags.length === 0 && !addingTag && (
                <p className="px-2 py-1 text-[12px] text-ink-faint">None yet</p>
              )}
            </div>
          )}
        </div>

        {/* PRODUCTIVITY */}
        <div className="space-y-1">
          <SectionToggle
            label="Productivity"
            isOpen={sectionsOpen.productivity}
            onToggle={() => setSectionsOpen((s) => ({ ...s, productivity: !s.productivity }))}
          />
          {sectionsOpen.productivity && (
            <div className="space-y-px">
              <button type="button" onClick={() => handleNav({ type: 'tasks' })} className={navClass(isSelected({ type: 'tasks' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <CheckSquare className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'tasks' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Tasks
                </span>
                {openTasksCount > 0 && <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{openTasksCount}</span>}
              </button>
              <button type="button" onClick={() => handleNav({ type: 'reminders' })} className={navClass(isSelected({ type: 'reminders' }))}>
                <span className="flex items-center gap-2.5 truncate">
                  <Bell className={`w-[15px] h-[15px] shrink-0 ${isSelected({ type: 'reminders' }) ? 'text-accent' : 'text-ink-faint'}`} strokeWidth={1.6} />
                  Reminders
                </span>
                {upcomingRemindersCount > 0 && (
                  <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{upcomingRemindersCount}</span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* OTHER */}
        <div className="pt-2 border-t border-border space-y-px">
          <button type="button" onClick={() => handleNav({ type: 'trash' })} className={navClass(isSelected({ type: 'trash' }))}>
            <span className="flex items-center gap-2.5 truncate">
              <Trash2 className="w-[15px] h-[15px] shrink-0 text-ink-faint" strokeWidth={1.6} />
              Trash
            </span>
            {trashedCount > 0 && <span className="text-[11px] tabular-nums text-ink-faint pr-0.5">{trashedCount}</span>}
          </button>
          <button type="button" onClick={() => handleNav({ type: 'settings' })} className={navClass(isSelected({ type: 'settings' }))}>
            <span className="flex items-center gap-2.5 truncate">
              <Settings className="w-[15px] h-[15px] shrink-0 text-ink-faint" strokeWidth={1.6} />
              Settings
            </span>
          </button>
        </div>
      </div>

      {/* Footer account bar */}
      <div className="h-12 px-3 border-t border-border flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {profile?.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover border border-border shrink-0"
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-surface-active text-ink flex items-center justify-center text-[11px] font-medium shrink-0">
              {(profile?.displayName || 'W')[0].toUpperCase()}
            </div>
          )}
          <span className="text-[12.5px] text-ink-muted truncate">{profile?.displayName || 'Writer'}</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <IconButton type="button" size="sm" onClick={onToggleTheme} title="Toggle theme" aria-label="Toggle theme">
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" strokeWidth={1.6} /> : <Sun className="w-3.5 h-3.5" strokeWidth={1.6} />}
          </IconButton>
          <IconButton type="button" size="sm" onClick={onSignOut} title="Sign out" aria-label="Sign out">
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
          </IconButton>
        </div>
      </div>

      {/* Contextual Menu for Notebooks & Folders */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{ top: contextMenu.top, left: contextMenu.left }}
          className="fixed z-50 w-48 rounded-lg bg-surface border border-border-strong shadow-xl py-1 text-[12.5px] folio-fade-in"
        >
          {contextMenu.kind === 'notebook' ? (
            <>
              <MenuBtn
                icon={<FilePlus2 className="w-3.5 h-3.5" />}
                label="New note here"
                onClick={() => {
                  onQuickCreateNote({ notebookId: contextMenu.notebook.id, folderId: null });
                  setContextMenu(null);
                  onCloseMobile();
                }}
              />
              <MenuBtn
                icon={<FolderPlus className="w-3.5 h-3.5" />}
                label="New folder"
                onClick={() => {
                  setExpandedNotebooks((p) => ({ ...p, [contextMenu.notebook.id]: true }));
                  setAddingFolderTarget({ notebookId: contextMenu.notebook.id, parentFolderId: null });
                  setContextMenu(null);
                }}
              />
              <MenuBtn
                icon={<Edit3 className="w-3.5 h-3.5" />}
                label="Edit / Rename"
                onClick={() => {
                  onOpenEditNotebookModal(contextMenu.notebook);
                  setContextMenu(null);
                }}
              />
              <MenuBtn
                icon={<Star className={`w-3.5 h-3.5 ${contextMenu.notebook.isFavorite ? 'fill-current text-amber-500' : ''}`} />}
                label={contextMenu.notebook.isFavorite ? 'Remove favorite' : 'Favorite notebook'}
                onClick={() => {
                  onToggleFavoriteNotebook(contextMenu.notebook);
                  setContextMenu(null);
                }}
              />
              {!contextMenu.notebook.isArchived && (
                <>
                  <MenuBtn
                    icon={<ArrowUp className="w-3.5 h-3.5" />}
                    label="Move up"
                    disabled={sortedActiveNotebooks[0]?.id === contextMenu.notebook.id}
                    onClick={() => {
                      moveNotebookStep(contextMenu.notebook.id, -1);
                      setContextMenu(null);
                    }}
                  />
                  <MenuBtn
                    icon={<ArrowDown className="w-3.5 h-3.5" />}
                    label="Move down"
                    disabled={sortedActiveNotebooks[sortedActiveNotebooks.length - 1]?.id === contextMenu.notebook.id}
                    onClick={() => {
                      moveNotebookStep(contextMenu.notebook.id, 1);
                      setContextMenu(null);
                    }}
                  />
                </>
              )}
              <MenuBtn
                icon={contextMenu.notebook.isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                label={contextMenu.notebook.isArchived ? 'Unarchive' : 'Archive notebook'}
                onClick={() => {
                  onToggleArchiveNotebook(contextMenu.notebook);
                  setContextMenu(null);
                }}
              />
              <div className="my-1 border-t border-border" />
              <MenuBtn
                icon={<Trash2 className="w-3.5 h-3.5" />}
                label="Delete notebook"
                danger
                onClick={() => {
                  onRequestDeleteNotebook(contextMenu.notebook);
                  setContextMenu(null);
                }}
              />
            </>
          ) : (
            <>
              <MenuBtn
                icon={<FilePlus2 className="w-3.5 h-3.5" />}
                label="New note here"
                onClick={() => {
                  onQuickCreateNote({
                    notebookId: contextMenu.folder.notebookId,
                    folderId: contextMenu.folder.id,
                  });
                  setContextMenu(null);
                  onCloseMobile();
                }}
              />
              <MenuBtn
                icon={<FolderPlus className="w-3.5 h-3.5" />}
                label="New subfolder"
                onClick={() => {
                  setExpandedFolders((p) => ({ ...p, [contextMenu.folder.id]: true }));
                  setAddingFolderTarget({
                    notebookId: contextMenu.folder.notebookId,
                    parentFolderId: contextMenu.folder.id,
                  });
                  setContextMenu(null);
                }}
              />
              <MenuBtn
                icon={<Edit3 className="w-3.5 h-3.5" />}
                label="Rename folder"
                onClick={() => {
                  setRenamingFolderId(contextMenu.folder.id);
                  setRenameFolderValue(contextMenu.folder.name);
                  setContextMenu(null);
                }}
              />
              <MenuBtn
                icon={<FolderInput className="w-3.5 h-3.5" />}
                label="Move to…"
                onClick={() => {
                  onRequestMoveFolder(contextMenu.folder);
                  setContextMenu(null);
                }}
              />
              <div className="my-1 border-t border-border" />
              <MenuBtn
                icon={<Trash2 className="w-3.5 h-3.5" />}
                label="Delete folder"
                danger
                onClick={() => {
                  onRequestDeleteFolder(contextMenu.folder);
                  setContextMenu(null);
                }}
              />
            </>
          )}
        </div>
      )}
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/35" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}

function MenuBtn({
  icon,
  label,
  onClick,
  danger,
  disabled,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full px-3 py-1.5 text-left flex items-center gap-2 cursor-pointer disabled:opacity-35 disabled:pointer-events-none ${
        danger
          ? 'text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35'
          : 'text-ink hover:bg-surface-hover'
      }`}
    >
      <span className={danger ? '' : 'text-ink-faint'}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
