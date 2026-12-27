import { useMemo, useState } from 'react';
import { Bell, Calendar, Check, FileText, Plus, Trash2 } from 'lucide-react';
import { getTodayIsoDate } from '../lib/utils';
import { Breadcrumbs } from './Breadcrumbs';
import { Button, IconButton, SelectInput, UnderlineTabs } from './ui';
import type { BreadcrumbItem, Note, TaskItem, TaskPriority } from '../types';

type TaskFilter = 'today' | 'overdue' | 'upcoming' | 'reminders' | 'all' | 'completed';

interface TasksViewProps {
  mode?: 'tasks' | 'reminders';
  tasks: TaskItem[];
  notes: Note[];
  breadcrumbs: BreadcrumbItem[];
  canGoBack: boolean;
  canGoForward: boolean;
  backLabel?: string;
  onBack: () => void;
  onForward: () => void;
  onCreateTask: (input: {
    title: string;
    noteId?: string | null;
    dueDate?: string | null;
    reminderAt?: string | null;
    priority: TaskPriority;
  }) => void;
  onToggleTask: (taskId: string, isCompleted: boolean) => void;
  onUpdateTask: (taskId: string, patch: Partial<Pick<TaskItem, 'priority' | 'dueDate' | 'reminderAt'>>) => void;
  onDeleteTask: (taskId: string) => void;
  onOpenNote: (noteId: string) => void;
}

