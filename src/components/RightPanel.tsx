import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Plus,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  askMyNotes,
  fetchConnectionSuggestions,
  runAiTransform,
  type AiTransformAction,
} from '../lib/aiClient';
import { getOrderedFlatFolders } from '../lib/navigation';
import {
  extractHeadings,
  formatBytes,
  formatFullDate,
  retrieveContextForAi,
  simpleMarkdownToHtml,
} from '../lib/utils';
import { Button, IconButton, SelectInput, UnderlineTabs } from './ui';
import type {
  AiAskMessage,
  AiConnectionSuggestion,
  Attachment,
  Folder,
  Note,
  Notebook,
  RightPanelTab,
  Tag,
  TaskItem,
  TaskPriority,
} from '../types';

interface RightPanelProps {
  activeNote: Note | null;
  allNotes: Note[];
  notebooks: Notebook[];
  folders: Folder[];
  tags: Tag[];
  tasks: TaskItem[];
  attachments: Attachment[];
  activeTab: RightPanelTab;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onClose: () => void;
  onTabChange: (tab: RightPanelTab) => void;
  onUpdateNoteMeta: (patch: Partial<Pick<Note, 'notebookId' | 'folderId' | 'tagIds' | 'linkedNoteIds' | 'title'>>) => void;
  onOpenNote: (noteId: string) => void;
  onOpenNotebook?: (notebookId: string) => void;
  onOpenFolder?: (folderId: string) => void;
  onCreateTask: (title: string, noteId?: string, priority?: TaskPriority) => void;
  onToggleTask: (taskId: string, isCompleted: boolean) => void;
  onUploadAttachment: (file: File, description?: string) => void;
  onDeleteAttachment: (attachmentId: string) => void;
  onInsertIntoEditor: (html: string, mode?: 'insert' | 'replace') => void;
  onNotify: (msg: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const AI_GROUPS: Array<{
  title: string;
  items: Array<{ id: AiTransformAction; label: string }>;
}> = [
  {
    title: 'Writing',
    items: [
      { id: 'rewrite', label: 'Rewrite cleanly' },
      { id: 'grammar', label: 'Fix grammar & spelling' },
      { id: 'summarize', label: 'Summarize note' },
      { id: 'title', label: 'Suggest title' },
    ],
  },
  {
    title: 'Structure & actions',
    items: [
      { id: 'organize', label: 'Organize with headings' },
      { id: 'key_points', label: 'Extract key points' },
      { id: 'checklist', label: 'Convert to checklist' },
      { id: 'extract_tasks', label: 'Create tasks from note' },
    ],
  },
  {
    title: 'Understanding',
    items: [
      { id: 'explain', label: 'Explain concepts' },
      { id: 'questions', label: 'Generate study questions' },
    ],
  },
];

export function RightPanel({
  activeNote,
  allNotes,
  notebooks,
  folders,
  tags,
  tasks,
  attachments,
  activeTab,
  mobileOpen,
  onCloseMobile,
  onClose,
  onTabChange,
  onUpdateNoteMeta,
  onOpenNote,
  onOpenNotebook,
  onOpenFolder,
  onCreateTask,
  onToggleTask,
  onUploadAttachment,
  onDeleteAttachment,
  onInsertIntoEditor,
  onNotify,
}: RightPanelProps) {
  const [aiOutput, setAiOutput] = useState<{ label: string; text: string; action: AiTransformAction } | null>(null);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [translateLang, setTranslateLang] = useState('Spanish');
  const [customPrompt, setCustomPrompt] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [previewAttachment, setPreviewAttachment] = useState<Attachment | null>(null);

  const [suggestedConnections, setSuggestedConnections] = useState<AiConnectionSuggestion[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(false);

  const [askInput, setAskInput] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [messages, setMessages] = useState<AiAskMessage[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const headings = useMemo(
    () => (activeNote ? extractHeadings(activeNote.contentHtml) : []),
    [activeNote?.contentHtml],
  );
  const noteTasks = useMemo(
    () => (activeNote ? tasks.filter((t) => t.noteId === activeNote.id) : []),
    [activeNote, tasks],
  );
  const noteAttachments = useMemo(
    () => (activeNote ? attachments.filter((a) => a.noteId === activeNote.id) : []),
    [activeNote, attachments],
  );
  const backlinks = useMemo(() => {
    if (!activeNote) return [];
    return allNotes.filter(
      (n) => !n.isTrashed && n.id !== activeNote.id && n.linkedNoteIds.includes(activeNote.id),
    );
  }, [allNotes, activeNote]);
  const outgoingLinks = useMemo(() => {
    if (!activeNote) return [];
    return allNotes.filter((n) => !n.isTrashed && activeNote.linkedNoteIds.includes(n.id));
  }, [allNotes, activeNote]);
  const noteFolders = useMemo(() => {
    if (!activeNote?.notebookId) return [];
    return getOrderedFlatFolders(activeNote.notebookId, folders);
  }, [folders, activeNote?.notebookId]);

  const handleAiAction = async (action: AiTransformAction, label: string) => {
    if (!activeNote) {
      onNotify('Open a note first.', 'neutral');
      return;
    }
    const text = (activeNote.contentText || activeNote.title || '').trim();
    if (!text) {
      onNotify('Add some content to the note first.', 'neutral');
      return;
    }
    setAiLoading(action);
    try {
      const res = await runAiTransform({
        action,
        text,
        noteTitle: activeNote.title,
        targetLanguage: action === 'translate' ? translateLang : undefined,
        customPrompt: action === 'custom' ? customPrompt : undefined,
      });

      if (action === 'extract_tasks') {
        const extracted = res.tasks || [];
        if (extracted.length === 0) {
          onNotify('No actionable tasks found in this note.', 'neutral');
        } else {
          extracted.forEach((t) => onCreateTask(t.title, activeNote.id, t.priority));
          onNotify(`Added ${extracted.length} task${extracted.length === 1 ? '' : 's'}.`, 'success');
        }
        return;
      }

      if (action === 'title' && res.result) {
        setAiOutput({ label: 'Suggested title', text: res.result.replace(/^["']|["']$/g, '').trim(), action });
        return;
      }

      if (res.result) {
        setAiOutput({ label, text: res.result, action });
        if (action === 'custom') setCustomPrompt('');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'AI request failed.', 'error');
    } finally {
      setAiLoading(null);
    }
  };

  const handleFindConnections = async () => {
    if (!activeNote) return;
    const candidates = allNotes
      .filter((n) => !n.isTrashed && n.id !== activeNote.id)
      .slice(0, 25)
      .map((n) => ({ id: n.id, title: n.title || 'Untitled Note', excerpt: n.excerpt || n.contentText.slice(0, 400) }));
    if (candidates.length === 0) {
      onNotify('Add more notes to discover connections.', 'neutral');
      return;
    }
    setLoadingConnections(true);
    try {
      const res = await fetchConnectionSuggestions({
        currentNote: { id: activeNote.id, title: activeNote.title || 'Untitled Note', excerpt: activeNote.contentText.slice(0, 1500) },
        candidates,
      });
      setSuggestedConnections(res.suggestions || []);
      if ((res.suggestions || []).length === 0) onNotify('No strong matches found yet.', 'neutral');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not analyze connections.', 'error');
    } finally {
      setLoadingConnections(false);
    }
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = askInput.trim();
    if (!q || askLoading) return;
    setAskInput('');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', content: q }]);
    setAskLoading(true);
    try {
      const contextNotes = retrieveContextForAi(q, allNotes, attachments, 8);
      const res = await askMyNotes({ question: q, notes: contextNotes });
      setMessages((prev) => [...prev, { id: `a_${Date.now()}`, role: 'assistant', content: res.answer, citations: res.citations }]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not answer your question.', 'error');
    } finally {
      setAskLoading(false);
    }
  };

  const toggleTag = (tagId: string) => {
    if (!activeNote) return;
    const exists = activeNote.tagIds.includes(tagId);
    const next = exists ? activeNote.tagIds.filter((id) => id !== tagId) : [...activeNote.tagIds, tagId].slice(0, 20);
    onUpdateNoteMeta({ tagIds: next });
  };

  const linkRelatedNote = (targetId: string) => {
    if (!activeNote || activeNote.linkedNoteIds.includes(targetId)) return;
    onUpdateNoteMeta({ linkedNoteIds: [...activeNote.linkedNoteIds, targetId].slice(0, 40) });
    onNotify('Linked note added.', 'success');
  };

  const panelContent = (
    <aside className="w-[288px] h-full flex flex-col bg-sidebar border-l border-border shrink-0">
      <div className="h-12 px-3 flex items-center justify-between gap-2 shrink-0 border-b border-border">
        <UnderlineTabs
          compact
          value={activeTab}
          onChange={onTabChange}
          tabs={[
            { id: 'info', label: 'Info' },
            { id: 'links', label: 'Links' },
            { id: 'ai', label: 'AI' },
            { id: 'ask', label: 'Ask' },
          ]}
        />
        <IconButton
          size="sm"
          onClick={() => {
            onClose();
            onCloseMobile();
          }}
          aria-label="Close inspector"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.6} />
        </IconButton>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {activeTab === 'ask' ? (
          <div className="flex flex-col h-full min-h-[420px] gap-4">
            <p className="text-[12px] text-ink-muted leading-relaxed">
              Ask questions across your notes. Answers cite source notes you can open directly.
            </p>
            <div className="flex-1 overflow-y-auto space-y-4">
              {messages.length === 0 && (
                <div className="space-y-2 text-[12px]">
                  <p className="text-ink-faint">Examples</p>
                  <button
                    type="button"
                    onClick={() => setAskInput('What are my main priorities across recent notes?')}
                    className="block text-left text-accent hover:underline cursor-pointer"
                  >
                    What are my main priorities across recent notes?
                  </button>
                  <button
                    type="button"
                    onClick={() => setAskInput('Summarize key ideas I captured recently.')}
                    className="block text-left text-accent hover:underline cursor-pointer"
                  >
                    Summarize key ideas I captured recently.
                  </button>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={
                    m.role === 'user'
                      ? 'text-[12.5px] font-medium text-ink pl-3 border-l border-border-strong'
                      : 'text-[12.5px] text-ink leading-relaxed space-y-2.5'
                  }
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.citations && m.citations.length > 0 && (
                    <div className="pt-1.5 border-t border-border/70 space-y-1.5">
                      <p className="text-[11px] text-ink-faint">Sources</p>
                      {m.citations.map((c, idx) => (
                        <button
                          key={`${c.noteId}_${idx}`}
                          type="button"
                          onClick={() => onOpenNote(c.noteId)}
                          className="w-full text-left py-1.5 px-2 -mx-2 rounded-md hover:bg-surface-hover cursor-pointer space-y-0.5"
                        >
                          <p className="text-[12px] font-medium text-accent truncate">{c.title}</p>
                          {c.quote && <p className="text-[11px] text-ink-muted line-clamp-2">“{c.quote}”</p>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {askLoading && <p className="text-[12px] text-ink-faint">Searching notes…</p>}
            </div>

            <form onSubmit={handleAskSubmit} className="flex items-center gap-1.5 pt-3 border-t border-border">
              <input
                type="text"
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                placeholder="Ask your notes…"
                className="flex-1 min-w-0 h-8 px-2.5 text-[12.5px] rounded-md bg-surface border border-border text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent"
              />
              <Button type="submit" variant="primary" size="sm" disabled={askLoading || !askInput.trim()} aria-label="Send">
                <Send className="w-3 h-3" />
              </Button>
            </form>
          </div>
        ) : !activeNote ? (
          <p className="text-[12.5px] text-ink-faint py-8 text-center">
            Select a note to inspect details, links, files, and AI actions.
          </p>
        ) : activeTab === 'info' ? (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-medium text-ink-faint">Location</h3>
                {activeNote.folderId && onOpenFolder ? (
                  <button
                    type="button"
                    onClick={() => onOpenFolder(activeNote.folderId!)}
                    className="text-[11px] text-accent hover:underline cursor-pointer"
                  >
                    Open folder
                  </button>
                ) : activeNote.notebookId && onOpenNotebook ? (
                  <button
                    type="button"
                    onClick={() => onOpenNotebook(activeNote.notebookId!)}
                    className="text-[11px] text-accent hover:underline cursor-pointer"
                  >
                    Open notebook
                  </button>
                ) : null}
              </div>
              <div className="space-y-2">
                <SelectInput
                  value={activeNote.notebookId || ''}
                  onChange={(e) => onUpdateNoteMeta({ notebookId: e.target.value || null, folderId: null })}
                  className="w-full bg-surface"
                  aria-label="Notebook"
                >
                  <option value="">Unfiled (no notebook)</option>
                  {notebooks.filter((nb) => !nb.isArchived || nb.id === activeNote.notebookId).map((nb) => (
                    <option key={nb.id} value={nb.id}>{nb.title}</option>
                  ))}
                </SelectInput>

                {noteFolders.length > 0 && (
                  <SelectInput
                    value={activeNote.folderId || ''}
                    onChange={(e) => onUpdateNoteMeta({ folderId: e.target.value || null })}
                    className="w-full bg-surface"
                    aria-label="Folder"
                  >
                    <option value="">Notebook root</option>
                    {noteFolders.map(({ folder, depth }) => (
                      <option key={folder.id} value={folder.id}>
                        {'— '.repeat(Math.min(depth, 4))}{folder.name}
                      </option>
                    ))}
                  </SelectInput>
                )}
              </div>
            </section>

            <section className="space-y-2.5 pt-4 border-t border-border">
              <h3 className="text-[11px] font-medium text-ink-faint">Tags</h3>
              {tags.length === 0 ? (
                <p className="text-[12px] text-ink-faint">Add tags from the sidebar.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => {
                    const selected = activeNote.tagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        className={`inline-flex items-center gap-1.5 h-6 px-2 rounded text-[11.5px] cursor-pointer ${
                          selected
                            ? 'bg-surface-active text-ink font-medium'
                            : 'text-ink-muted hover:bg-surface-hover'
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-[2px]" style={{ backgroundColor: tag.color }} />
                        <span>{tag.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-2 pt-4 border-t border-border">
              <h3 className="text-[11px] font-medium text-ink-faint">Outline</h3>
              {headings.length === 0 ? (
                <p className="text-[12px] text-ink-faint">Add headings to see an outline.</p>
              ) : (
                <div className="space-y-1">
                  {headings.map((h, i) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('folio:jump-heading', { detail: { index: i } }))}
                      className="w-full text-left text-[12px] text-ink-muted hover:text-ink py-0.5 truncate cursor-pointer"
                      style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                    >
                      {h.text}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5 pt-4 border-t border-border">
              <h3 className="text-[11px] font-medium text-ink-faint">Tasks</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTaskTitle.trim()) return;
                  onCreateTask(newTaskTitle.trim(), activeNote.id, 'medium');
                  setNewTaskTitle('');
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add task…"
                  className="flex-1 min-w-0 h-7 px-2 text-[12px] rounded-md bg-surface border border-border text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent"
                />
                <IconButton type="submit" size="sm" aria-label="Add task">
                  <Plus className="w-3.5 h-3.5" />
                </IconButton>
              </form>
              {noteTasks.length > 0 && (
                <div className="space-y-2">
                  {noteTasks.map((t) => (
                    <div key={t.id} className="flex items-start gap-2 text-[12px]">
                      <button
                        type="button"
                        onClick={() => onToggleTask(t.id, !t.isCompleted)}
                        className="mt-0.5 w-3.5 h-3.5 rounded-[3px] border border-border-strong flex items-center justify-center bg-transparent cursor-pointer shrink-0"
                        aria-label="Toggle task"
                      >
                        {t.isCompleted && <Check className="w-2.5 h-2.5 text-accent" />}
                      </button>
                      <span className={t.isCompleted ? 'line-through text-ink-faint' : 'text-ink'}>{t.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-1.5 pt-4 border-t border-border text-[11.5px] text-ink-faint tabular-nums">
              <div className="flex justify-between gap-2">
                <span>Created</span>
                <span className="text-ink-muted">{formatFullDate(activeNote.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Updated</span>
                <span className="text-ink-muted">{formatFullDate(activeNote.updatedAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Length</span>
                <span className="text-ink-muted">{activeNote.wordCount} words · {activeNote.readingTimeMin || 1}m</span>
              </div>
            </section>
          </>
        ) : activeTab === 'links' ? (
          <>
            <section className="space-y-2">
              <h3 className="text-[11px] font-medium text-ink-faint">Linked notes ({outgoingLinks.length})</h3>
              {outgoingLinks.length === 0 ? (
                <p className="text-[12px] text-ink-faint">Type [[ inside the note to create links.</p>
              ) : (
                <div className="space-y-0.5">
                  {outgoingLinks.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onOpenNote(n.id)}
                      className="w-full text-left py-1.5 px-2 -mx-2 rounded-md hover:bg-surface-hover text-[12.5px] text-ink truncate cursor-pointer"
                    >
                      {n.title || 'Untitled Note'}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2 pt-4 border-t border-border">
              <h3 className="text-[11px] font-medium text-ink-faint">Backlinks ({backlinks.length})</h3>
              {backlinks.length === 0 ? (
                <p className="text-[12px] text-ink-faint">No notes link here yet.</p>
              ) : (
                <div className="space-y-0.5">
                  {backlinks.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => onOpenNote(n.id)}
                      className="w-full text-left py-1.5 px-2 -mx-2 rounded-md hover:bg-surface-hover text-[12.5px] text-ink truncate cursor-pointer"
                    >
                      {n.title || 'Untitled Note'}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium text-ink-faint">Suggestions</h3>
                <button
                  type="button"
                  onClick={() => void handleFindConnections()}
                  disabled={loadingConnections}
                  className="text-[11.5px] text-accent hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {loadingConnections ? 'Finding…' : 'Find related'}
                </button>
              </div>
              {suggestedConnections.length > 0 && (
                <div className="divide-y divide-border/70">
                  {suggestedConnections.map((s) => (
                    <div key={s.noteId} className="py-2 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <button type="button" onClick={() => onOpenNote(s.noteId)} className="text-[12.5px] font-medium text-ink hover:text-accent truncate cursor-pointer">
                          {s.title}
                        </button>
                        <button type="button" onClick={() => linkRelatedNote(s.noteId)} className="text-[11px] text-accent hover:underline shrink-0 cursor-pointer">
                          Link
                        </button>
                      </div>
                      <p className="text-[11.5px] text-ink-muted leading-snug">{s.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium text-ink-faint">Attachments ({noteAttachments.length})</h3>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[11.5px] text-accent hover:underline cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Add
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadAttachment(file);
                    e.target.value = '';
                  }}
                />
              </div>

              {noteAttachments.length === 0 ? (
                <p className="text-[12px] text-ink-faint">Drop files into the note to attach.</p>
              ) : (
                <div className="divide-y divide-border/70">
                  {noteAttachments.map((att) => (
                    <div key={att.id} className="py-2 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => setPreviewAttachment(att)} className="text-left min-w-0 flex-1 cursor-pointer">
                          <p className="text-[12.5px] font-medium text-ink truncate hover:text-accent">{att.name}</p>
                          <p className="text-[11px] text-ink-faint tabular-nums">
                            {formatBytes(att.size)}{att.extractedText ? ' · Indexed' : ''}
                          </p>
                        </button>
                        <IconButton size="sm" onClick={() => onDeleteAttachment(att.id)} aria-label="Remove attachment">
                          <Trash2 className="w-3 h-3" />
                        </IconButton>
                      </div>
                      {att.mimeType.startsWith('image/') && att.dataUrl && (
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          onClick={() => setPreviewAttachment(att)}
                          className="w-full h-20 object-cover rounded border border-border cursor-pointer"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          /* Clean hairline-grouped AI Menu */
          <div className="space-y-5">
            {AI_GROUPS.map((group) => (
              <section key={group.title} className="space-y-1">
                <h3 className="text-[11px] font-medium text-ink-faint px-1">{group.title}</h3>
                <div className="divide-y divide-border/60">
                  {group.items.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      disabled={aiLoading !== null}
                      onClick={() => void handleAiAction(act.id, act.label)}
                      className="group w-full flex items-center justify-between gap-2 py-2 px-2 -mx-2 rounded-md text-[12.5px] text-ink hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
                    >
                      <span>{aiLoading === act.id ? 'Working…' : act.label}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-ink-faint opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  ))}
                </div>
              </section>
            ))}

            <section className="pt-3 border-t border-border space-y-2">
              <h3 className="text-[11px] font-medium text-ink-faint">Translate</h3>
              <div className="flex gap-1.5">
                <SelectInput value={translateLang} onChange={(e) => setTranslateLang(e.target.value)} className="flex-1 bg-surface">
                  <option>Spanish</option>
                  <option>French</option>
                  <option>German</option>
                  <option>Arabic</option>
                  <option>Japanese</option>
                  <option>Portuguese</option>
                  <option>Chinese</option>
                </SelectInput>
                <Button size="sm" variant="secondary" disabled={aiLoading !== null} onClick={() => void handleAiAction('translate', `Translation (${translateLang})`)}>
                  Run
                </Button>
              </div>
            </section>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customPrompt.trim()) return;
                void handleAiAction('custom', 'Custom instruction');
              }}
              className="pt-3 border-t border-border space-y-2"
            >
              <h3 className="text-[11px] font-medium text-ink-faint">Custom prompt</h3>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Make tone more direct…"
                  className="flex-1 min-w-0 h-8 px-2.5 text-[12px] rounded-md bg-surface border border-border text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent"
                />
                <Button type="submit" size="sm" variant="secondary" disabled={aiLoading !== null || !customPrompt.trim()}>
                  Run
                </Button>
              </div>
            </form>

            {aiOutput && (
              <div className="pt-4 border-t border-border space-y-2.5 folio-fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-accent">{aiOutput.label}</span>
                  <IconButton size="sm" onClick={() => setAiOutput(null)} aria-label="Dismiss">
                    <X className="w-3 h-3" />
                  </IconButton>
                </div>
                <div className="text-[12.5px] text-ink leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto">
                  {aiOutput.text}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {aiOutput.action === 'title' ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        onUpdateNoteMeta({ title: aiOutput.text });
                        setAiOutput(null);
                        onNotify('Title updated.', 'success');
                      }}
                    >
                      Apply title
                    </Button>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          onInsertIntoEditor(simpleMarkdownToHtml(aiOutput.text), 'insert');
                          onNotify('Inserted into note.', 'success');
                        }}
                      >
                        Insert
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          onInsertIntoEditor(simpleMarkdownToHtml(aiOutput.text), 'replace');
                          onNotify('Replaced note content.', 'success');
                        }}
                      >
                        Replace
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      navigator.clipboard?.writeText(aiOutput.text);
                      onNotify('Copied.', 'neutral');
                    }}
                  >
                    Copy
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {previewAttachment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-w-2xl w-full rounded-lg bg-surface border border-border-strong p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-ink truncate">{previewAttachment.name}</h3>
                <p className="text-[11.5px] text-ink-faint tabular-nums">
                  {previewAttachment.mimeType} · {formatBytes(previewAttachment.size)}
                </p>
              </div>
              <IconButton onClick={() => setPreviewAttachment(null)} aria-label="Close preview">
                <X className="w-4 h-4" />
              </IconButton>
            </div>
            <div className="flex-1 overflow-auto rounded-md bg-canvas border border-border p-3">
              {previewAttachment.mimeType.startsWith('image/') && previewAttachment.dataUrl ? (
                <img src={previewAttachment.dataUrl} alt={previewAttachment.name} className="max-w-full mx-auto rounded" />
              ) : previewAttachment.mimeType.startsWith('audio/') && previewAttachment.dataUrl ? (
                <audio controls src={previewAttachment.dataUrl} className="w-full" />
              ) : previewAttachment.mimeType === 'application/pdf' && previewAttachment.dataUrl ? (
                <iframe src={previewAttachment.dataUrl} title={previewAttachment.name} className="w-full h-[55vh] rounded" />
              ) : previewAttachment.extractedText ? (
                <pre className="text-[12px] font-mono whitespace-pre-wrap text-ink">{previewAttachment.extractedText}</pre>
              ) : (
                <p className="text-[12.5px] text-ink-muted py-6 text-center">
                  Preview unavailable for this file type.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );

  return (
    <>
      <div className="hidden xl:block h-full shrink-0">{panelContent}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
          <div className="fixed inset-0 bg-black/35" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{panelContent}</div>
        </div>
      )}
    </>
  );
}
