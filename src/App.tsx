import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Bell, Menu, PanelLeft, PanelRight, Search, X } from 'lucide-react';
import { auth, signOutUser, testConnection } from './lib/firebase';
import {
  batchDeleteNotesForever,
  batchUpdateNotes,
  createAttachment,
  createFolder,
  createNote,
  createNotebook,
  createTask,
  createTag,
  deleteAttachment,
  deleteFolderCascade,
  deleteNotePermanently,
  deleteNotebookCascade,
  deleteTag,
  deleteTask,
  ensureUserProfile,
  loadStarterKit,
  loadWorkspaceData,
  moveFolderCascade,
  reorderNotebooks,
  updateFolder,
  updateNote,
  updateNotebook,
  updateTask,
  updateUserProfile,
} from './lib/dataService';
import {
  getDescendantFolderIds,
  getFolderAncestorChain,
  getViewLabel,
  isSameView,
  loadRecentlyViewedIds,
  parseHashRoute,
  saveRecentlyViewedId,
  viewToHash,
} from './lib/navigation';
import {
  clearLocalDraft,
  compressImageToDataUrl,
  computeNoteMetrics,
  extractLinkedNoteIds,
  saveLocalDraft,
  simpleMarkdownToHtml,
  timestampToMillis,
} from './lib/utils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInView } from './components/SignInView';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { NotesCollectionView } from './components/NotesCollectionView';
import { RichEditor } from './components/RichEditor';
import { RightPanel } from './components/RightPanel';
import { SearchModal } from './components/SearchModal';
import { TasksView } from './components/TasksView';
import { SettingsView } from './components/SettingsView';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import {
  ConfirmDialog,
  MoveItemModal,
  NotebookModal,
  type ConfirmDialogState,
  type MoveTarget,
} from './components/HierarchyModals';
import type {
  Attachment,
  BreadcrumbItem,
  Folder,
  NavEntry,
  Note,
  NoteTemplate,
  Notebook,
  NoteViewMode,
  RightPanelTab,
  SaveStatus,
  Tag,
  TaskItem,
  TaskPriority,
  ThemeMode,
  ToastMessage,
  UserProfile,
  WorkspaceView,
} from './types';