export function TasksView({
  mode = 'tasks',
  tasks,
  notes,
  breadcrumbs,
  canGoBack,
  canGoForward,
  backLabel,
  onBack,
  onForward,
  onCreateTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onOpenNote,
}: TasksViewProps) {
  const [filter, setFilter] = useState<TaskFilter>(mode === 'reminders' ? 'reminders' : 'today');
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(getTodayIsoDate());
  const [reminderAt, setReminderAt] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [noteId, setNoteId] = useState('');

  const today = getTodayIsoDate();
  const noteMap = useMemo(() => new Map(notes.filter((n) => !n.isTrashed).map((n) => [n.id, n])), [notes]);

  const counts = useMemo(() => {
    const open = tasks.filter((t) => !t.isCompleted);
    return {
      today: open.filter((t) => t.dueDate === today).length,
      overdue: open.filter((t) => Boolean(t.dueDate && t.dueDate < today)).length,
      upcoming: open.filter((t) => Boolean(t.dueDate && t.dueDate > today)).length,
      reminders: open.filter((t) => Boolean(t.reminderAt)).length,
      all: open.length,
      completed: tasks.filter((t) => t.isCompleted).length,
    };
  }, [tasks, today]);

  const filteredTasks = useMemo(() => {
    const priorityRank: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
    let list: TaskItem[];
    switch (filter) {
      case 'today':
        list = tasks.filter((t) => !t.isCompleted && t.dueDate === today);
        break;
      case 'overdue':
        list = tasks.filter((t) => !t.isCompleted && Boolean(t.dueDate && t.dueDate < today));
        break;
      case 'upcoming':
        list = tasks.filter((t) => !t.isCompleted && Boolean(t.dueDate && t.dueDate > today));
        break;
      case 'reminders':
        list = tasks.filter((t) => !t.isCompleted && Boolean(t.reminderAt));
        break;
      case 'completed':
        list = tasks.filter((t) => t.isCompleted);
        break;
      case 'all':
      default:
        list = tasks.filter((t) => !t.isCompleted);
        break;
    }
    return list.sort((a, b) => {
      if (priorityRank[a.priority] !== priorityRank[b.priority]) {
        return priorityRank[a.priority] - priorityRank[b.priority];
      }
      return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
    });
  }, [tasks, filter, today]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreateTask({
      title: title.trim(),
      dueDate: dueDate || null,
      reminderAt: reminderAt || null,
      priority,
      noteId: noteId || null,
    });
    setTitle('');
    setReminderAt('');
    setExpanded(false);
  };

  const priorityText = (p: TaskPriority) =>
    p === 'high' ? (
      <span className="text-red-700 dark:text-red-400 font-medium">High</span>
    ) : p === 'medium' ? (
      <span className="text-amber-700 dark:text-amber-400">Medium</span>
    ) : (
      <span className="text-ink-faint">Low</span>
    );

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-6 folio-fade-in">
      <Breadcrumbs
        items={breadcrumbs}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        backLabel={backLabel}
        onBack={onBack}
        onForward={onForward}
      />

      <header className="space-y-0.5">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">
          {mode === 'reminders' ? 'Reminders' : 'Tasks'}
        </h1>
        <p className="text-[12.5px] text-ink-faint tabular-nums">
          {counts.all} open · {counts.reminders} reminders · {counts.overdue} overdue · {counts.completed} completed
        </p>
      </header>

      {/* Clean inline quick-add (expands options on focus) */}
      <form onSubmit={handleSubmit} className="space-y-3 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onFocus={() => setExpanded(true)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a task or reminder…"
            className="flex-1 h-9 px-3 text-[13.5px] rounded-md bg-surface border border-border text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent"
          />
          <Button type="submit" variant="primary" disabled={!title.trim()}>
            <Plus className="w-3.5 h-3.5" />
            Add
          </Button>
        </div>

        {expanded && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11.5px] text-ink-faint folio-fade-in">
            <label className="space-y-1">
              <span>Due date</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-8 px-2 rounded-md bg-transparent border border-border text-ink text-[12px]"
              />
            </label>
            <label className="space-y-1">
              <span>Reminder</span>
              <input
                type="datetime-local"
                value={reminderAt}
                onChange={(e) => setReminderAt(e.target.value)}
                className="w-full h-8 px-2 rounded-md bg-transparent border border-border text-ink text-[12px]"
              />
            </label>
            <label className="space-y-1">
              <span>Priority</span>
              <SelectInput value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} className="w-full">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </SelectInput>
            </label>
            <label className="space-y-1">
              <span>Note</span>
              <SelectInput value={noteId} onChange={(e) => setNoteId(e.target.value)} className="w-full">
                <option value="">None</option>
                {notes.filter((n) => !n.isTrashed).map((n) => (
                  <option key={n.id} value={n.id}>{n.title || 'Untitled Note'}</option>
                ))}
              </SelectInput>
            </label>
          </div>
        )}
      </form>

      <UnderlineTabs
        value={filter}
        onChange={setFilter}
        tabs={[
          { id: 'today', label: 'Today', count: counts.today },
          { id: 'reminders', label: 'Reminders', count: counts.reminders },
          { id: 'overdue', label: 'Overdue', count: counts.overdue },
          { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
          { id: 'all', label: 'All open', count: counts.all },
          { id: 'completed', label: 'Completed', count: counts.completed },
        ]}
      />

      {filteredTasks.length === 0 ? (
        <p className="py-12 text-center text-[13px] text-ink-faint">No tasks in this view.</p>
      ) : (
        <div className="divide-y divide-border/80">
          {filteredTasks.map((task) => {
            const isOverdue = !task.isCompleted && Boolean(task.dueDate && task.dueDate < today);
            const linked = task.noteId ? noteMap.get(task.noteId) : null;
            return (
              <div key={task.id} className="group py-3 px-2 -mx-2 rounded-md hover:bg-surface-hover/55 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id, !task.isCompleted)}
                    aria-label={task.isCompleted ? 'Mark incomplete' : 'Mark complete'}
                    className={`mt-0.5 w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer ${
                      task.isCompleted
                        ? 'bg-accent border-accent text-accent-ink'
                        : 'bg-transparent border-border-strong hover:border-accent'
                    }`}
                  >
                    {task.isCompleted && <Check className="w-3 h-3" />}
                  </button>
                  <div className="min-w-0 space-y-0.5">
                    <p className={`text-[13.5px] leading-snug ${task.isCompleted ? 'line-through text-ink-faint' : 'text-ink'}`}>
                      {task.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] tabular-nums">
                      {priorityText(task.priority)}
                      {task.dueDate && (
                        <>
                          <span aria-hidden="true" className="text-ink-faint">·</span>
                          <span className={`inline-flex items-center gap-1 ${isOverdue ? 'text-red-700 dark:text-red-400 font-medium' : 'text-ink-faint'}`}>
                            <Calendar className="w-3 h-3" />
                            {isOverdue ? `Overdue · ${task.dueDate}` : task.dueDate === today ? 'Today' : task.dueDate}
                          </span>
                        </>
                      )}
                      {task.reminderAt && (
                        <>
                          <span aria-hidden="true" className="text-ink-faint">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                            <Bell className="w-3 h-3" />
                            {new Date(task.reminderAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                          </span>
                        </>
                      )}
                      {linked && (
                        <>
                          <span aria-hidden="true" className="text-ink-faint">·</span>
                          <button type="button" onClick={() => onOpenNote(linked.id)} className="inline-flex items-center gap-1 text-accent hover:underline cursor-pointer">
                            <FileText className="w-3 h-3" />
                            {linked.title || 'Untitled Note'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 opacity-75 group-hover:opacity-100">
                  <SelectInput
                    value={task.priority}
                    onChange={(e) => onUpdateTask(task.id, { priority: e.target.value as TaskPriority })}
                    aria-label="Priority"
                    className="hidden sm:block h-7 text-[11px]"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </SelectInput>
                  <IconButton
                    size="sm"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label="Delete task"
                    className="hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </IconButton>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
