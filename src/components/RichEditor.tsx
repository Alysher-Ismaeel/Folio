import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import {
  Archive,
  ArchiveRestore,
  Bold,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Code,
  Code2,
  Copy,
  FileDown,
  FolderInput,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Pin,
  Quote,
  Redo2,
  Sigma,
  Sparkles,
  Star,
  Strikethrough,
  Sun,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react';
import { MathNode } from '../lib/mathExtension';
import { runAiTransform, type AiTransformAction } from '../lib/aiClient';
import {
  compressImageToDataUrl,
  formatRelativeDate,
  htmlToSimpleMarkdown,
  simpleMarkdownToHtml,
} from '../lib/utils';
import { Breadcrumbs } from './Breadcrumbs';
import { Button, IconButton } from './ui';
import type { BreadcrumbItem, EditorFontSize, EditorWidth, Note, Notebook, SaveStatus, Tag, ThemeMode } from '../types';

const lowlight = createLowlight(common);

interface SlashItem {
  id: string;
  label: string;
  description: string;
  group: 'Blocks' | 'AI';
  keywords: string;
  action: () => void;
}

interface RichEditorProps {
  note: Note;
  allNotes: Note[];
  notebooks?: Notebook[];
  tags: Tag[];
  saveStatus: SaveStatus;
  focusMode: boolean;
  fullScreen: boolean;
  sidebarCollapsed?: boolean;
  rightPanelOpen: boolean;
  editorWidth: EditorWidth;
  editorFontSize: EditorFontSize;
  breadcrumbs: BreadcrumbItem[];
  canGoBack: boolean;
  canGoForward: boolean;
  backLabel?: string;
  prevNote?: { id: string; title: string } | null;
  nextNote?: { id: string; title: string } | null;
  onBack: () => void;
  onForward: () => void;
  onOpenSidebar?: () => void;
  onChangeTitle: (title: string) => void;
  onChangeContent: (html: string) => void;
  onForceSave: () => void;
  onTogglePin: () => void;
  onToggleFavorite: () => void;
  onToggleArchive: () => void;
  onRequestMove: () => void;
  onDuplicate: () => void;
  onTrash: () => void;
  onToggleFocus: () => void;
  onToggleFullScreen: () => void;
  onToggleRightPanel: () => void;
  onNavigateNote: (noteId: string) => void;
  onUploadFile: (file: File) => void;
  onAiError: (msg: string) => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onExternalInsertRef?: React.MutableRefObject<((html: string, mode?: 'insert' | 'replace') => void) | null>;
}

export function RichEditor({
  note,
  allNotes,
  notebooks = [],
  tags,
  saveStatus,
  focusMode,
  fullScreen,
  sidebarCollapsed = false,
  rightPanelOpen,
  editorWidth,
  editorFontSize,
  breadcrumbs,
  canGoBack,
  canGoForward,
  backLabel,
  prevNote,
  nextNote,
  onBack,
  onForward,
  onOpenSidebar,
  onChangeTitle,
  onChangeContent,
  onForceSave,
  onTogglePin,
  onToggleFavorite,
  onToggleArchive,
  onRequestMove,
  onDuplicate,
  onTrash,
  onToggleFocus,
  onToggleFullScreen,
  onToggleRightPanel,
  onNavigateNote,
  onUploadFile,
  onAiError,
  theme = 'light',
  onToggleTheme,
  onExternalInsertRef,
}: RichEditorProps) {
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashPos, setSlashPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [slashRange, setSlashRange] = useState<{ from: number; to: number } | null>(null);

  const [wikiOpen, setWikiOpen] = useState(false);
  const [wikiQuery, setWikiQuery] = useState('');
  const [wikiIndex, setWikiIndex] = useState(0);
  const [wikiPos, setWikiPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [wikiRange, setWikiRange] = useState<{ from: number; to: number } | null>(null);

  const [bubble, setBubble] = useState<{ top: number; left: number; text: string; from: number; to: number } | null>(null);
  const [aiPreview, setAiPreview] = useState<{ label: string; text: string; from?: number; to?: number } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [mathModalOpen, setMathModalOpen] = useState(false);
  const [mathInput, setMathInput] = useState('');
  const [mathDisplay, setMathDisplay] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const lastNoteIdRef = useRef(note.id);

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  void notebooks;

  // Close overflow menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: { class: 'folio-link', rel: 'noopener noreferrer', target: '_blank' },
        },
      }),
      Highlight.configure({ multicolor: false }),
      Image.configure({ inline: false, allowBase64: true }),
      Placeholder.configure({
        placeholder: 'Write something, or type / for blocks and AI…',
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      CodeBlockLowlight.configure({ lowlight }),
      MathNode,
    ],
    content: note.contentHtml || '<p></p>',
    editorProps: {
      attributes: {
        class: 'focus:outline-none',
      },
      handleClick(_view, _pos, event) {
        const target = event.target as HTMLElement | null;
        const wiki = target?.closest('a[data-note-id]') as HTMLAnchorElement | null;
        if (wiki) {
          const targetId = wiki.getAttribute('data-note-id');
          if (targetId) {
            event.preventDefault();
            onNavigateNote(targetId);
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChangeContent(ed.getHTML());

      const { from } = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(Math.max(0, from - 40), from, '\n', ' ');
      const slashMatch = /(?:^|\s)\/([a-zA-Z0-9_-]{0,20})$/.exec(textBefore);
      const wikiMatch = /\[\[([^\[\]]{0,32})$/.exec(textBefore);

      if (slashMatch) {
        const coords = ed.view.coordsAtPos(from);
        const containerRect = containerRef.current?.getBoundingClientRect();
        const top = coords.bottom - (containerRect?.top || 0) + (containerRef.current?.scrollTop || 0) + 6;
        const left = Math.min(
          Math.max(12, coords.left - (containerRect?.left || 0)),
          Math.max(12, (containerRect?.width || 600) - 260),
        );
        setSlashPos({ top, left });
        setSlashQuery(slashMatch[1]);
        setSlashRange({ from: from - slashMatch[1].length - 1, to: from });
        setSlashIndex(0);
        setSlashOpen(true);
        setWikiOpen(false);
      } else if (wikiMatch) {
        const coords = ed.view.coordsAtPos(from);
        const containerRect = containerRef.current?.getBoundingClientRect();
        const top = coords.bottom - (containerRect?.top || 0) + (containerRef.current?.scrollTop || 0) + 6;
        const left = Math.min(
          Math.max(12, coords.left - (containerRect?.left || 0)),
          Math.max(12, (containerRect?.width || 600) - 250),
        );
        setWikiPos({ top, left });
        setWikiQuery(wikiMatch[1]);
        setWikiRange({ from: from - wikiMatch[1].length - 2, to: from });
        setWikiIndex(0);
        setWikiOpen(true);
        setSlashOpen(false);
      } else {
        setSlashOpen(false);
        setWikiOpen(false);
      }
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to, empty } = ed.state.selection;
      if (empty || to - from < 1) {
        setBubble(null);
        return;
      }
      const text = ed.state.doc.textBetween(from, to, ' ').trim();
      if (!text) {
        setBubble(null);
        return;
      }
      const start = ed.view.coordsAtPos(from);
      const end = ed.view.coordsAtPos(to);
      const containerRect = containerRef.current?.getBoundingClientRect();
      const midX = (start.left + end.left) / 2 - (containerRect?.left || 0);
      const top = Math.max(8, start.top - (containerRect?.top || 0) + (containerRef.current?.scrollTop || 0) - 46);
      setBubble({
        top,
        left: Math.min(Math.max(16, midX - 165), Math.max(16, (containerRect?.width || 600) - 340)),
        text,
        from,
        to,
      });
    },
  });

  useEffect(() => {
    if (!editor) return;
    if (lastNoteIdRef.current !== note.id) {
      lastNoteIdRef.current = note.id;
      editor.commands.setContent(note.contentHtml || '<p></p>', { emitUpdate: false });
      setAiPreview(null);
      setSlashOpen(false);
      setWikiOpen(false);
      setBubble(null);
      setMenuOpen(false);
    }
  }, [editor, note.id, note.contentHtml]);

  useEffect(() => {
    if (!onExternalInsertRef) return;
    onExternalInsertRef.current = (html: string, mode: 'insert' | 'replace' = 'insert') => {
      if (!editor) return;
      if (mode === 'replace') {
        editor.commands.setContent(html, { emitUpdate: true });
      } else {
        editor.chain().focus('end').insertContent(html).run();
      }
    };
    return () => {
      onExternalInsertRef.current = null;
    };
  }, [editor, onExternalInsertRef]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ index: number }>).detail;
      const headings = containerRef.current?.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3');
      const target = headings?.[detail.index] as HTMLElement | undefined;
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.addEventListener('folio:jump-heading', handler);
    return () => window.removeEventListener('folio:jump-heading', handler);
  }, []);

  const triggerInlineAi = useCallback(
    async (action: AiTransformAction, label: string, selectedText?: string, range?: { from: number; to: number }) => {
      if (!editor) return;
      const sourceText = selectedText?.trim() || editor.getText().trim();
      if (!sourceText) {
        onAiError('Write or select some text before running an AI action.');
        return;
      }
      setAiBusy(true);
      setSlashOpen(false);
      setBubble(null);
      try {
        const res = await runAiTransform({ action, text: sourceText, noteTitle: note.title });
        if (res.result) {
          setAiPreview({ label, text: res.result, from: range?.from, to: range?.to });
        }
      } catch (err) {
        onAiError(err instanceof Error ? err.message : 'AI request failed.');
      } finally {
        setAiBusy(false);
      }
    },
    [editor, note.title, onAiError],
  );

  const deleteSlashToken = useCallback(() => {
    if (!editor || !slashRange) return;
    editor.chain().focus().deleteRange(slashRange).run();
    setSlashRange(null);
    setSlashOpen(false);
  }, [editor, slashRange]);

  const slashItems: SlashItem[] = useMemo(() => {
    if (!editor) return [];
    const items: SlashItem[] = [
      { id: 'h1', label: 'Heading 1', description: 'Section title', group: 'Blocks', keywords: 'h1 title', action: () => { deleteSlashToken(); editor.chain().focus().toggleHeading({ level: 1 }).run(); } },
      { id: 'h2', label: 'Heading 2', description: 'Medium heading', group: 'Blocks', keywords: 'h2 subtitle', action: () => { deleteSlashToken(); editor.chain().focus().toggleHeading({ level: 2 }).run(); } },
      { id: 'h3', label: 'Heading 3', description: 'Small heading', group: 'Blocks', keywords: 'h3 subheading', action: () => { deleteSlashToken(); editor.chain().focus().toggleHeading({ level: 3 }).run(); } },
      { id: 'checklist', label: 'Checklist', description: 'To-do items', group: 'Blocks', keywords: 'todo task check', action: () => { deleteSlashToken(); editor.chain().focus().toggleTaskList().run(); } },
      { id: 'bullet', label: 'Bullet list', description: 'Unordered list', group: 'Blocks', keywords: 'ul list', action: () => { deleteSlashToken(); editor.chain().focus().toggleBulletList().run(); } },
      { id: 'numbered', label: 'Numbered list', description: 'Ordered list', group: 'Blocks', keywords: 'ol number', action: () => { deleteSlashToken(); editor.chain().focus().toggleOrderedList().run(); } },
      { id: 'quote', label: 'Quote', description: 'Block quotation', group: 'Blocks', keywords: 'blockquote', action: () => { deleteSlashToken(); editor.chain().focus().toggleBlockquote().run(); } },
      { id: 'code', label: 'Code block', description: 'Syntax highlighted', group: 'Blocks', keywords: 'code pre', action: () => { deleteSlashToken(); editor.chain().focus().toggleCodeBlock().run(); } },
      { id: 'table', label: 'Table', description: '3×3 table', group: 'Blocks', keywords: 'table grid', action: () => { deleteSlashToken(); editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); } },
      { id: 'divider', label: 'Divider', description: 'Horizontal rule', group: 'Blocks', keywords: 'hr line', action: () => { deleteSlashToken(); editor.chain().focus().setHorizontalRule().run(); } },
      { id: 'math', label: 'Math', description: 'LaTeX expression', group: 'Blocks', keywords: 'math latex katex', action: () => { deleteSlashToken(); setMathModalOpen(true); } },
      { id: 'ai-continue', label: 'Continue writing', description: 'Draft next paragraph', group: 'AI', keywords: 'ai continue write', action: () => { deleteSlashToken(); void triggerInlineAi('continue', 'Continued Draft'); } },
      { id: 'ai-summarize', label: 'Summarize note', description: 'Concise overview', group: 'AI', keywords: 'ai summary', action: () => { deleteSlashToken(); void triggerInlineAi('summarize', 'Summary'); } },
      { id: 'ai-checklist', label: 'Create checklist', description: 'Extract action items', group: 'AI', keywords: 'ai checklist todo', action: () => { deleteSlashToken(); void triggerInlineAi('checklist', 'Checklist'); } },
      { id: 'ai-organize', label: 'Organize draft', description: 'Structure with headings', group: 'AI', keywords: 'ai organize clean', action: () => { deleteSlashToken(); void triggerInlineAi('organize', 'Organized Note'); } },
    ];
    const q = slashQuery.trim().toLowerCase();
    return q ? items.filter((item) => item.label.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)) : items;
  }, [editor, slashQuery, deleteSlashToken, triggerInlineAi]);

  const wikiCandidates = useMemo(() => {
    const q = wikiQuery.trim().toLowerCase();
    return allNotes
      .filter((n) => !n.isTrashed && n.id !== note.id)
      .filter((n) => !q || (n.title || '').toLowerCase().includes(q))
      .slice(0, 7);
  }, [allNotes, note.id, wikiQuery]);

  const insertWikiLink = (target: Note) => {
    if (!editor || !wikiRange) return;
    editor
      .chain()
      .focus()
      .deleteRange(wikiRange)
      .insertContent(`<a class="folio-wiki-link" data-note-id="${target.id}">[[${target.title || 'Untitled Note'}]]</a> `)
      .run();
    setWikiOpen(false);
    setWikiRange(null);
  };

  const handleImagePick = async (file: File) => {
    if (!editor) return;
    if (file.type.startsWith('image/')) {
      try {
        const dataUrl = await compressImageToDataUrl(file);
        editor.chain().focus().setImage({ src: dataUrl, alt: file.name }).run();
        onUploadFile(file);
      } catch (err) {
        onAiError(err instanceof Error ? err.message : 'Could not insert image.');
      }
    } else {
      onUploadFile(file);
    }
  };

  const handleExportMarkdown = () => {
    const md = `# ${note.title || 'Untitled Note'}\n\n${htmlToSimpleMarkdown(editor?.getHTML() || note.contentHtml)}`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(note.title || 'note').replace(/[^a-z0-9\-_]+/gi, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuOpen(false);
  };

  const applyAiPreview = (mode: 'replace' | 'insert') => {
    if (!editor || !aiPreview) return;
    const html = simpleMarkdownToHtml(aiPreview.text);
    if (mode === 'replace' && aiPreview.from !== undefined && aiPreview.to !== undefined) {
      editor.chain().focus().deleteRange({ from: aiPreview.from, to: aiPreview.to }).insertContent(html).run();
    } else if (mode === 'replace') {
      editor.commands.setContent(html, { emitUpdate: true });
    } else {
      editor.chain().focus().insertContent(html).run();
    }
    setAiPreview(null);
  };

  const widthClass =
    editorWidth === 'narrow' ? 'max-w-[620px]' : editorWidth === 'wide' ? 'max-w-[920px]' : 'max-w-[720px]';
  const noteTags = note.tagIds.map((id) => tagMap.get(id)).filter(Boolean) as Tag[];

  return (
    <div
      className={`flex flex-col h-full bg-canvas ${fullScreen ? 'fixed inset-0 z-50' : 'relative'}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files[0]) void handleImagePick(files[0]);
      }}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-3 z-40 rounded-lg border border-dashed border-accent bg-accent-soft/60 flex items-center justify-center">
          <p className="text-[13px] font-medium text-accent">Drop file to attach</p>
        </div>
      )}

      {/* Single calm top chrome bar with Back/Forward + Breadcrumbs + Smart Note Switcher */}
      <div className="h-12 px-3 sm:px-5 border-b border-border flex items-center justify-between gap-3 shrink-0 bg-canvas">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {!fullScreen && onOpenSidebar && (
            <IconButton
              size="sm"
              onClick={onOpenSidebar}
              className={sidebarCollapsed || focusMode ? 'inline-flex' : 'inline-flex lg:hidden'}
              title="Open sidebar"
              aria-label="Open sidebar"
            >
              <PanelLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
            </IconButton>
          )}
          <Breadcrumbs
            compact
            items={breadcrumbs}
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            backLabel={backLabel}
            onBack={onBack}
            onForward={onForward}
          />
          <span className="hidden md:inline text-[11px] text-ink-faint tabular-nums shrink-0 ml-2">
            {aiBusy
              ? 'Drafting…'
              : saveStatus === 'saving'
                ? 'Saving…'
                : saveStatus === 'local'
                  ? 'Saved locally'
                  : saveStatus === 'saved'
                    ? 'Saved'
                    : formatRelativeDate(note.updatedAt)}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {(prevNote || nextNote) && (
            <div className="hidden sm:flex items-center gap-0.5 mr-1 pr-1.5 border-r border-border">
              <IconButton
                size="sm"
                disabled={!prevNote}
                onClick={() => prevNote && onNavigateNote(prevNote.id)}
                title={prevNote ? `Previous: ${prevNote.title || 'Untitled'} (Alt + ↑)` : 'No previous note'}
                aria-label="Previous note"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.7} />
              </IconButton>
              <IconButton
                size="sm"
                disabled={!nextNote}
                onClick={() => nextNote && onNavigateNote(nextNote.id)}
                title={nextNote ? `Next: ${nextNote.title || 'Untitled'} (Alt + ↓)` : 'No next note'}
                aria-label="Next note"
              >
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.7} />
              </IconButton>
            </div>
          )}

          <IconButton
            size="sm"
            onClick={onTogglePin}
            title={note.isPinned ? 'Unpin' : 'Pin'}
            aria-label={note.isPinned ? 'Unpin note' : 'Pin note'}
            className={note.isPinned ? 'text-accent' : ''}
          >
            <Pin className={`w-3.5 h-3.5 ${note.isPinned ? 'fill-current' : ''}`} strokeWidth={1.6} />
          </IconButton>
          <IconButton
            size="sm"
            onClick={onToggleFavorite}
            title={note.isFavorite ? 'Remove favorite' : 'Favorite'}
            aria-label={note.isFavorite ? 'Remove favorite' : 'Favorite note'}
            className={note.isFavorite ? 'text-amber-600 dark:text-amber-400' : ''}
          >
            <Star className={`w-3.5 h-3.5 ${note.isFavorite ? 'fill-current' : ''}`} strokeWidth={1.6} />
          </IconButton>

          <button
            type="button"
            onClick={onToggleFocus}
            title="Focus mode (Cmd/Ctrl + Shift + F)"
            className={`hidden sm:inline-flex items-center h-7 px-2 rounded-md text-[12px] cursor-pointer whitespace-nowrap ${
              focusMode ? 'bg-surface-active text-ink font-medium' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
            }`}
          >
            {focusMode ? 'Exit focus' : 'Focus'}
          </button>

          {onToggleTheme && (
            <IconButton
              size="sm"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" strokeWidth={1.6} />
              ) : (
                <Moon className="w-3.5 h-3.5" strokeWidth={1.6} />
              )}
            </IconButton>
          )}

          {/* Overflow menu for secondary actions */}
          <div ref={menuRef} className="relative">
            <IconButton
              size="sm"
              active={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              title="More options"
              aria-label="More options"
            >
              <MoreHorizontal className="w-4 h-4" strokeWidth={1.6} />
            </IconButton>
            {menuOpen && (
              <div className="absolute right-0 mt-1 w-48 rounded-lg bg-surface border border-border-strong shadow-xl py-1 z-40 folio-fade-in">
                <button
                  type="button"
                  onClick={() => {
                    onRequestMove();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <FolderInput className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} />
                  Move to notebook…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleArchive();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  {note.isArchived ? (
                    <ArchiveRestore className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} />
                  ) : (
                    <Archive className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} />
                  )}
                  {note.isArchived ? 'Unarchive note' : 'Archive note'}
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} />
                  Export Markdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDuplicate();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} />
                  Duplicate note
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleFullScreen();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink hover:bg-surface-hover flex items-center gap-2 cursor-pointer"
                >
                  {fullScreen ? <Minimize2 className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} /> : <Maximize2 className="w-3.5 h-3.5 text-ink-faint" strokeWidth={1.6} />}
                  {fullScreen ? 'Exit full screen' : 'Full screen'}
                </button>
                <div className="my-1 border-t border-border" />
                <button
                  type="button"
                  onClick={() => {
                    onTrash();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/35 flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  Move to Trash
                </button>
              </div>
            )}
          </div>

          {!fullScreen && (
            <IconButton
              size="sm"
              active={rightPanelOpen}
              onClick={onToggleRightPanel}
              title="Toggle inspector"
              aria-label="Toggle inspector"
            >
              <PanelRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            </IconButton>
          )}
        </div>
      </div>

      {/* Scrollable Writing Canvas */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto relative"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            onForceSave();
            return;
          }
          if (slashOpen && slashItems.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSlashIndex((i) => (i + 1) % slashItems.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSlashIndex((i) => (i - 1 + slashItems.length) % slashItems.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              slashItems[slashIndex]?.action();
            } else if (e.key === 'Escape') {
              setSlashOpen(false);
            }
          }
          if (wikiOpen && wikiCandidates.length > 0) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setWikiIndex((i) => (i + 1) % wikiCandidates.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setWikiIndex((i) => (i - 1 + wikiCandidates.length) % wikiCandidates.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              insertWikiLink(wikiCandidates[wikiIndex]);
            } else if (e.key === 'Escape') {
              setWikiOpen(false);
            }
          }
        }}
      >
        {/* Whisper-quiet sticky formatting toolbar centered inside writing column */}
        {!focusMode && editor && (
          <div className="sticky top-0 z-20 bg-canvas/95 backdrop-blur-xs border-b border-border/60">
            <div className={`${widthClass} mx-auto px-4 sm:px-6 h-9 flex items-center gap-0.5 overflow-x-auto`}>
              <ToolBtn onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} title="Undo"><Undo2 className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} title="Redo"><Redo2 className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <Sep />
              <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive('heading', { level: 1 })} title="Heading 1"><Heading1 className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} title="Heading 2"><Heading2 className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })} title="Heading 3"><Heading3 className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <Sep />
              <ToolBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} title="Bold"><Bold className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} title="Italic"><Italic className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} title="Underline"><UnderlineIcon className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} title="Strikethrough"><Strikethrough className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive('highlight')} title="Highlight"><Highlighter className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive('code')} title="Inline code"><Code className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <Sep />
              <ToolBtn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} title="Bullet list"><List className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} title="Numbered list"><ListOrdered className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')} title="Checklist"><CheckSquare className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} title="Quote"><Quote className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive('codeBlock')} title="Code block"><Code2 className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <Sep />
              <ToolBtn onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} title="Insert table"><TableIcon className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn
                onClick={() => {
                  setLinkUrlInput(editor.getAttributes('link').href || '');
                  setLinkModalOpen(true);
                }}
                active={editor.isActive('link')}
                title="Insert link"
              >
                <Link2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              </ToolBtn>
              <ToolBtn onClick={() => fileInputRef.current?.click()} title="Insert image or attachment"><ImagePlus className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => setMathModalOpen(true)} title="Math expression"><Sigma className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <ToolBtn onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Divider"><Minus className="w-3.5 h-3.5" strokeWidth={1.6} /></ToolBtn>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImagePick(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        )}

        <div className={`${widthClass} mx-auto px-5 sm:px-8 pt-10 pb-24`}>
          {/* Quiet tag metadata */}
          {noteTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-ink-faint mb-2.5">
              {noteTags.map((t) => (
                <span key={t.id} className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-[2px]" style={{ backgroundColor: t.color }} />
                  <span>{t.name}</span>
                </span>
              ))}
            </div>
          )}

          {/* Poised Note Title */}
          <input
            type="text"
            value={note.title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Untitled"
            className="w-full bg-transparent text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] leading-[1.2] text-ink placeholder:text-ink-faint/70 focus:outline-none mb-6"
          />

          {/* AI Preview Strip */}
          {aiPreview && (
            <div className="mb-6 rounded-lg bg-sidebar border border-border-strong p-4 space-y-3 folio-fade-in">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-accent">{aiPreview.label}</span>
                <IconButton size="sm" onClick={() => setAiPreview(null)} aria-label="Discard suggestion">
                  <X className="w-3.5 h-3.5" />
                </IconButton>
              </div>
              <div className="text-[13.5px] text-ink leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                {aiPreview.text}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => applyAiPreview('replace')}>
                  {aiPreview.from !== undefined ? 'Replace selection' : 'Replace note'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => applyAiPreview('insert')}>
                  Insert below
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setAiPreview(null)}>
                  Discard
                </Button>
              </div>
            </div>
          )}

          {/* Document Body */}
          <div className={`folio-editor font-${editorFontSize}`}>
            <EditorContent editor={editor} />
          </div>

          {/* Quiet Prev / Next note navigation at bottom of article */}
          {(prevNote || nextNote) && !focusMode && (
            <nav aria-label="Adjacent notes" className="mt-16 pt-6 border-t border-border flex items-center justify-between gap-4 text-[13px]">
              {prevNote ? (
                <button
                  type="button"
                  onClick={() => onNavigateNote(prevNote.id)}
                  className="group text-left min-w-0 max-w-[46%] cursor-pointer space-y-0.5"
                >
                  <span className="flex items-center gap-1 text-[11px] text-ink-faint">
                    <ChevronLeft className="w-3 h-3" />
                    Previous note
                  </span>
                  <span className="block text-ink-muted group-hover:text-ink font-medium truncate">
                    {prevNote.title || 'Untitled Note'}
                  </span>
                </button>
              ) : (
                <span />
              )}
              {nextNote ? (
                <button
                  type="button"
                  onClick={() => onNavigateNote(nextNote.id)}
                  className="group text-right min-w-0 max-w-[46%] cursor-pointer space-y-0.5"
                >
                  <span className="flex items-center justify-end gap-1 text-[11px] text-ink-faint">
                    Next note
                    <ChevronRight className="w-3 h-3" />
                  </span>
                  <span className="block text-ink-muted group-hover:text-ink font-medium truncate">
                    {nextNote.title || 'Untitled Note'}
                  </span>
                </button>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>

        {/* Selection Bubble Bar */}
        {bubble && editor && (
          <div
            style={{ top: bubble.top, left: bubble.left }}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute z-30 flex items-center gap-0.5 px-1 py-1 rounded-lg bg-surface border border-border-strong shadow-lg folio-fade-in"
          >
            <ToolBtn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} title="Bold"><Bold className="w-3.5 h-3.5" strokeWidth={1.7} /></ToolBtn>
            <ToolBtn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} title="Italic"><Italic className="w-3.5 h-3.5" strokeWidth={1.7} /></ToolBtn>
            <ToolBtn onClick={() => editor.chain().focus().toggleHighlight().run()} active={editor.isActive('highlight')} title="Highlight"><Highlighter className="w-3.5 h-3.5" strokeWidth={1.7} /></ToolBtn>
            <Sep />
            <button type="button" onClick={() => void triggerInlineAi('rewrite', 'Rewrite', bubble.text, { from: bubble.from, to: bubble.to })} className="px-2 h-6 rounded text-[11.5px] font-medium text-accent hover:bg-accent-soft cursor-pointer whitespace-nowrap">Rewrite</button>
            <button type="button" onClick={() => void triggerInlineAi('grammar', 'Grammar fix', bubble.text, { from: bubble.from, to: bubble.to })} className="px-2 h-6 rounded text-[11.5px] text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer whitespace-nowrap">Fix</button>
            <button type="button" onClick={() => void triggerInlineAi('explain', 'Explanation', bubble.text, { from: bubble.from, to: bubble.to })} className="px-2 h-6 rounded text-[11.5px] text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer whitespace-nowrap">Explain</button>
          </div>
        )}

        {/* Slash Command Menu */}
        {slashOpen && slashItems.length > 0 && (
          <div
            style={{ top: slashPos.top, left: slashPos.left }}
            className="absolute z-30 w-60 max-h-72 overflow-y-auto rounded-lg bg-surface border border-border-strong shadow-lg py-1 folio-fade-in"
          >
            {slashItems.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  item.action();
                }}
                className={`w-full text-left px-3 py-1.5 flex items-baseline justify-between gap-2 cursor-pointer ${
                  idx === slashIndex ? 'bg-surface-active text-ink' : 'text-ink-muted hover:bg-surface-hover'
                }`}
              >
                <span className="text-[12.5px] font-medium flex items-center gap-1.5 text-ink">
                  {item.label}
                  {item.group === 'AI' && <Sparkles className="w-3 h-3 text-accent" strokeWidth={1.6} />}
                </span>
                <span className="text-[11px] text-ink-faint truncate">{item.description}</span>
              </button>
            ))}
          </div>
        )}

        {/* [[ Wiki Link Menu */}
        {wikiOpen && (
          <div
            style={{ top: wikiPos.top, left: wikiPos.left }}
            className="absolute z-30 w-60 max-h-56 overflow-y-auto rounded-lg bg-surface border border-border-strong shadow-lg py-1 folio-fade-in"
          >
            <p className="px-3 py-1 text-[11px] text-ink-faint">Link to note</p>
            {wikiCandidates.length === 0 ? (
              <p className="px-3 py-2 text-[12px] text-ink-muted">No matches</p>
            ) : (
              wikiCandidates.map((cand, idx) => (
                <button
                  key={cand.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertWikiLink(cand);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-[12.5px] truncate cursor-pointer ${
                    idx === wikiIndex ? 'bg-surface-active text-ink font-medium' : 'text-ink-muted hover:bg-surface-hover'
                  }`}
                >
                  {cand.title || 'Untitled Note'}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Whisper-quiet status footer */}
      <footer className="h-8 px-4 sm:px-6 flex items-center justify-between gap-4 text-[11px] text-ink-faint/80 tabular-nums shrink-0 border-t border-border/50 bg-canvas">
        <div className="flex items-center gap-2">
          <span>{note.wordCount} words</span>
          <span aria-hidden="true">·</span>
          <span>{note.charCount} chars</span>
          <span aria-hidden="true">·</span>
          <span>{note.readingTimeMin || 1} min</span>
        </div>
        <span className="hidden sm:inline">/ commands · [[ link note</span>
      </footer>

      {/* Insert Link Modal */}
      {linkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editor) return;
              if (!linkUrlInput.trim()) {
                editor.chain().focus().unsetLink().run();
              } else {
                const url = /^https?:\/\//i.test(linkUrlInput.trim()) ? linkUrlInput.trim() : `https://${linkUrlInput.trim()}`;
                editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
              }
              setLinkModalOpen(false);
            }}
            className="w-full max-w-sm rounded-lg bg-surface border border-border-strong p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-[15px] font-semibold text-ink">Insert link</h3>
            <input
              autoFocus
              type="text"
              value={linkUrlInput}
              onChange={(e) => setLinkUrlInput(e.target.value)}
              placeholder="https://example.com"
              className="w-full h-9 px-3 text-[13px] rounded-md bg-canvas border border-border text-ink focus:outline-none focus:border-accent"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setLinkModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm">Apply</Button>
            </div>
          </form>
        </div>
      )}

      {/* Insert Math Modal */}
      {mathModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editor || !mathInput.trim()) return;
              editor.chain().focus().insertMath(mathInput.trim(), mathDisplay).run();
              setMathInput('');
              setMathModalOpen(false);
            }}
            className="w-full max-w-sm rounded-lg bg-surface border border-border-strong p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-[15px] font-semibold text-ink">Math expression</h3>
            <input
              autoFocus
              type="text"
              value={mathInput}
              onChange={(e) => setMathInput(e.target.value)}
              placeholder="E = mc^2"
              className="w-full h-9 px-3 text-[13px] font-mono rounded-md bg-canvas border border-border text-ink focus:outline-none focus:border-accent"
            />
            <label className="flex items-center gap-2 text-[12px] text-ink-muted cursor-pointer">
              <input type="checkbox" checked={mathDisplay} onChange={(e) => setMathDisplay(e.target.checked)} />
              Display block
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setMathModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm">Insert</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function ToolBtn({
  onClick,
  active,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`w-6 h-6 inline-flex items-center justify-center rounded cursor-pointer disabled:opacity-30 shrink-0 ${
        active ? 'bg-surface-active text-ink' : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
      }`}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="w-px h-3.5 bg-border mx-1 shrink-0" aria-hidden="true" />;
}
