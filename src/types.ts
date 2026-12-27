import type { Timestamp } from 'firebase/firestore';

export type ThemeMode = 'light' | 'dark';
export type NoteViewMode = 'list' | 'grid' | 'compact';
export type EditorWidth = 'narrow' | 'normal' | 'wide';
export type EditorFontSize = 'sm' | 'md' | 'lg';
export type TaskPriority = 'low' | 'medium' | 'high';
export type SortOption = 'updatedAt' | 'createdAt' | 'titleAsc' | 'titleDesc' | 'sortOrder';

export type WorkspaceView =
  | { type: 'dashboard' }
  | { type: 'all' }
  | { type: 'recent' }
  | { type: 'favorites' }
  | { type: 'pinned' }
  | { type: 'archive' }
  | { type: 'notebook'; id: string }
  | { type: 'folder'; id: string }
  | { type: 'tag'; id: string }
  | { type: 'tasks' }
  | { type: 'reminders' }
  | { type: 'trash' }
  | { type: 'settings' };

export type DateFilter = 'all' | 'today' | 'week' | 'month';
export type SearchScope = 'all' | 'notebook' | 'folder';
export type NotebookIconKey =
  | 'book'
  | 'briefcase'
  | 'lightbulb'
  | 'compass'
  | 'layers'
  | 'feather'
  | 'flask'
  | 'heart'
  | 'bookmark'
  | 'folder';

export interface BreadcrumbItem {
  id: string;
  label: string;
  kind?: 'home' | 'section' | 'notebook' | 'folder' | 'tag' | 'note';
  onClick?: () => void;
}

export interface NavEntry {
  key: string;
  view: WorkspaceView;
  noteId: string | null;
  scrollTop?: number;
  selectedNoteId?: string | null;
}

export type RightPanelTab = 'info' | 'links' | 'ai' | 'ask';

export interface UserProfile {
  displayName: string;
  email: string;
  photoURL?: string | null;
  theme: ThemeMode;
  defaultView: NoteViewMode;
  editorWidth?: EditorWidth;
  editorFontSize?: EditorFontSize;
  sidebarCollapsed?: boolean;
  rightPanelCollapsed?: boolean;
  starterKitLoaded?: boolean;
  recentSearches?: string[];
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Notebook {
  id: string;
  title: string;
  description?: string | null;
  coverImage?: string | null;
  accentColor?: string | null;
  icon?: NotebookIconKey | string | null;
  isFavorite: boolean;
  isArchived?: boolean;
  sortOrder: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Folder {
  id: string;
  name: string;
  notebookId: string;
  parentFolderId?: string | null;
  sortOrder: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Note {
  id: string;
  title: string;
  contentHtml: string;
  contentText: string;
  excerpt: string;
  notebookId?: string | null;
  folderId?: string | null;
  tagIds: string[];
  linkedNoteIds: string[];
  isPinned: boolean;
  isFavorite: boolean;
  isArchived?: boolean;
  isTrashed: boolean;
  trashedAt?: Timestamp | null;
  sortOrder: number;
  wordCount: number;
  charCount: number;
  readingTimeMin: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TaskItem {
  id: string;
  title: string;
  noteId?: string | null;
  dueDate?: string | null;
  reminderAt?: string | null;
  priority: TaskPriority;
  isCompleted: boolean;
  completedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Attachment {
  id: string;
  noteId: string;
  name: string;
  mimeType: string;
  size: number;
  description?: string | null;
  dataUrl?: string | null;
  extractedText?: string | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  title: string;
  contentHtml: string;
}

export interface HeadingItem {
  id: string;
  level: number;
  text: string;
}

export interface AiCitation {
  noteId: string;
  title: string;
  quote: string;
}

export interface AiConnectionSuggestion {
  noteId: string;
  title: string;
  reason: string;
}

export interface AiAskMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: AiCitation[];
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'local';

export interface ToastMessage {
  id: string;
  message: string;
  tone?: 'neutral' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}