function makeNavKey() {
  return `nav_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function FolioApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceLoadedOnce, setWorkspaceLoadedOnce] = useState(false);

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('folio_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);

  // Initial route from URL hash (supports direct links & page refresh)
  const initialRoute = useMemo(() => parseHashRoute(window.location.hash), []);
  const [navHistory, setNavHistory] = useState<NavEntry[]>([
    { key: makeNavKey(), view: initialRoute.view, noteId: initialRoute.noteId, scrollTop: 0 },
  ]);
  const [navIndex, setNavIndex] = useState(0);
  const [activeView, setActiveView] = useState<WorkspaceView>(initialRoute.view);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(initialRoute.noteId);
  const [highlightedNoteId, setHighlightedNoteId] = useState<string | null>(null);
  const [noteContextIds, setNoteContextIds] = useState<string[]>([]);
  const [recentMode, setRecentMode] = useState<'edited' | 'viewed'>('edited');
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);

  const [viewMode, setViewMode] = useState<NoteViewMode>('list');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('info');
  const [focusMode, setFocusMode] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [notebookModalOpen, setNotebookModalOpen] = useState(false);
  const [editingNotebook, setEditingNotebook] = useState<Notebook | null>(null);
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);

  const [loadingStarter, setLoadingStarter] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dueReminder, setDueReminder] = useState<TaskItem | null>(null);

  const mainScrollRef = useRef<HTMLElement>(null);
  const navHistoryRef = useRef(navHistory);
  const navIndexRef = useRef(navIndex);
  navHistoryRef.current = navHistory;
  navIndexRef.current = navIndex;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<{ noteId: string; title: string; contentHtml: string } | null>(null);
  const editorInsertRef = useRef<((html: string, mode?: 'insert' | 'replace') => void) | null>(null);

  const notify = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'neutral', action?: { label: string; onAction: () => void }) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone, actionLabel: action?.label, onAction: action?.onAction }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  // Sync theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('folio_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Startup Firestore connectivity check
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Seed initial history state so browser Back/Forward always has structured state
  useEffect(() => {
    const initial = navHistoryRef.current[0];
    const hash = viewToHash(initial.view, initial.noteId);
    window.history.replaceState(
      { navIndex: 0, view: initial.view, noteId: initial.noteId, key: initial.key },
      '',
      hash,
    );
  }, []);

  // Load workspace data when authenticated
  const refreshWorkspace = useCallback(
    async (uid: string) => {
      setLoadingWorkspace(true);
      try {
        const data = await loadWorkspaceData(uid);
        if (data) {
          setNotebooks(data.notebooks);
          setFolders(data.folders);
          setTags(data.tags);
          setNotes(data.notes);
          setTasks(data.tasks);
          setAttachments(data.attachments);
          setWorkspaceLoadedOnce(true);
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load workspace.', 'error');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    setRecentlyViewedIds(loadRecentlyViewedIds(user.uid));
    (async () => {
      try {
        const prof = await ensureUserProfile(user);
        if (!active) return;
        setProfile(prof);
        setTheme(prof.theme || 'light');
        setViewMode(prof.defaultView || 'list');
        if (typeof prof.sidebarCollapsed === 'boolean') setSidebarCollapsed(prof.sidebarCollapsed);
        if (typeof prof.rightPanelCollapsed === 'boolean') setRightPanelOpen(!prof.rightPanelCollapsed);
        await refreshWorkspace(user.uid);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not initialize workspace.', 'error');
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.uid, refreshWorkspace, notify]);

  // Resolve broken direct links after workspace loads
  useEffect(() => {
    if (!workspaceLoadedOnce) return;
    if (activeNoteId && !notes.some((n) => n.id === activeNoteId && !n.isTrashed)) {
      setActiveNoteId(null);
      setActiveView({ type: 'all' });
      window.history.replaceState({ navIndex: 0, view: { type: 'all' }, noteId: null }, '', '#/all');
      notify('That note could not be found or is in Trash.', 'neutral');
      return;
    }
    if (!activeNoteId && activeView.type === 'notebook' && !notebooks.some((nb) => nb.id === activeView.id)) {
      setActiveView({ type: 'all' });
      window.history.replaceState({ navIndex: 0, view: { type: 'all' }, noteId: null }, '', '#/all');
    }
    if (!activeNoteId && activeView.type === 'folder' && !folders.some((f) => f.id === activeView.id)) {
      setActiveView({ type: 'all' });
      window.history.replaceState({ navIndex: 0, view: { type: 'all' }, noteId: null }, '', '#/all');
    }
    if (!activeNoteId && activeView.type === 'tag' && !tags.some((t) => t.id === activeView.id)) {
      setActiveView({ type: 'all' });
      window.history.replaceState({ navIndex: 0, view: { type: 'all' }, noteId: null }, '', '#/all');
    }
  }, [workspaceLoadedOnce, activeNoteId, activeView, notes, notebooks, folders, tags, notify]);

  // Track recently viewed note IDs locally (zero Firestore write cost)
  useEffect(() => {
    if (!user || !activeNoteId) return;
    setRecentlyViewedIds(saveRecentlyViewedId(user.uid, activeNoteId));
  }, [user, activeNoteId]);

  // Check in-app reminders periodically
  useEffect(() => {
    const dismissedKey = 'folio_dismissed_reminders';
    const check = () => {
      const now = Date.now();
      let dismissed: string[] = [];
      try {
        dismissed = JSON.parse(localStorage.getItem(dismissedKey) || '[]');
      } catch {
        dismissed = [];
      }
      const due = tasks.find(
        (t) =>
          !t.isCompleted &&
          t.reminderAt &&
          !dismissed.includes(t.id) &&
          Date.parse(t.reminderAt) <= now,
      );
      if (due) setDueReminder(due);
    };
    check();
    const timer = setInterval(check, 45000);
    return () => clearInterval(timer);
  }, [tasks]);

  // Flush pending autosave
  const flushSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending || !user) return;
    pendingSaveRef.current = null;
    setSaveStatus('saving');
    try {
      const metrics = computeNoteMetrics(pending.title, pending.contentHtml);
      const linkedNoteIds = extractLinkedNoteIds(pending.contentHtml, notes);
      await updateNote(user.uid, pending.noteId, {
        title: pending.title,
        contentHtml: pending.contentHtml,
        contentText: metrics.contentText,
        excerpt: metrics.excerpt,
        wordCount: metrics.wordCount,
        charCount: metrics.charCount,
        readingTimeMin: metrics.readingTimeMin,
        linkedNoteIds,
      });
      clearLocalDraft(pending.noteId);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('local');
    }
  }, [user, notes]);

  // Navigation engine with history stack + scroll restoration + browser Back/Forward sync
  const restoreScroll = useCallback((top?: number) => {
    requestAnimationFrame(() => {
      if (mainScrollRef.current) mainScrollRef.current.scrollTop = top ?? 0;
    });
  }, []);

  const navigateTo = useCallback(
    async (
      nextView: WorkspaceView,
      nextNoteId: string | null,
      opts?: { replace?: boolean; selectedNoteId?: string | null },
    ) => {
      await flushSave();
      const currIndex = navIndexRef.current;
      const currHist = navHistoryRef.current;
      const currEntry = currHist[currIndex];

      // Avoid pushing duplicate identical destination
      if (
        currEntry &&
        isSameView(currEntry.view, nextView) &&
        currEntry.noteId === nextNoteId &&
        !opts?.replace
      ) {
        return;
      }

      const currScroll = mainScrollRef.current?.scrollTop ?? 0;
      const updatedHist = currHist.slice(0, currIndex + 1);
      if (updatedHist[currIndex]) {
        updatedHist[currIndex] = {
          ...updatedHist[currIndex],
          scrollTop: currScroll,
          selectedNoteId: opts?.selectedNoteId ?? nextNoteId ?? updatedHist[currIndex].selectedNoteId,
        };
      }

      const nextEntry: NavEntry = { key: makeNavKey(), view: nextView, noteId: nextNoteId, scrollTop: 0 };
      const hash = viewToHash(nextView, nextNoteId);

      if (opts?.replace) {
        updatedHist[currIndex] = nextEntry;
        setNavHistory(updatedHist);
        setNavIndex(currIndex);
        window.history.replaceState(
          { navIndex: currIndex, view: nextView, noteId: nextNoteId, key: nextEntry.key },
          '',
          hash,
        );
      } else {
        const nextIndex = currIndex + 1;
        updatedHist.push(nextEntry);
        setNavHistory(updatedHist);
        setNavIndex(nextIndex);
        window.history.pushState(
          { navIndex: nextIndex, view: nextView, noteId: nextNoteId, key: nextEntry.key },
          '',
          hash,
        );
      }

      setActiveView(nextView);
      setActiveNoteId(nextNoteId);
      setHighlightedNoteId(null);
      if (!nextNoteId) setFocusMode(false);
      setSaveStatus('idle');
      restoreScroll(0);
    },
    [flushSave, restoreScroll],
  );

  // Listen to browser Back / Forward (popstate) & direct hash edits
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      void flushSave();
      const state = e.state as { navIndex?: number; view?: WorkspaceView; noteId?: string | null } | null;
      const hist = navHistoryRef.current;

      if (state && typeof state.navIndex === 'number' && hist[state.navIndex]) {
        const entry = hist[state.navIndex];
        setNavIndex(state.navIndex);
        setActiveView(entry.view);
        setActiveNoteId(entry.noteId);
        setHighlightedNoteId(entry.selectedNoteId || null);
        if (!entry.noteId) setFocusMode(false);
        restoreScroll(entry.scrollTop);
        return;
      }

      const parsed = parseHashRoute(window.location.hash);
      setActiveView(parsed.view);
      setActiveNoteId(parsed.noteId);
      if (!parsed.noteId) setFocusMode(false);
      restoreScroll(0);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [flushSave, restoreScroll]);

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;

  const handleBack = useCallback(() => {
    if (!canGoBack) return;
    window.history.back();
  }, [canGoBack]);

  const handleForward = useCallback(() => {
    if (!canGoForward) return;
    window.history.forward();
  }, [canGoForward]);

  const backLabel = useMemo(() => {
    if (!canGoBack) return undefined;
    const prev = navHistory[navIndex - 1];
    if (!prev) return undefined;
    if (prev.noteId) {
      const n = notes.find((x) => x.id === prev.noteId);
      return n?.title || 'Previous note';
    }
    return getViewLabel(prev.view, notebooks, folders, tags);
  }, [canGoBack, navHistory, navIndex, notes, notebooks, folders, tags]);

  // Schedule debounced autosave (>= 1.2s for quota efficiency)
  const scheduleSave = useCallback(
    (noteId: string, title: string, contentHtml: string) => {
      pendingSaveRef.current = { noteId, title, contentHtml };
      saveLocalDraft(noteId, { title, contentHtml, updatedAt: Date.now() });
      setSaveStatus('saving');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        void flushSave();
      }, 1200);
    },
    [flushSave],
  );

  // Flush on page unload
  useEffect(() => {
    const onUnload = () => {
      if (pendingSaveRef.current) {
        saveLocalDraft(pendingSaveRef.current.noteId, {
          ...pendingSaveRef.current,
          updatedAt: Date.now(),
        });
      }
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  const activeNote = useMemo(
    () => (activeNoteId ? notes.find((n) => n.id === activeNoteId && !n.isTrashed) || null : null),
    [notes, activeNoteId],
  );

  // Adjacent notes (Prev / Next) within current collection context or sibling folder/notebook
  const { prevNote, nextNote } = useMemo(() => {
    if (!activeNote) return { prevNote: null, nextNote: null };
    let ordered: string[] = noteContextIds.filter((id) =>
      notes.some((n) => n.id === id && !n.isTrashed),
    );
    if (!ordered.includes(activeNote.id)) {
      const siblings = notes
        .filter((n) => {
          if (n.isTrashed || n.isArchived !== activeNote.isArchived) return false;
          if (activeNote.folderId) return n.folderId === activeNote.folderId;
          if (activeNote.notebookId) return n.notebookId === activeNote.notebookId && !n.folderId;
          return true;
        })
        .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt));
      ordered = siblings.map((n) => n.id);
    }
    const idx = ordered.indexOf(activeNote.id);
    if (idx === -1) return { prevNote: null, nextNote: null };
    const p = idx > 0 ? notes.find((n) => n.id === ordered[idx - 1]) : null;
    const nx = idx < ordered.length - 1 ? notes.find((n) => n.id === ordered[idx + 1]) : null;
    return {
      prevNote: p ? { id: p.id, title: p.title } : null,
      nextNote: nx ? { id: nx.id, title: nx.title } : null,
    };
  }, [activeNote, noteContextIds, notes]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuickCaptureOpen(true);
      } else if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        void handleCreateNote();
      } else if (mod && e.key === '\\') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setRightPanelOpen((v) => !v);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((v) => !v);
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleForward();
      } else if (e.altKey && e.key === 'ArrowUp' && prevNote) {
        e.preventDefault();
        void handleOpenNote(prevNote.id);
      } else if (e.altKey && e.key === 'ArrowDown' && nextNote) {
        e.preventDefault();
        void handleOpenNote(nextNote.id);
      } else if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else if (quickCaptureOpen) setQuickCaptureOpen(false);
        else if (notebookModalOpen) setNotebookModalOpen(false);
        else if (moveTarget) setMoveTarget(null);
        else if (confirmState) setConfirmState(null);
        else if (fullScreen) setFullScreen(false);
        else if (focusMode) setFocusMode(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (user) {
      setProfile((p) => (p ? { ...p, theme: next } : p));
      void updateUserProfile(user.uid, { theme: next });
    }
  };

  const handleOpenNote = useCallback(
    async (noteId: string, orderedIds?: string[]) => {
      if (orderedIds) setNoteContextIds(orderedIds);
      const targetNote = notes.find((n) => n.id === noteId);
      // Keep current view context if browsing a collection; if jumping directly, keep current view
      const nextView =
        targetNote && activeView.type === 'dashboard' && targetNote.folderId
          ? ({ type: 'folder', id: targetNote.folderId } as WorkspaceView)
          : targetNote && activeView.type === 'dashboard' && targetNote.notebookId
            ? ({ type: 'notebook', id: targetNote.notebookId } as WorkspaceView)
            : activeView;
      await navigateTo(nextView, noteId, { selectedNoteId: noteId });
    },
    [notes, activeView, navigateTo],
  );

  const handleSelectView = useCallback(
    async (view: WorkspaceView) => {
      await navigateTo(view, null);
    },
    [navigateTo],
  );

  const handleCreateNote = async (opts?: {
    title?: string;
    contentHtml?: string;
    notebookId?: string | null;
    folderId?: string | null;
    tagIds?: string[];
  }) => {
    if (!user) return;
    await flushSave();
    const defaultNotebookId =
      opts?.notebookId !== undefined
        ? opts.notebookId
        : activeNote
          ? activeNote.notebookId || null
          : activeView.type === 'notebook'
            ? activeView.id
            : activeView.type === 'folder'
              ? folders.find((f) => f.id === activeView.id)?.notebookId || null
              : null;
    const defaultFolderId =
      opts?.folderId !== undefined
        ? opts.folderId
        : activeNote
          ? activeNote.folderId || null
          : activeView.type === 'folder'
            ? activeView.id
            : null;
    const defaultTagIds = opts?.tagIds || (activeView.type === 'tag' ? [activeView.id] : []);

    try {
      const created = await createNote(user.uid, {
        title: opts?.title ?? 'Untitled Note',
        contentHtml: opts?.contentHtml ?? '<p></p>',
        notebookId: defaultNotebookId,
        folderId: defaultFolderId,
        tagIds: defaultTagIds,
      });
      setNotes((prev) => [created, ...prev]);
      const targetView: WorkspaceView = defaultFolderId
        ? { type: 'folder', id: defaultFolderId }
        : defaultNotebookId
          ? { type: 'notebook', id: defaultNotebookId }
          : activeView;
      await navigateTo(targetView, created.id, { selectedNoteId: created.id });
      setSaveStatus('saved');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create note.', 'error');
    }
  };

  const handleCreateFromTemplate = (tpl: NoteTemplate) => {
    void handleCreateNote({ title: tpl.title, contentHtml: tpl.contentHtml });
  };

  const handleUpdateActiveNoteTitle = (title: string) => {
    if (!activeNote) return;
    const metrics = computeNoteMetrics(title, activeNote.contentHtml);
    setNotes((prev) => prev.map((n) => (n.id === activeNote.id ? { ...n, title, ...metrics } : n)));
    scheduleSave(activeNote.id, title, activeNote.contentHtml);
  };

  const handleUpdateActiveNoteContent = (contentHtml: string) => {
    if (!activeNote) return;
    const metrics = computeNoteMetrics(activeNote.title, contentHtml);
    const linkedNoteIds = extractLinkedNoteIds(contentHtml, notes);
    setNotes((prev) =>
      prev.map((n) => (n.id === activeNote.id ? { ...n, contentHtml, ...metrics, linkedNoteIds } : n)),
    );
    scheduleSave(activeNote.id, activeNote.title, contentHtml);
  };

  const handleUpdateNoteMeta = async (
    noteId: string,
    patch: Partial<
      Pick<Note, 'notebookId' | 'folderId' | 'tagIds' | 'linkedNoteIds' | 'title' | 'isPinned' | 'isFavorite' | 'isArchived'>
    >,
  ) => {
    if (!user) return;
    setNotes((prev) => prev.map((n) => (n.id === noteId ? { ...n, ...patch } : n)));
    try {
      await updateNote(user.uid, noteId, patch);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update note.', 'error');
    }
  };

  const handleMoveNotes = async (noteIds: string[], notebookId: string | null, folderId: string | null) => {
    if (!user || noteIds.length === 0) return;
    const prevSnapshot = notes
      .filter((n) => noteIds.includes(n.id))
      .map((n) => ({ id: n.id, notebookId: n.notebookId ?? null, folderId: n.folderId ?? null }));
    setNotes((prev) =>
      prev.map((n) => (noteIds.includes(n.id) ? { ...n, notebookId, folderId } : n)),
    );
    try {
      await batchUpdateNotes(user.uid, noteIds, { notebookId, folderId });
      const destLabel = folderId
        ? folders.find((f) => f.id === folderId)?.name || 'folder'
        : notebookId
          ? notebooks.find((b) => b.id === notebookId)?.title || 'notebook'
          : 'Unfiled';
      notify(
        noteIds.length === 1 ? `Moved to ${destLabel}.` : `Moved ${noteIds.length} notes to ${destLabel}.`,
        'success',
        {
          label: 'Undo',
          onAction: () => {
            setNotes((prev) =>
              prev.map((n) => {
                const old = prevSnapshot.find((s) => s.id === n.id);
                return old ? { ...n, notebookId: old.notebookId, folderId: old.folderId } : n;
              }),
            );
            prevSnapshot.forEach((s) => {
              void updateNote(user.uid, s.id, { notebookId: s.notebookId, folderId: s.folderId });
            });
          },
        },
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not move notes.', 'error');
    }
  };

  const handleDuplicateNote = async (note: Note) => {
    if (!user) return;
    try {
      const copy = await createNote(user.uid, {
        title: `${note.title || 'Untitled Note'} (Copy)`,
        contentHtml: note.contentHtml,
        notebookId: note.notebookId,
        folderId: note.folderId,
        tagIds: note.tagIds,
        linkedNoteIds: note.linkedNoteIds,
      });
      setNotes((prev) => [copy, ...prev]);
      notify('Note duplicated.', 'success', {
        label: 'Open',
        onAction: () => void handleOpenNote(copy.id),
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not duplicate note.', 'error');
    }
  };

  const handleToggleArchiveNote = async (note: Note) => {
    if (!user) return;
    const next = !note.isArchived;
    if (next && activeNoteId === note.id) {
      await navigateTo(activeView, null, { replace: true });
    }
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, isArchived: next, isPinned: next ? false : n.isPinned } : n)),
    );
    try {
      await updateNote(user.uid, note.id, { isArchived: next, ...(next ? { isPinned: false } : {}) });
      notify(next ? 'Note archived.' : 'Note restored from Archive.', 'neutral', {
        label: 'Undo',
        onAction: () => {
          void handleUpdateNoteMeta(note.id, { isArchived: !next });
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update note.', 'error');
    }
  };

  const handleTrashNote = async (note: Note) => {
    if (!user) return;
    if (activeNoteId === note.id) {
      await navigateTo(activeView, null, { replace: true });
    }
    setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, isTrashed: true, isPinned: false } : n)));
    try {
      await updateNote(user.uid, note.id, { isTrashed: true, isPinned: false });
      notify('Moved to Trash.', 'neutral', {
        label: 'Undo',
        onAction: () => {
          void handleRestoreNote(note);
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not trash note.', 'error');
    }
  };

  const handleRestoreNote = async (note: Note) => {
    if (!user) return;
    setNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, isTrashed: false } : n)));
    try {
      await updateNote(user.uid, note.id, { isTrashed: false });
      notify('Note restored.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not restore note.', 'error');
    }
  };

  const handleDeleteForever = (note: Note) => {
    if (!user) return;
    setConfirmState({
      title: 'Delete note permanently?',
      description: `“${note.title || 'Untitled Note'}” will be removed permanently. This action cannot be undone.`,
      confirmLabel: 'Delete forever',
      danger: true,
      onConfirm: async () => {
        setNotes((prev) => prev.filter((n) => n.id !== note.id));
        try {
          await deleteNotePermanently(user.uid, note.id);
          notify('Note permanently deleted.', 'neutral');
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Could not delete note.', 'error');
        }
      },
    });
  };

  const handleBulkPin = async (noteIds: string[], pin: boolean) => {
    if (!user) return;
    setNotes((prev) => prev.map((n) => (noteIds.includes(n.id) ? { ...n, isPinned: pin } : n)));
    try {
      await batchUpdateNotes(user.uid, noteIds, { isPinned: pin });
      notify(`${noteIds.length} note${noteIds.length === 1 ? '' : 's'} ${pin ? 'pinned' : 'unpinned'}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update notes.', 'error');
    }
  };

  const handleBulkArchive = async (noteIds: string[], archive: boolean) => {
    if (!user) return;
    setNotes((prev) =>
      prev.map((n) =>
        noteIds.includes(n.id) ? { ...n, isArchived: archive, isPinned: archive ? false : n.isPinned } : n,
      ),
    );
    try {
      await batchUpdateNotes(user.uid, noteIds, { isArchived: archive, ...(archive ? { isPinned: false } : {}) });
      notify(`${noteIds.length} note${noteIds.length === 1 ? '' : 's'} ${archive ? 'archived' : 'unarchived'}.`, 'neutral', {
        label: 'Undo',
        onAction: () => {
          void handleBulkArchive(noteIds, !archive);
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update notes.', 'error');
    }
  };

  const handleBulkTrash = async (noteIds: string[]) => {
    if (!user) return;
    setNotes((prev) =>
      prev.map((n) => (noteIds.includes(n.id) ? { ...n, isTrashed: true, isPinned: false } : n)),
    );
    try {
      await batchUpdateNotes(user.uid, noteIds, { isTrashed: true });
      notify(`Moved ${noteIds.length} notes to Trash.`, 'neutral', {
        label: 'Undo',
        onAction: () => {
          void handleBulkRestore(noteIds);
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not trash notes.', 'error');
    }
  };

  const handleBulkRestore = async (noteIds: string[]) => {
    if (!user) return;
    setNotes((prev) => prev.map((n) => (noteIds.includes(n.id) ? { ...n, isTrashed: false } : n)));
    try {
      await batchUpdateNotes(user.uid, noteIds, { isTrashed: false });
      notify(`Restored ${noteIds.length} notes.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not restore notes.', 'error');
    }
  };

  const handleBulkDeleteForever = (noteIds: string[]) => {
    if (!user) return;
    setConfirmState({
      title: `Delete ${noteIds.length} note${noteIds.length === 1 ? '' : 's'} permanently?`,
      description: 'Selected notes will be deleted forever and cannot be recovered.',
      confirmLabel: 'Delete forever',
      danger: true,
      onConfirm: async () => {
        setNotes((prev) => prev.filter((n) => !noteIds.includes(n.id)));
        try {
          await batchDeleteNotesForever(user.uid, noteIds);
          notify('Deleted permanently.', 'neutral');
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Could not delete notes.', 'error');
        }
      },
    });
  };

  const handleEmptyTrash = () => {
    const ids = notes.filter((n) => n.isTrashed).map((n) => n.id);
    if (ids.length === 0) return;
    handleBulkDeleteForever(ids);
  };

  // Notebook management
  const handleSaveNotebookModal = async (data: {
    title: string;
    description: string;
    accentColor: string;
    icon: string;
    coverImage: string;
  }) => {
    if (!user) return;
    try {
      if (editingNotebook) {
        setNotebooks((prev) =>
          prev.map((nb) => (nb.id === editingNotebook.id ? { ...nb, ...data } : nb)),
        );
        await updateNotebook(user.uid, editingNotebook.id, data);
        notify(`Updated “${data.title}”.`, 'success');
      } else {
        const nextSort = (notebooks.reduce((m, n) => Math.max(m, n.sortOrder || 0), 0) || 0) + 10;
        const created = await createNotebook(user.uid, { ...data, sortOrder: nextSort });
        setNotebooks((prev) => [...prev, created]);
        await navigateTo({ type: 'notebook', id: created.id }, null);
        notify(`Created notebook “${created.title}”.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save notebook.', 'error');
    } finally {
      setEditingNotebook(null);
    }
  };

  const handleReorderNotebooks = async (orderedIds: string[]) => {
    if (!user) return;
    setNotebooks((prev) =>
      prev.map((nb) => {
        const idx = orderedIds.indexOf(nb.id);
        return idx === -1 ? nb : { ...nb, sortOrder: (idx + 1) * 10 };
      }),
    );
    try {
      await reorderNotebooks(user.uid, orderedIds);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not reorder notebooks.', 'error');
    }
  };

  const handleToggleFavoriteNotebook = async (nb: Notebook) => {
    if (!user) return;
    const next = !nb.isFavorite;
    setNotebooks((prev) => prev.map((x) => (x.id === nb.id ? { ...x, isFavorite: next } : x)));
    try {
      await updateNotebook(user.uid, nb.id, { isFavorite: next });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update notebook.', 'error');
    }
  };

  const handleToggleArchiveNotebook = async (nb: Notebook) => {
    if (!user) return;
    const next = !nb.isArchived;
    setNotebooks((prev) => prev.map((x) => (x.id === nb.id ? { ...x, isArchived: next } : x)));
    try {
      await updateNotebook(user.uid, nb.id, { isArchived: next });
      notify(next ? `Archived “${nb.title}”.` : `Unarchived “${nb.title}”.`, 'neutral', {
        label: 'Undo',
        onAction: () => {
          void handleToggleArchiveNotebook({ ...nb, isArchived: next });
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update notebook.', 'error');
    }
  };

  const handleRequestDeleteNotebook = (nb: Notebook) => {
    if (!user) return;
    const childFolders = folders.filter((f) => f.notebookId === nb.id);
    const childNotes = notes.filter((n) => n.notebookId === nb.id);
    setConfirmState({
      title: `Delete notebook “${nb.title}”?`,
      description:
        childNotes.length > 0 || childFolders.length > 0
          ? `Contains ${childFolders.length} folder${childFolders.length === 1 ? '' : 's'} and ${childNotes.length} note${childNotes.length === 1 ? '' : 's'}. Choose what to do with them.`
          : 'This empty notebook will be removed.',
      confirmLabel: 'Delete notebook',
      danger: true,
      choices:
        childNotes.length > 0
          ? [
              {
                value: 'unassign',
                label: 'Keep notes as Unfiled',
                description: 'Removes the notebook and folders, keeping all notes accessible in All Notes.',
              },
              {
                value: 'trash-notes',
                label: 'Move notes to Trash',
                description: 'Deletes the notebook and moves its notes to Trash where you can still restore them.',
              },
            ]
          : undefined,
      defaultChoice: 'unassign',
      onConfirm: async (choice) => {
        const strategy = choice === 'trash-notes' ? 'trash-notes' : 'unassign';
        const folderIds = childFolders.map((f) => f.id);
        const noteIds = childNotes.map((n) => n.id);
        const folderSet = new Set(folderIds);

        setNotebooks((prev) => prev.filter((x) => x.id !== nb.id));
        setFolders((prev) => prev.filter((f) => !folderSet.has(f.id)));
        setNotes((prev) =>
          prev.map((n) => {
            if (n.notebookId !== nb.id) return n;
            return strategy === 'trash-notes'
              ? { ...n, notebookId: null, folderId: null, isTrashed: true, isPinned: false }
              : { ...n, notebookId: null, folderId: null };
          }),
        );

        // Safely update navigation if user was viewing deleted notebook or one of its folders
        if (
          (activeView.type === 'notebook' && activeView.id === nb.id) ||
          (activeView.type === 'folder' && folderSet.has(activeView.id))
        ) {
          await navigateTo({ type: 'all' }, null, { replace: true });
        }
        if (strategy === 'trash-notes' && activeNoteId && noteIds.includes(activeNoteId)) {
          await navigateTo({ type: 'all' }, null, { replace: true });
        }

        try {
          await deleteNotebookCascade(user.uid, nb.id, folderIds, noteIds, strategy);
          notify(`Deleted notebook “${nb.title}”.`, 'neutral');
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Could not delete notebook.', 'error');
        }
      },
    });
  };

  // Folder management
  const handleCreateFolder = async (name: string, notebookId: string, parentFolderId?: string | null) => {
    if (!user) return;
    try {
      const f = await createFolder(user.uid, { name, notebookId, parentFolderId });
      setFolders((prev) => [...prev, f]);
      notify(`Created folder “${f.name}”.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create folder.', 'error');
    }
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    if (!user) return;
    setFolders((prev) => prev.map((f) => (f.id === folderId ? { ...f, name } : f)));
    try {
      await updateFolder(user.uid, folderId, { name });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not rename folder.', 'error');
    }
  };

  const handleMoveFolder = async (
    folderId: string,
    targetNotebookId: string,
    targetParentFolderId: string | null,
  ) => {
    if (!user) return;
    const folder = folders.find((f) => f.id === folderId);
    if (!folder) return;
    if (folderId === targetParentFolderId) return;
    const descendantIds = getDescendantFolderIds(folderId, folders);
    if (targetParentFolderId && descendantIds.includes(targetParentFolderId)) {
      notify('A folder cannot be moved into its own subfolder.', 'error');
      return;
    }

    const subtreeIds = new Set([folderId, ...descendantIds]);
    const affectedNoteIds = notes
      .filter((n) => n.folderId && subtreeIds.has(n.folderId))
      .map((n) => n.id);

    setFolders((prev) =>
      prev.map((f) => {
        if (f.id === folderId) return { ...f, notebookId: targetNotebookId, parentFolderId: targetParentFolderId };
        if (descendantIds.includes(f.id)) return { ...f, notebookId: targetNotebookId };
        return f;
      }),
    );
    setNotes((prev) =>
      prev.map((n) => (affectedNoteIds.includes(n.id) ? { ...n, notebookId: targetNotebookId } : n)),
    );

    try {
      await moveFolderCascade(
        user.uid,
        folderId,
        targetNotebookId,
        targetParentFolderId,
        descendantIds,
        affectedNoteIds,
      );
      notify(`Moved folder “${folder.name}”.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not move folder.', 'error');
    }
  };

  const handleRequestDeleteFolder = (folder: Folder) => {
    if (!user) return;
    const descendantIds = getDescendantFolderIds(folder.id, folders);
    const directChildIds = folders
      .filter((f) => (f.parentFolderId || null) === folder.id)
      .map((f) => f.id);
    const subtreeFolderSet = new Set([folder.id, ...descendantIds]);
    const directNoteIds = notes.filter((n) => n.folderId === folder.id).map((n) => n.id);
    const allSubtreeNoteIds = notes
      .filter((n) => n.folderId && subtreeFolderSet.has(n.folderId))
      .map((n) => n.id);

    const parentDest = folder.parentFolderId
      ? folders.find((f) => f.id === folder.parentFolderId)?.name || 'parent folder'
      : notebooks.find((b) => b.id === folder.notebookId)?.title || 'notebook root';

    setConfirmState({
      title: `Delete folder “${folder.name}”?`,
      description:
        allSubtreeNoteIds.length > 0 || descendantIds.length > 0
          ? `Contains ${descendantIds.length} subfolder${descendantIds.length === 1 ? '' : 's'} and ${allSubtreeNoteIds.length} note${allSubtreeNoteIds.length === 1 ? '' : 's'}.`
          : 'This empty folder will be deleted.',
      confirmLabel: 'Delete folder',
      danger: true,
      choices:
        allSubtreeNoteIds.length > 0 || descendantIds.length > 0
          ? [
              {
                value: 'move-to-parent',
                label: `Move contents up to ${parentDest}`,
                description: 'Keeps all subfolders and notes safe inside the parent location.',
              },
              {
                value: 'trash-notes',
                label: 'Delete subfolders & move notes to Trash',
                description: 'Removes this folder tree and moves contained notes to Trash.',
              },
            ]
          : undefined,
      defaultChoice: 'move-to-parent',
      onConfirm: async (choice) => {
        const strategy = choice === 'trash-notes' ? 'trash-notes' : 'move-to-parent';

        if (strategy === 'move-to-parent') {
          setFolders((prev) =>
            prev
              .filter((f) => f.id !== folder.id)
              .map((f) =>
                directChildIds.includes(f.id) ? { ...f, parentFolderId: folder.parentFolderId || null } : f,
              ),
          );
          setNotes((prev) =>
            prev.map((n) =>
              directNoteIds.includes(n.id) ? { ...n, folderId: folder.parentFolderId || null } : n,
            ),
          );
        } else {
          setFolders((prev) => prev.filter((f) => !subtreeFolderSet.has(f.id)));
          setNotes((prev) =>
            prev.map((n) =>
              allSubtreeNoteIds.includes(n.id)
                ? { ...n, folderId: null, isTrashed: true, isPinned: false }
                : n,
            ),
          );
        }

        // Safely navigate to parent folder or parent notebook if currently viewing deleted folder
        const viewingDeleted =
          activeView.type === 'folder' &&
          (activeView.id === folder.id || (strategy === 'trash-notes' && subtreeFolderSet.has(activeView.id)));
        if (viewingDeleted) {
          const fallback: WorkspaceView = folder.parentFolderId
            ? { type: 'folder', id: folder.parentFolderId }
            : { type: 'notebook', id: folder.notebookId };
          await navigateTo(fallback, null, { replace: true });
        }

        try {
          await deleteFolderCascade(
            user.uid,
            folder.id,
            folder.parentFolderId || null,
            directChildIds,
            descendantIds,
            directNoteIds,
            allSubtreeNoteIds,
            strategy,
          );
          notify(`Deleted folder “${folder.name}”.`, 'neutral');
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Could not delete folder.', 'error');
        }
      },
    });
  };

  const handleCreateTag = async (name: string, color: string) => {
    if (!user) return;
    try {
      const t = await createTag(user.uid, { name, color });
      setTags((prev) => [...prev, t]);
      notify(`Created tag “${t.name}”.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create tag.', 'error');
    }
  };

  const handleCreateTask = async (input: {
    title: string;
    noteId?: string | null;
    dueDate?: string | null;
    reminderAt?: string | null;
    priority?: TaskPriority;
  }) => {
    if (!user) return;
    try {
      const t = await createTask(user.uid, input);
      setTasks((prev) => [t, ...prev]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create task.', 'error');
    }
  };

  const handleToggleTask = async (taskId: string, isCompleted: boolean) => {
    if (!user) return;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, isCompleted } : t)));
    try {
      await updateTask(user.uid, taskId, { isCompleted });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update task.', 'error');
    }
  };

  const handleUploadAttachment = async (file: File, description?: string) => {
    if (!user || !activeNote) return;
    if (file.size > 4_500_000) {
      notify('File exceeds the 4.5 MB attachment limit.', 'error');
      return;
    }
    try {
      let dataUrl: string | null = null;
      let extractedText: string | null = null;

      if (file.type.startsWith('image/')) {
        dataUrl = await compressImageToDataUrl(file);
      } else if (
        file.type.startsWith('text/') ||
        /\.(md|txt|json|csv|xml|log)$/i.test(file.name)
      ) {
        extractedText = (await file.text()).slice(0, 95000);
      } else if (file.size <= 320_000 && (file.type === 'application/pdf' || file.type.startsWith('audio/'))) {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result || ''));
          r.onerror = () => reject(new Error('Failed to read file.'));
          r.readAsDataURL(file);
        });
      }

      const att = await createAttachment(user.uid, {
        noteId: activeNote.id,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        description: description || '',
        dataUrl,
        extractedText,
      });
      setAttachments((prev) => [att, ...prev]);
      notify(
        extractedText ? `Attached & indexed “${file.name}”.` : `Attached “${file.name}”.`,
        'success',
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not attach file.', 'error');
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!user) return;
    setAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
    try {
      await deleteAttachment(user.uid, attachmentId);
      notify('Attachment removed.', 'neutral');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove attachment.', 'error');
    }
  };

  const handleLoadStarterKit = async () => {
    if (!user) return;
    setLoadingStarter(true);
    try {
      await loadStarterKit(user.uid);
      await refreshWorkspace(user.uid);
      notify('Starter workspace loaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load starter kit.', 'error');
    } finally {
      setLoadingStarter(false);
    }
  };

  const handleSaveRecentSearch = (q: string) => {
    if (!user) return;
    const prev = profile?.recentSearches || [];
    const next = [q, ...prev.filter((item) => item !== q)].slice(0, 10);
    setProfile((p) => (p ? { ...p, recentSearches: next } : p));
    void updateUserProfile(user.uid, { recentSearches: next });
  };

  const handleClearRecentSearches = () => {
    if (!user) return;
    setProfile((p) => (p ? { ...p, recentSearches: [] } : p));
    void updateUserProfile(user.uid, { recentSearches: [] });
  };

  // Build contextual Breadcrumbs for current location
  const breadcrumbs: BreadcrumbItem[] = useMemo(() => {
    const items: BreadcrumbItem[] = [
      {
        id: 'home',
        label: 'Home',
        kind: 'home',
        onClick: () => void handleSelectView({ type: 'dashboard' }),
      },
    ];

    if (activeNote) {
      if (activeNote.notebookId) {
        const nb = notebooks.find((n) => n.id === activeNote.notebookId);
        if (nb) {
          items.push({
            id: `nb:${nb.id}`,
            label: nb.title,
            kind: 'notebook',
            onClick: () => void handleSelectView({ type: 'notebook', id: nb.id }),
          });
        }
        if (activeNote.folderId) {
          const chain = getFolderAncestorChain(activeNote.folderId, folders);
          chain.forEach((f) => {
            items.push({
              id: `fld:${f.id}`,
              label: f.name,
              kind: 'folder',
              onClick: () => void handleSelectView({ type: 'folder', id: f.id }),
            });
          });
        }
      } else {
        items.push({
          id: 'all',
          label: 'All Notes',
          kind: 'section',
          onClick: () => void handleSelectView({ type: 'all' }),
        });
      }
      items.push({
        id: `note:${activeNote.id}`,
        label: activeNote.title || 'Untitled Note',
        kind: 'note',
      });
      return items;
    }

    if (activeView.type === 'notebook') {
      const nb = notebooks.find((n) => n.id === activeView.id);
      if (nb) items.push({ id: `nb:${nb.id}`, label: nb.title, kind: 'notebook' });
    } else if (activeView.type === 'folder') {
      const f = folders.find((x) => x.id === activeView.id);
      if (f) {
        const nb = notebooks.find((n) => n.id === f.notebookId);
        if (nb) {
          items.push({
            id: `nb:${nb.id}`,
            label: nb.title,
            kind: 'notebook',
            onClick: () => void handleSelectView({ type: 'notebook', id: nb.id }),
          });
        }
        const chain = getFolderAncestorChain(f.id, folders);
        chain.forEach((ancestor, idx) => {
          items.push({
            id: `fld:${ancestor.id}`,
            label: ancestor.name,
            kind: 'folder',
            onClick:
              idx < chain.length - 1
                ? () => void handleSelectView({ type: 'folder', id: ancestor.id })
                : undefined,
          });
        });
      }
    } else if (activeView.type === 'tag') {
      const t = tags.find((tg) => tg.id === activeView.id);
      items.push({ id: `tag:${activeView.id}`, label: t ? `#${t.name}` : 'Tag', kind: 'tag' });
    } else if (activeView.type !== 'dashboard') {
      items.push({
        id: activeView.type,
        label: getViewLabel(activeView, notebooks, folders, tags),
        kind: 'section',
      });
    }

    return items;
  }, [activeNote, activeView, notebooks, folders, tags, handleSelectView]);

  // Filtered note lists per view
  const collectionMeta = useMemo(() => {
    const active = notes.filter((n) => !n.isTrashed && !n.isArchived);
    switch (activeView.type) {
      case 'all':
        return { title: 'All Notes', subtitle: 'Every active note in your workspace', notes: active };
      case 'recent': {
        if (recentMode === 'viewed') {
          const noteMap = new Map(active.map((n) => [n.id, n]));
          const viewed = recentlyViewedIds.map((id) => noteMap.get(id)).filter(Boolean) as Note[];
          return {
            title: 'Recent Notes',
            subtitle: 'Notes you opened most recently',
            notes: viewed,
          };
        }
        return {
          title: 'Recent Notes',
          subtitle: 'Sorted by latest edits',
          notes: active
            .slice()
            .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt))
            .slice(0, 30),
        };
      }
      case 'favorites':
        return { title: 'Favorites', subtitle: 'Starred for quick reference', notes: active.filter((n) => n.isFavorite) };
      case 'pinned':
        return { title: 'Pinned Notes', subtitle: 'Always kept within reach', notes: active.filter((n) => n.isPinned) };
      case 'archive':
        return {
          title: 'Archive',
          subtitle: 'Completed or paused notes kept for reference',
          notes: notes.filter((n) => !n.isTrashed && n.isArchived),
        };
      case 'notebook': {
        const nb = notebooks.find((b) => b.id === activeView.id);
        return {
          title: nb?.title || 'Notebook',
          subtitle: nb?.description || undefined,
          notes: active.filter((n) => n.notebookId === activeView.id),
        };
      }
      case 'folder': {
        const f = folders.find((fl) => fl.id === activeView.id);
        return {
          title: f?.name || 'Folder',
          subtitle: 'Folder contents',
          notes: active.filter((n) => n.folderId === activeView.id),
        };
      }
      case 'tag': {
        const t = tags.find((tg) => tg.id === activeView.id);
        return {
          title: t ? `#${t.name}` : 'Tag',
          subtitle: 'Notes tagged with this label',
          notes: active.filter((n) => n.tagIds.includes(activeView.id)),
        };
      }
      case 'trash':
        return {
          title: 'Trash',
          subtitle: 'Restore or permanently remove deleted notes',
          notes: notes.filter((n) => n.isTrashed),
        };
      default:
        return { title: 'All Notes', notes: active };
    }
  }, [activeView, notes, notebooks, folders, tags, recentMode, recentlyViewedIds]);

  const currentScopeNotebookId = activeNote?.notebookId || (activeView.type === 'notebook' ? activeView.id : activeView.type === 'folder' ? folders.find((f) => f.id === activeView.id)?.notebookId : null);
  const currentScopeFolderId = activeNote?.folderId || (activeView.type === 'folder' ? activeView.id : null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <p className="font-display text-lg text-ink-muted">Opening Folio…</p>
      </div>
    );
  }

  if (!user) {
    return <SignInView theme={theme} onToggleTheme={handleToggleTheme} />;
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-canvas text-ink">
      {/* Left Sidebar */}
      {!focusMode && !fullScreen && !sidebarCollapsed && (
        <Sidebar
          profile={profile}
          theme={theme}
          activeView={activeView}
          activeNoteId={activeNoteId}
          notebooks={notebooks}
          folders={folders}
          tags={tags}
          notes={notes}
          tasks={tasks}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          onCollapse={() => {
            setSidebarCollapsed(true);
            void updateUserProfile(user.uid, { sidebarCollapsed: true });
          }}
          onToggleTheme={handleToggleTheme}
          onSelectView={handleSelectView}
          onQuickCreateNote={(opts) => void handleCreateNote(opts)}
          onOpenQuickCapture={() => setQuickCaptureOpen(true)}
          onOpenCreateNotebookModal={() => {
            setEditingNotebook(null);
            setNotebookModalOpen(true);
          }}
          onOpenEditNotebookModal={(nb) => {
            setEditingNotebook(nb);
            setNotebookModalOpen(true);
          }}
          onOpenSearch={() => setSearchOpen(true)}
          onCreateFolder={(name, nbId, parentId) => void handleCreateFolder(name, nbId, parentId)}
          onRenameFolder={(id, name) => void handleRenameFolder(id, name)}
          onRequestMoveFolder={(folder) => setMoveTarget({ kind: 'folder', folder })}
          onRequestDeleteFolder={handleRequestDeleteFolder}
          onDropMoveNotes={(ids, nbId, fldId) => void handleMoveNotes(ids, nbId, fldId)}
          onDropMoveFolder={(folderId, nbId, parentId) => void handleMoveFolder(folderId, nbId, parentId)}
          onReorderNotebooks={(ids) => void handleReorderNotebooks(ids)}
          onToggleFavoriteNotebook={(nb) => void handleToggleFavoriteNotebook(nb)}
          onToggleArchiveNotebook={(nb) => void handleToggleArchiveNotebook(nb)}
          onRequestDeleteNotebook={handleRequestDeleteNotebook}
          onCreateTag={(name, color) => void handleCreateTag(name, color)}
          onSignOut={() => void signOutUser()}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Compact Top Bar when sidebar is collapsed or on mobile (for non-editor views) */}
        {!activeNote && !fullScreen && (
          <header className={`${sidebarCollapsed || focusMode ? 'flex' : 'flex lg:hidden'} h-12 px-3 sm:px-5 border-b border-border items-center justify-between gap-3 shrink-0 bg-canvas`}>
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth >= 1024) {
                    setSidebarCollapsed(false);
                    setFocusMode(false);
                    void updateUserProfile(user.uid, { sidebarCollapsed: false });
                  } else {
                    setMobileNavOpen(true);
                  }
                }}
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                aria-label="Open navigation"
              >
                {sidebarCollapsed ? <PanelLeft className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleSelectView({ type: 'dashboard' })}
                className="font-display text-base font-semibold text-ink whitespace-nowrap cursor-pointer"
              >
                Folio
              </button>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                aria-label="Search notes"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileRightOpen(true)}
                className="xl:hidden p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer"
                aria-label="Open inspector"
              >
                <PanelRight className="w-4 h-4" />
              </button>
            </div>
          </header>
        )}

        {/* In-app Reminder Banner */}
        {dueReminder && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 flex items-center justify-between gap-3 text-xs">
            <span className="flex items-center gap-2 text-amber-900 dark:text-amber-200 min-w-0">
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate font-medium">Reminder: {dueReminder.title}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  void handleToggleTask(dueReminder.id, true);
                  setDueReminder(null);
                }}
                className="font-medium text-amber-900 dark:text-amber-200 hover:underline cursor-pointer"
              >
                Complete
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const prev = JSON.parse(localStorage.getItem('folio_dismissed_reminders') || '[]');
                    localStorage.setItem('folio_dismissed_reminders', JSON.stringify([...prev, dueReminder.id]));
                  } catch {
                    // ignore
                  }
                  setDueReminder(null);
                }}
                className="p-0.5 text-amber-800 dark:text-amber-300 cursor-pointer"
                aria-label="Dismiss reminder"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Workspace View */}
        <main ref={mainScrollRef} className="flex-1 overflow-y-auto min-h-0">
          {loadingWorkspace ? (
            <div className="max-w-4xl mx-auto px-8 py-12 space-y-4 animate-pulse">
              <div className="h-9 w-56 rounded-lg bg-sidebar" />
              <div className="h-12 w-full rounded-xl bg-sidebar" />
              <div className="grid sm:grid-cols-2 gap-4 pt-4">
                <div className="h-28 rounded-xl bg-sidebar" />
                <div className="h-28 rounded-xl bg-sidebar" />
              </div>
            </div>
          ) : activeNote ? (
            <RichEditor
              note={activeNote}
              allNotes={notes}
              notebooks={notebooks}
              tags={tags}
              saveStatus={saveStatus}
              focusMode={focusMode}
              fullScreen={fullScreen}
              sidebarCollapsed={sidebarCollapsed}
              rightPanelOpen={rightPanelOpen}
              editorWidth={profile?.editorWidth || 'normal'}
              editorFontSize={profile?.editorFontSize || 'md'}
              breadcrumbs={breadcrumbs}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              backLabel={backLabel}
              prevNote={prevNote}
              nextNote={nextNote}
              onBack={handleBack}
              onForward={handleForward}
              onOpenSidebar={() => {
                if (window.innerWidth >= 1024) {
                  setSidebarCollapsed(false);
                  setFocusMode(false);
                  void updateUserProfile(user.uid, { sidebarCollapsed: false });
                } else {
                  setMobileNavOpen(true);
                }
              }}
              onChangeTitle={handleUpdateActiveNoteTitle}
              onChangeContent={handleUpdateActiveNoteContent}
              onForceSave={() => void flushSave()}
              onTogglePin={() => void handleUpdateNoteMeta(activeNote.id, { isPinned: !activeNote.isPinned })}
              onToggleFavorite={() => void handleUpdateNoteMeta(activeNote.id, { isFavorite: !activeNote.isFavorite })}
              onToggleArchive={() => void handleToggleArchiveNote(activeNote)}
              onRequestMove={() =>
                setMoveTarget({
                  kind: 'notes',
                  noteIds: [activeNote.id],
                  title: `“${activeNote.title || 'Untitled Note'}”`,
                  currentNotebookId: activeNote.notebookId,
                  currentFolderId: activeNote.folderId,
                })
              }
              onDuplicate={() => void handleDuplicateNote(activeNote)}
              onTrash={() => void handleTrashNote(activeNote)}
              onToggleFocus={() => setFocusMode((v) => !v)}
              onToggleFullScreen={() => setFullScreen((v) => !v)}
              onToggleRightPanel={() => {
                if (window.innerWidth >= 1280) {
                  const next = !rightPanelOpen;
                  setRightPanelOpen(next);
                  void updateUserProfile(user.uid, { rightPanelCollapsed: !next });
                } else {
                  setMobileRightOpen(true);
                }
              }}
              onNavigateNote={(id) => void handleOpenNote(id)}
              onUploadFile={(file) => void handleUploadAttachment(file)}
              onAiError={(msg) => notify(msg, 'error')}
              theme={theme}
              onToggleTheme={handleToggleTheme}
              onExternalInsertRef={editorInsertRef}
            />
          ) : activeView.type === 'dashboard' ? (
            <DashboardView
              profile={profile}
              notes={notes}
              notebooks={notebooks}
              folders={folders}
              tasks={tasks}
              loadingStarter={loadingStarter}
              onLoadStarterKit={() => void handleLoadStarterKit()}
              onQuickCreateNote={(title) => void handleCreateNote({ title })}
              onCreateFromTemplate={handleCreateFromTemplate}
              onOpenNote={(id) => void handleOpenNote(id)}
              onSelectView={(v) => void handleSelectView(v)}
              onToggleTask={(id, completed) => void handleToggleTask(id, completed)}
              onCreateTask={(title, dueDate) => void handleCreateTask({ title, dueDate, priority: 'medium' })}
            />
          ) : activeView.type === 'tasks' || activeView.type === 'reminders' ? (
            <TasksView
              key={activeView.type}
              mode={activeView.type}
              tasks={tasks}
              notes={notes}
              breadcrumbs={breadcrumbs}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              backLabel={backLabel}
              onBack={handleBack}
              onForward={handleForward}
              onCreateTask={(input) => void handleCreateTask(input)}
              onToggleTask={(id, completed) => void handleToggleTask(id, completed)}
              onUpdateTask={(id, patch) => {
                setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
                void updateTask(user.uid, id, patch);
              }}
              onDeleteTask={(id) => {
                setTasks((prev) => prev.filter((t) => t.id !== id));
                void deleteTask(user.uid, id);
              }}
              onOpenNote={(id) => void handleOpenNote(id)}
            />
          ) : activeView.type === 'settings' ? (
            <SettingsView
              profile={profile}
              theme={theme}
              editorWidth={profile?.editorWidth || 'normal'}
              editorFontSize={profile?.editorFontSize || 'md'}
              notebooks={notebooks}
              folders={folders}
              tags={tags}
              notes={notes}
              tasks={tasks}
              breadcrumbs={breadcrumbs}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              backLabel={backLabel}
              onBack={handleBack}
              onForward={handleForward}
              onToggleTheme={handleToggleTheme}
              onUpdatePrefs={(patch) => {
                setProfile((p) => (p ? { ...p, ...patch } : p));
                void updateUserProfile(user.uid, patch);
              }}
              onImportMarkdownNote={(title, contentHtml) => {
                void handleCreateNote({ title, contentHtml });
                notify(`Imported “${title}”.`, 'success');
              }}
              onImportBackupJson={async (data) => {
                const incoming = (data.notes || []).slice(0, 25);
                for (const item of incoming) {
                  await createNote(user.uid, {
                    title: String(item.title || 'Imported Note'),
                    contentHtml: item.contentHtml || simpleMarkdownToHtml(item.contentText || ''),
                  });
                }
                await refreshWorkspace(user.uid);
                notify(`Imported ${incoming.length} notes from backup.`, 'success');
              }}
              onDeleteNotebook={(id) => {
                const nb = notebooks.find((b) => b.id === id);
                if (nb) handleRequestDeleteNotebook(nb);
              }}
              onDeleteTag={async (id) => {
                setTags((prev) => prev.filter((t) => t.id !== id));
                await deleteTag(user.uid, id);
                notify('Tag deleted.', 'neutral');
              }}
              onLoadStarterKit={() => void handleLoadStarterKit()}
              onSignOut={() => void signOutUser()}
            />
          ) : (
            <NotesCollectionView
              title={collectionMeta.title}
              subtitle={collectionMeta.subtitle}
              view={activeView}
              notes={collectionMeta.notes}
              allNotes={notes}
              notebooks={notebooks}
              folders={folders}
              tags={tags}
              viewMode={viewMode}
              breadcrumbs={breadcrumbs}
              canGoBack={canGoBack}
              canGoForward={canGoForward}
              backLabel={backLabel}
              highlightedNoteId={highlightedNoteId}
              recentMode={recentMode}
              onChangeRecentMode={setRecentMode}
              onBack={handleBack}
              onForward={handleForward}
              onChangeViewMode={(mode) => {
                setViewMode(mode);
                void updateUserProfile(user.uid, { defaultView: mode });
              }}
              onOpenNote={(id, orderedIds) => void handleOpenNote(id, orderedIds)}
              onOpenFolder={(folderId) => void handleSelectView({ type: 'folder', id: folderId })}
              onCreateNote={() => void handleCreateNote()}
              onCreateFolderHere={
                activeView.type === 'notebook'
                  ? (name) => void handleCreateFolder(name, activeView.id, null)
                  : activeView.type === 'folder'
                    ? (name) => {
                        const f = folders.find((x) => x.id === activeView.id);
                        if (f) void handleCreateFolder(name, f.notebookId, f.id);
                      }
                    : undefined
              }
              onTogglePin={(n) => void handleUpdateNoteMeta(n.id, { isPinned: !n.isPinned })}
              onToggleFavorite={(n) => void handleUpdateNoteMeta(n.id, { isFavorite: !n.isFavorite })}
              onToggleArchive={(n) => void handleToggleArchiveNote(n)}
              onDuplicateNote={(n) => void handleDuplicateNote(n)}
              onRequestMoveNotes={(noteIds, title, nbId, fldId) =>
                setMoveTarget({ kind: 'notes', noteIds, title, currentNotebookId: nbId, currentFolderId: fldId })
              }
              onDropMoveNotes={(noteIds, nbId, fldId) => void handleMoveNotes(noteIds, nbId, fldId)}
              onTrashNote={(n) => void handleTrashNote(n)}
              onRestoreNote={(n) => void handleRestoreNote(n)}
              onDeleteForever={handleDeleteForever}
              onBulkPin={(ids, pin) => void handleBulkPin(ids, pin)}
              onBulkArchive={(ids, archive) => void handleBulkArchive(ids, archive)}
              onBulkTrash={(ids) => void handleBulkTrash(ids)}
              onBulkRestore={(ids) => void handleBulkRestore(ids)}
              onBulkDeleteForever={handleBulkDeleteForever}
              onEmptyTrash={handleEmptyTrash}
            />
          )}
        </main>
      </div>

      {/* Contextual Right Panel */}
      {!focusMode && !fullScreen && (rightPanelOpen || mobileRightOpen) && (
        <RightPanel
          activeNote={activeNote}
          allNotes={notes}
          notebooks={notebooks}
          folders={folders}
          tags={tags}
          tasks={tasks}
          attachments={attachments}
          activeTab={rightPanelTab}
          mobileOpen={mobileRightOpen}
          onCloseMobile={() => setMobileRightOpen(false)}
          onClose={() => {
            setRightPanelOpen(false);
            void updateUserProfile(user.uid, { rightPanelCollapsed: true });
          }}
          onTabChange={setRightPanelTab}
          onUpdateNoteMeta={(patch) => activeNote && void handleUpdateNoteMeta(activeNote.id, patch)}
          onOpenNote={(id) => void handleOpenNote(id)}
          onOpenNotebook={(nbId) => void handleSelectView({ type: 'notebook', id: nbId })}
          onOpenFolder={(fldId) => void handleSelectView({ type: 'folder', id: fldId })}
          onCreateTask={(title, noteId, priority) => void handleCreateTask({ title, noteId, priority })}
          onToggleTask={(id, completed) => void handleToggleTask(id, completed)}
          onUploadAttachment={(file, desc) => void handleUploadAttachment(file, desc)}
          onDeleteAttachment={(id) => void handleDeleteAttachment(id)}
          onInsertIntoEditor={(html, mode) => editorInsertRef.current?.(html, mode)}
          onNotify={notify}
        />
      )}

      {/* Global Overlays */}
      <SearchModal
        open={searchOpen}
        notes={notes}
        notebooks={notebooks}
        folders={folders}
        tags={tags}
        attachments={attachments}
        recentSearches={profile?.recentSearches || []}
        recentlyViewedNoteIds={recentlyViewedIds}
        currentNotebookId={currentScopeNotebookId}
        currentFolderId={currentScopeFolderId}
        onClose={() => setSearchOpen(false)}
        onOpenNote={(id) => void handleOpenNote(id)}
        onOpenNotebook={(nbId) => void handleSelectView({ type: 'notebook', id: nbId })}
        onOpenFolder={(fldId) => void handleSelectView({ type: 'folder', id: fldId })}
        onCreateNoteWithTitle={(title) => void handleCreateNote({ title })}
        onSaveRecentSearch={handleSaveRecentSearch}
        onClearRecentSearches={handleClearRecentSearches}
      />

      <QuickCaptureModal
        open={quickCaptureOpen}
        notebooks={notebooks}
        defaultNotebookId={currentScopeNotebookId}
        onClose={() => setQuickCaptureOpen(false)}
        onSaveNote={(title, body, nbId) =>
          void handleCreateNote({
            title,
            contentHtml: body ? simpleMarkdownToHtml(body) : '<p></p>',
            notebookId: nbId,
            folderId: nbId === currentScopeNotebookId ? currentScopeFolderId : null,
          })
        }
        onSaveTask={(title, dueDate, priority) => {
          void handleCreateTask({ title, dueDate, priority });
          notify('Task saved.', 'success');
        }}
      />

      <NotebookModal
        open={notebookModalOpen}
        editingNotebook={editingNotebook}
        onClose={() => {
          setNotebookModalOpen(false);
          setEditingNotebook(null);
        }}
        onSubmit={(data) => void handleSaveNotebookModal(data)}
      />

      <MoveItemModal
        target={moveTarget}
        notebooks={notebooks}
        folders={folders}
        onClose={() => setMoveTarget(null)}
        onMove={(nbId, fldId) => {
          if (!moveTarget) return;
          if (moveTarget.kind === 'notes') {
            void handleMoveNotes(moveTarget.noteIds, nbId, fldId);
          } else if (nbId) {
            void handleMoveFolder(moveTarget.folder.id, nbId, fldId);
          }
        }}
      />

      <ConfirmDialog state={confirmState} onClose={() => setConfirmState(null)} />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-xs">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="px-4 py-2.5 rounded-xl bg-surface border border-border-strong shadow-lg text-xs text-ink flex items-center justify-between gap-3 folio-fade-in"
            >
              <span>{t.message}</span>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    setToasts((prev) => prev.filter((item) => item.id !== t.id));
                  }}
                  className="font-semibold text-accent hover:underline shrink-0 cursor-pointer"
                >
                  {t.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FolioApp />
    </ErrorBoundary>
  );
}
