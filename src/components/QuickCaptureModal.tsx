import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getTodayIsoDate } from '../lib/utils';
import { Button, IconButton, SelectInput, UnderlineTabs } from './ui';
import type { Notebook, TaskPriority } from '../types';

interface QuickCaptureModalProps {
  open: boolean;
  notebooks: Notebook[];
  defaultNotebookId?: string | null;
  onClose: () => void;
  onSaveNote: (title: string, body: string, notebookId?: string | null) => void;
  onSaveTask: (title: string, dueDate: string, priority: TaskPriority) => void;
}

export function QuickCaptureModal({
  open,
  notebooks,
  defaultNotebookId,
  onClose,
  onSaveNote,
  onSaveTask,
}: QuickCaptureModalProps) {
  const [mode, setMode] = useState<'note' | 'task'>('note');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [notebookId, setNotebookId] = useState('');
  const [dueDate, setDueDate] = useState(getTodayIsoDate());
  const [priority, setPriority] = useState<TaskPriority>('medium');

  useEffect(() => {
    if (open) {
      setTitle('');
      setBody('');
      setNotebookId(defaultNotebookId || '');
    }
  }, [open, defaultNotebookId]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    if (mode === 'note') onSaveNote(title.trim() || 'Quick Note', body.trim(), notebookId || null);
    else onSaveTask(title.trim() || body.trim(), dueDate, priority);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-surface border border-border-strong p-5 space-y-4 shadow-2xl folio-fade-in"
      >
        <div className="flex items-center justify-between gap-3">
          <UnderlineTabs
            compact
            value={mode}
            onChange={setMode}
            tabs={[
              { id: 'note', label: 'Note' },
              { id: 'task', label: 'Task' },
            ]}
          />
          <IconButton size="sm" onClick={onClose} aria-label="Close">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <input
          autoFocus
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={mode === 'note' ? 'Title' : 'What needs to happen?'}
          className="w-full bg-transparent text-[17px] font-semibold text-ink placeholder:text-ink-faint focus:outline-none"
        />

        {mode === 'note' ? (
          <>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your note…"
              className="w-full px-3 py-2 text-[13.5px] rounded-md bg-canvas border border-border text-ink placeholder:text-ink-faint resize-none focus:outline-none focus:border-accent"
            />
            {notebooks.some((n) => !n.isArchived) && (
              <SelectInput value={notebookId} onChange={(e) => setNotebookId(e.target.value)}>
                <option value="">Unfiled (no notebook)</option>
                {notebooks.filter((nb) => !nb.isArchived).map((nb) => (
                  <option key={nb.id} value={nb.id}>{nb.title}</option>
                ))}
              </SelectInput>
            )}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3 text-[11.5px] text-ink-faint">
            <label className="space-y-1">
              <span>Due date</span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full h-8 px-2 rounded-md bg-canvas border border-border text-ink text-[12px]"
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
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!title.trim() && !body.trim()}>
            Save {mode}
          </Button>
        </div>
      </form>
    </div>
  );
}
