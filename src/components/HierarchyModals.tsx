import { useEffect, useMemo, useState } from 'react';
import { Folder as FolderIcon, Inbox, X } from 'lucide-react';
import { NOTEBOOK_COVERS, NOTEBOOK_ICONS, TAG_PALETTE } from '../lib/constants';
import { getDescendantFolderIds, getOrderedFlatFolders } from '../lib/navigation';
import { NotebookIcon } from './NotebookIcon';
import { Button, IconButton } from './ui';
import type { Folder, Notebook } from '../types';

/* ── Create / Edit Notebook Modal ────────────────────────────────────────── */

interface NotebookModalProps {
  open: boolean;
  editingNotebook: Notebook | null;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    description: string;
    accentColor: string;
    icon: string;
    coverImage: string;
  }) => void;
}

export function NotebookModal({ open, editingNotebook, onClose, onSubmit }: NotebookModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState(TAG_PALETTE[0]);
  const [icon, setIcon] = useState('book');
  const [coverImage, setCoverImage] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingNotebook) {
      setTitle(editingNotebook.title);
      setDescription(editingNotebook.description || '');
      setAccentColor(editingNotebook.accentColor || TAG_PALETTE[0]);
      setIcon(editingNotebook.icon || 'book');
      setCoverImage(editingNotebook.coverImage || '');
    } else {
      setTitle('');
      setDescription('');
      setAccentColor(TAG_PALETTE[0]);
      setIcon('book');
      setCoverImage('');
    }
  }, [open, editingNotebook]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          onSubmit({
            title: title.trim(),
            description: description.trim(),
            accentColor,
            icon,
            coverImage,
          });
          onClose();
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-surface border border-border-strong p-5 space-y-4 shadow-2xl folio-fade-in"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold text-ink">
            {editingNotebook ? 'Edit notebook' : 'New notebook'}
          </h2>
          <IconButton type="button" size="sm" onClick={onClose} aria-label="Close">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <label className="block space-y-1">
          <span className="text-[12px] text-ink-muted">Name</span>
          <input
            autoFocus
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Work, Projects, Research"
            className="w-full h-9 px-3 text-[13.5px] rounded-md bg-canvas border border-border text-ink focus:outline-none focus:border-accent"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[12px] text-ink-muted">Description (optional)</span>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What belongs in this notebook?"
            className="w-full h-9 px-3 text-[13px] rounded-md bg-canvas border border-border text-ink focus:outline-none focus:border-accent"
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-[12px] text-ink-muted block">Icon</span>
          <div className="flex flex-wrap gap-1.5">
            {NOTEBOOK_ICONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setIcon(opt.id)}
                title={opt.label}
                aria-label={opt.label}
                className={`w-8 h-8 rounded-md flex items-center justify-center border cursor-pointer ${
                  icon === opt.id
                    ? 'bg-surface-active border-accent text-ink'
                    : 'bg-canvas border-border text-ink-muted hover:text-ink hover:border-border-strong'
                }`}
              >
                <NotebookIcon icon={opt.id} color={icon === opt.id ? accentColor : undefined} className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[12px] text-ink-muted block">Color</span>
          <div className="flex items-center gap-2">
            {TAG_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAccentColor(c)}
                aria-label={`Color ${c}`}
                className={`w-5 h-5 rounded-full cursor-pointer ${
                  accentColor === c ? 'ring-2 ring-offset-2 ring-offset-surface ring-ink' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-[12px] text-ink-muted block">Cover</span>
          <div className="grid grid-cols-3 gap-2">
            {NOTEBOOK_COVERS.map((cov) => (
              <button
                key={cov.label}
                type="button"
                onClick={() => setCoverImage(cov.value)}
                className={`rounded-md border overflow-hidden text-left cursor-pointer ${
                  coverImage === cov.value ? 'border-accent ring-1 ring-accent' : 'border-border hover:border-border-strong'
                }`}
              >
                {cov.value ? (
                  <img src={cov.value} alt={cov.label} className="w-full h-11 object-cover" />
                ) : (
                  <div className="w-full h-11 flex items-center justify-center text-[11px] text-ink-faint bg-canvas">
                    None
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={!title.trim()}>
            {editingNotebook ? 'Save changes' : 'Create notebook'}
          </Button>
        </div>
      </form>
    </div>
  );
}

/* ── Move Note(s) or Folder Modal ────────────────────────────────────────── */

export type MoveTarget =
  | { kind: 'notes'; noteIds: string[]; title: string; currentNotebookId?: string | null; currentFolderId?: string | null }
  | { kind: 'folder'; folder: Folder };

interface MoveItemModalProps {
  target: MoveTarget | null;
  notebooks: Notebook[];
  folders: Folder[];
  onClose: () => void;
  onMove: (notebookId: string | null, folderId: string | null) => void;
}

export function MoveItemModal({ target, notebooks, folders, onClose, onMove }: MoveItemModalProps) {
  const [selectedNotebookId, setSelectedNotebookId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const blockedFolderIds = useMemo(() => {
    if (!target || target.kind !== 'folder') return new Set<string>();
    return new Set([target.folder.id, ...getDescendantFolderIds(target.folder.id, folders)]);
  }, [target, folders]);

  useEffect(() => {
    if (!target) return;
    if (target.kind === 'notes') {
      setSelectedNotebookId(target.currentNotebookId ?? null);
      setSelectedFolderId(target.currentFolderId ?? null);
    } else {
      setSelectedNotebookId(target.folder.notebookId);
      setSelectedFolderId(target.folder.parentFolderId ?? null);
    }
  }, [target]);

  if (!target) return null;

  const activeNotebooks = notebooks
    .filter((n) => !n.isArchived)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-surface border border-border-strong p-5 space-y-4 shadow-2xl folio-fade-in"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold text-ink truncate">
              {target.kind === 'folder' ? `Move folder “${target.folder.name}”` : `Move ${target.title}`}
            </h2>
            <p className="text-[12px] text-ink-faint">
              {target.kind === 'folder'
                ? 'Child folders and notes move along with this folder.'
                : 'Choose a destination notebook or folder.'}
            </p>
          </div>
          <IconButton type="button" size="sm" onClick={onClose} aria-label="Close">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="max-h-72 overflow-y-auto rounded-lg border border-border divide-y divide-border/60 bg-canvas/40">
          {target.kind === 'notes' && (
            <button
              type="button"
              onClick={() => {
                setSelectedNotebookId(null);
                setSelectedFolderId(null);
              }}
              className={`w-full px-3 py-2 flex items-center gap-2.5 text-[13px] text-left cursor-pointer ${
                selectedNotebookId === null ? 'bg-surface-active text-ink font-medium' : 'text-ink-muted hover:bg-surface-hover'
              }`}
            >
              <Inbox className="w-3.5 h-3.5 text-ink-faint shrink-0" />
              <span>Unfiled (no notebook)</span>
            </button>
          )}

          {activeNotebooks.map((nb) => {
            const flatFolders = getOrderedFlatFolders(nb.id, folders);
            const isNbSelected = selectedNotebookId === nb.id && selectedFolderId === null;
            return (
              <div key={nb.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNotebookId(nb.id);
                    setSelectedFolderId(null);
                  }}
                  className={`w-full px-3 py-2 flex items-center gap-2.5 text-[13px] text-left cursor-pointer ${
                    isNbSelected ? 'bg-surface-active text-ink font-medium' : 'text-ink hover:bg-surface-hover'
                  }`}
                >
                  <NotebookIcon icon={nb.icon} color={nb.accentColor} />
                  <span className="truncate">{nb.title}</span>
                  <span className="ml-auto text-[11px] text-ink-faint shrink-0">Notebook root</span>
                </button>
                {flatFolders.map(({ folder, depth }) => {
                  const disabled = blockedFolderIds.has(folder.id);
                  const isFldSelected = selectedNotebookId === nb.id && selectedFolderId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedNotebookId(nb.id);
                        setSelectedFolderId(folder.id);
                      }}
                      style={{ paddingLeft: `${26 + Math.min(depth, 5) * 16}px` }}
                      className={`w-full pr-3 py-1.5 flex items-center gap-2 text-[12.5px] text-left ${
                        disabled
                          ? 'opacity-35 cursor-not-allowed text-ink-faint'
                          : isFldSelected
                            ? 'bg-surface-active text-ink font-medium cursor-pointer'
                            : 'text-ink-muted hover:text-ink hover:bg-surface-hover cursor-pointer'
                      }`}
                    >
                      <FolderIcon className="w-3.5 h-3.5 text-ink-faint shrink-0" strokeWidth={1.6} />
                      <span className="truncate">{folder.name}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={target.kind === 'folder' && !selectedNotebookId}
            onClick={() => {
              onMove(selectedNotebookId, selectedFolderId);
              onClose();
            }}
          >
            Move here
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ── Confirmation Modal (with optional cascade choice) ──────────────────── */

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  choices?: Array<{ value: string; label: string; description: string }>;
  defaultChoice?: string;
  onConfirm: (choice?: string) => void;
}

export function ConfirmDialog({ state, onClose }: { state: ConfirmDialogState | null; onClose: () => void }) {
  const [choice, setChoice] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (state) setChoice(state.defaultChoice ?? state.choices?.[0]?.value);
  }, [state]);

  if (!state) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-surface border border-border-strong p-5 space-y-4 shadow-2xl folio-fade-in"
      >
        <div className="space-y-1">
          <h2 className="text-[16px] font-semibold text-ink">{state.title}</h2>
          <p className="text-[13px] text-ink-muted leading-relaxed">{state.description}</p>
        </div>

        {state.choices && state.choices.length > 0 && (
          <div className="space-y-2">
            {state.choices.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-start gap-2.5 p-2.5 rounded-md border cursor-pointer ${
                  choice === opt.value
                    ? 'border-accent bg-accent-soft/45'
                    : 'border-border hover:border-border-strong'
                }`}
              >
                <input
                  type="radio"
                  name="confirm-choice"
                  value={opt.value}
                  checked={choice === opt.value}
                  onChange={() => setChoice(opt.value)}
                  className="mt-0.5 accent-accent"
                />
                <span className="space-y-0.5">
                  <span className="block text-[13px] font-medium text-ink">{opt.label}</span>
                  <span className="block text-[11.5px] text-ink-faint">{opt.description}</span>
                </span>
              </label>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant={state.danger ? 'secondary' : 'primary'}
            size="sm"
            className={state.danger ? 'border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40' : ''}
            onClick={() => {
              state.onConfirm(choice);
              onClose();
            }}
          >
            {state.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
