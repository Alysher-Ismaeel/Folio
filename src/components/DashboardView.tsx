import { useState } from 'react';
import { Check, Plus, Star } from 'lucide-react';
import { NOTE_TEMPLATES } from '../lib/constants';
import { formatRelativeDate, getGreeting, getTodayIsoDate, timestampToMillis } from '../lib/utils';
import { Button, SectionLabel } from './ui';
import type { Folder, Note, NoteTemplate, Notebook, TaskItem, UserProfile, WorkspaceView } from '../types';

interface DashboardViewProps {
  profile: UserProfile | null;
  notes: Note[];
  notebooks: Notebook[];
  folders: Folder[];
  tasks: TaskItem[];
  loadingStarter: boolean;
  onLoadStarterKit: () => void;
  onQuickCreateNote: (title: string) => void;
  onCreateFromTemplate: (template: NoteTemplate) => void;
  onOpenNote: (noteId: string) => void;
  onSelectView: (view: WorkspaceView) => void;
  onToggleTask: (taskId: string, isCompleted: boolean) => void;
  onCreateTask: (title: string, dueDate?: string) => void;
}

export function DashboardView({
  profile,
  notes,
  notebooks,
  folders,
  tasks,
  loadingStarter,
  onLoadStarterKit,
  onQuickCreateNote,
  onCreateFromTemplate,
  onOpenNote,
  onSelectView,
  onToggleTask,
  onCreateTask,
}: DashboardViewProps) {
  const [captureTitle, setCaptureTitle] = useState('');
  const [quickTask, setQuickTask] = useState('');

  const today = getTodayIsoDate();
  const activeNotes = notes.filter((n) => !n.isTrashed && !n.isArchived);
  const recentNotes = activeNotes
    .slice()
    .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt))
    .slice(0, 7);
  const pinnedNotes = activeNotes.filter((n) => n.isPinned).slice(0, 4);
  const activeNotebooks = notebooks.filter((nb) => !nb.isArchived);
  const favoriteNotebooks = activeNotebooks.filter((nb) => nb.isFavorite).slice(0, 4);
  const displayNotebooks = favoriteNotebooks.length > 0 ? favoriteNotebooks : activeNotebooks.slice(0, 4);

  const dueTodayOrOverdue = tasks
    .filter((t) => !t.isCompleted && t.dueDate && t.dueDate <= today)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
  const upcomingReminders = tasks
    .filter((t) => !t.isCompleted && (t.reminderAt || (t.dueDate && t.dueDate > today)))
    .sort((a, b) => (a.reminderAt || a.dueDate || '').localeCompare(b.reminderAt || b.dueDate || ''))
    .slice(0, 5);
  const recentFolders = folders
    .slice()
    .sort((a, b) => timestampToMillis(b.updatedAt) - timestampToMillis(a.updatedAt))
    .slice(0, 5);

  const totalWords = activeNotes.reduce((sum, n) => sum + (n.wordCount || 0), 0);
  const completedTasks = tasks.filter((t) => t.isCompleted).length;
  const openTasks = tasks.length - completedTasks;
  const nbMap = new Map(notebooks.map((nb) => [nb.id, nb]));

  const handleQuickCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = captureTitle.trim();
    onQuickCreateNote(trimmed || 'Untitled Note');
    setCaptureTitle('');
  };

  const handleQuickTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTask.trim()) return;
    onCreateTask(quickTask.trim(), today);
    setQuickTask('');
  };

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-8 py-9 sm:py-11 space-y-10 folio-fade-in">
      {/* Calm Header + Single-Line Summary */}
      <header className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-ink leading-tight">
              {getGreeting(profile?.displayName)}
            </h1>
            <p className="text-[12.5px] text-ink-faint tabular-nums">
              {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
              <span aria-hidden="true"> · </span>
              {activeNotes.length} {activeNotes.length === 1 ? 'note' : 'notes'}
              <span aria-hidden="true"> · </span>
              {totalWords.toLocaleString()} words
              <span aria-hidden="true"> · </span>
              {completedTasks}/{tasks.length} tasks done
              {openTasks > 0 ? ` (${openTasks} open)` : ''}
            </p>
          </div>
          <Button variant="primary" onClick={() => onQuickCreateNote('Untitled Note')}>
            <Plus className="w-3.5 h-3.5" />
            New note
          </Button>
        </div>

        {/* Understated quick capture line */}
        <form onSubmit={handleQuickCapture} className="flex items-center gap-2 border-b border-border focus-within:border-accent pb-2">
          <input
            type="text"
            value={captureTitle}
            onChange={(e) => setCaptureTitle(e.target.value)}
            placeholder="Start a note by title, or press Enter for a blank page…"
            className="flex-1 bg-transparent text-[14px] text-ink placeholder:text-ink-faint focus:outline-none py-1"
          />
          {captureTitle.trim() && (
            <Button type="submit" variant="ghost" size="sm">
              Create
            </Button>
          )}
        </form>
      </header>

      {/* Clean Empty State */}
      {activeNotes.length === 0 && (
        <section className="py-6 border-b border-border space-y-4">
          <div className="max-w-lg space-y-1.5">
            <h2 className="text-[16px] font-semibold text-ink">Ready when you are.</h2>
            <p className="text-[13.5px] text-ink-muted leading-relaxed">
              Write your first note above, pick a template below, or load a small starter workspace with sample notebooks, backlinks, and a task.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="primary" onClick={() => onQuickCreateNote('My First Note')}>
              Create first note
            </Button>
            <Button variant="secondary" onClick={onLoadStarterKit} disabled={loadingStarter}>
              {loadingStarter ? 'Loading…' : 'Load starter workspace'}
            </Button>
          </div>
        </section>
      )}

      {/* Two-column editorial workspace layout */}
      <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-8 space-y-9 min-w-0">
          {/* Pinned Notes */}
          {pinnedNotes.length > 0 && (
            <section className="space-y-1">
              <SectionLabel
                action={
                  <button type="button" onClick={() => onSelectView({ type: 'pinned' })} className="text-[12px] text-ink-faint hover:text-ink cursor-pointer">
                    View all
                  </button>
                }
              >
                Pinned
              </SectionLabel>
              <div className="grid sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 divide-border">
                {pinnedNotes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onOpenNote(note.id)}
                    className="text-left py-3.5 sm:border-b border-border hover:bg-surface-hover/50 sm:px-2 sm:-mx-2 rounded-md space-y-1 cursor-pointer min-w-0"
                  >
                    <h3 className="text-[14px] font-medium text-ink truncate">
                      {note.title || 'Untitled Note'}
                    </h3>
                    <p className="text-[12.5px] text-ink-muted line-clamp-1">
                      {note.excerpt || 'Empty note'}
                    </p>
                    <p className="text-[11px] text-ink-faint tabular-nums">
                      {formatRelativeDate(note.updatedAt)}
                      {note.readingTimeMin > 0 ? ` · ${note.readingTimeMin} min` : ''}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Recent Notes — open hairline list */}
          {recentNotes.length > 0 && (
            <section className="space-y-0.5">
              <SectionLabel
                action={
                  <button type="button" onClick={() => onSelectView({ type: 'all' })} className="text-[12px] text-ink-faint hover:text-ink cursor-pointer">
                    All notes
                  </button>
                }
              >
                Recently edited
              </SectionLabel>
              <div className="divide-y divide-border/80">
                {recentNotes.map((note) => {
                  const nb = note.notebookId ? nbMap.get(note.notebookId) : null;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onOpenNote(note.id)}
                      className="w-full text-left py-2.5 px-2 -mx-2 rounded-md hover:bg-surface-hover/65 flex items-baseline justify-between gap-4 cursor-pointer min-w-0"
                    >
                      <div className="flex items-baseline gap-2.5 min-w-0 flex-1">
                        <span className="text-[13.5px] font-medium text-ink truncate shrink-0 max-w-[60%]">
                          {note.title || 'Untitled Note'}
                        </span>
                        {note.isFavorite && (
                          <Star className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0 fill-current self-center" />
                        )}
                        <span className="hidden sm:inline text-[12.5px] text-ink-faint truncate">
                          {note.excerpt}
                        </span>
                      </div>
                      <span className="text-[11.5px] text-ink-faint tabular-nums whitespace-nowrap shrink-0">
                        {nb ? `${nb.title} · ` : ''}
                        {formatRelativeDate(note.updatedAt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Notebooks — clean typographic index */}
          {displayNotebooks.length > 0 && (
            <section className="space-y-2">
              <SectionLabel>Notebooks</SectionLabel>
              <div className="grid sm:grid-cols-2 gap-3 pt-1">
                {displayNotebooks.map((nb) => {
                  const count = activeNotes.filter((n) => n.notebookId === nb.id).length;
                  return (
                    <button
                      key={nb.id}
                      type="button"
                      onClick={() => onSelectView({ type: 'notebook', id: nb.id })}
                      className="group flex items-center gap-3 p-2.5 -mx-2 rounded-md hover:bg-surface-hover/65 text-left cursor-pointer min-w-0"
                    >
                      {nb.coverImage ? (
                        <img
                          src={nb.coverImage}
                          alt={nb.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-10 rounded-[5px] object-cover border border-border shrink-0"
                        />
                      ) : (
                        <span
                          className="w-12 h-10 rounded-[5px] shrink-0 border border-border"
                          style={{ backgroundColor: nb.accentColor || '#1f4c41', opacity: 0.85 }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[13.5px] font-medium text-ink truncate">{nb.title}</span>
                          <span className="text-[11px] tabular-nums text-ink-faint shrink-0">{count}</span>
                        </div>
                        {nb.description && (
                          <p className="text-[12px] text-ink-faint truncate">{nb.description}</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Templates — understated text row grid */}
          <section className="space-y-2">
            <SectionLabel>Templates</SectionLabel>
            <div className="grid sm:grid-cols-3 gap-x-6 gap-y-1 pt-0.5">
              {NOTE_TEMPLATES.slice(1).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onCreateFromTemplate(tpl)}
                  className="text-left py-2 px-2 -mx-2 rounded-md hover:bg-surface-hover/65 space-y-0.5 cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-ink">{tpl.name}</p>
                  <p className="text-[11.5px] text-ink-faint line-clamp-1">{tpl.description}</p>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Secondary Right Column: Due Today, Reminders, Recent Folders */}
        <aside className="lg:col-span-4 space-y-8 min-w-0">
          <section className="space-y-3">
            <SectionLabel
              action={
                <button type="button" onClick={() => onSelectView({ type: 'tasks' })} className="text-[12px] text-ink-faint hover:text-ink cursor-pointer">
                  All tasks
                </button>
              }
            >
              Due today
            </SectionLabel>

            <form onSubmit={handleQuickTaskSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={quickTask}
                onChange={(e) => setQuickTask(e.target.value)}
                placeholder="Add task…"
                className="flex-1 min-w-0 h-8 px-2.5 text-[12.5px] rounded-md bg-transparent border border-border text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent"
              />
              {quickTask.trim() && (
                <Button type="submit" variant="ghost" size="sm">
                  Add
                </Button>
              )}
            </form>

            {dueTodayOrOverdue.length === 0 ? (
              <p className="text-[12.5px] text-ink-faint">Nothing due today.</p>
            ) : (
              <div className="space-y-2.5">
                {dueTodayOrOverdue.slice(0, 6).map((task) => {
                  const isOverdue = Boolean(task.dueDate && task.dueDate < today);
                  return (
                    <div key={task.id} className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id, !task.isCompleted)}
                        className="mt-0.5 w-4 h-4 rounded-[4px] border border-border-strong bg-transparent hover:border-accent flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Complete task"
                      >
                        {task.isCompleted && <Check className="w-3 h-3 text-accent" />}
                      </button>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-[13px] text-ink leading-snug">{task.title}</p>
                        {isOverdue && (
                          <p className="text-[11px] tabular-nums text-red-700 dark:text-red-400">
                            Overdue · {task.dueDate}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <SectionLabel>Upcoming reminders</SectionLabel>
            {upcomingReminders.length === 0 ? (
              <p className="text-[12.5px] text-ink-faint">No upcoming reminders.</p>
            ) : (
              <div className="space-y-2">
                {upcomingReminders.map((task) => (
                  <div key={task.id} className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="text-ink-muted truncate">{task.title}</span>
                    <span className="text-[11px] text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                      {task.reminderAt
                        ? new Date(task.reminderAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                        : task.dueDate}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {recentFolders.length > 0 && (
            <section className="space-y-1.5">
              <SectionLabel>Recent folders</SectionLabel>
              <div className="space-y-0.5">
                {recentFolders.map((folder) => {
                  const nb = nbMap.get(folder.notebookId);
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => onSelectView({ type: 'folder', id: folder.id })}
                      className="w-full flex items-baseline justify-between gap-2 py-1.5 px-2 -mx-2 rounded-md hover:bg-surface-hover/65 text-left cursor-pointer"
                    >
                      <span className="text-[13px] text-ink truncate">{folder.name}</span>
                      {nb && <span className="text-[11px] text-ink-faint shrink-0">{nb.title}</span>}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
