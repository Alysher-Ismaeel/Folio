import { useRef } from 'react';
import { Download, LogOut, Moon, Sun, Trash2, Upload } from 'lucide-react';
import { KEYBOARD_SHORTCUTS } from '../lib/constants';
import { simpleMarkdownToHtml } from '../lib/utils';
import { Breadcrumbs } from './Breadcrumbs';
import { Button, IconButton } from './ui';
import type {
  BreadcrumbItem,
  EditorFontSize,
  EditorWidth,
  Folder,
  Note,
  Notebook,
  Tag,
  TaskItem,
  ThemeMode,
  UserProfile,
} from '../types';

interface SettingsViewProps {
  profile: UserProfile | null;
  theme: ThemeMode;
  editorWidth: EditorWidth;
  editorFontSize: EditorFontSize;
  notebooks: Notebook[];
  folders: Folder[];
  tags: Tag[];
  notes: Note[];
  tasks: TaskItem[];
  breadcrumbs: BreadcrumbItem[];
  canGoBack: boolean;
  canGoForward: boolean;
  backLabel?: string;
  onBack: () => void;
  onForward: () => void;
  onToggleTheme: () => void;
  onUpdatePrefs: (patch: Partial<Pick<UserProfile, 'editorWidth' | 'editorFontSize'>>) => void;
  onImportMarkdownNote: (title: string, contentHtml: string) => void;
  onImportBackupJson: (data: { notes?: Array<{ title: string; contentHtml?: string; contentText?: string }> }) => void;
  onDeleteNotebook: (id: string) => void;
  onDeleteTag: (id: string) => void;
  onLoadStarterKit: () => void;
  onSignOut: () => void;
}

export function SettingsView({
  profile,
  theme,
  editorWidth,
  editorFontSize,
  notebooks,
  folders,
  tags,
  notes,
  tasks,
  breadcrumbs,
  canGoBack,
  canGoForward,
  backLabel,
  onBack,
  onForward,
  onToggleTheme,
  onUpdatePrefs,
  onImportMarkdownNote,
  onImportBackupJson,
  onDeleteNotebook,
  onDeleteTag,
  onLoadStarterKit,
  onSignOut,
}: SettingsViewProps) {
  const mdInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Folio',
      notebooks,
      folders,
      tags,
      notes,
      tasks,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `folio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMarkdownFile = async (file: File) => {
    const text = await file.text();
    const title = file.name.replace(/\.(md|markdown|txt)$/i, '') || 'Imported Note';
    onImportMarkdownNote(title, simpleMarkdownToHtml(text));
  };

  const handleJsonFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed && Array.isArray(parsed.notes)) onImportBackupJson(parsed);
    } catch {
      // invalid json ignored
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-5 sm:px-8 py-6 sm:py-8 space-y-2 folio-fade-in">
      <div className="pb-4">
        <Breadcrumbs
          items={breadcrumbs}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          backLabel={backLabel}
          onBack={onBack}
          onForward={onForward}
        />
      </div>
      <header className="pb-6 border-b border-border space-y-0.5">
        <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-ink">Settings</h1>
        <p className="text-[12.5px] text-ink-faint">Appearance, writing comfort, data, and shortcuts.</p>
      </header>

      {/* Appearance & Editor */}
      <Row title="Theme" description="Choose light paper or dark charcoal workspace.">
        <Button variant="secondary" size="sm" onClick={onToggleTheme}>
          {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          {theme === 'light' ? 'Dark mode' : 'Light mode'}
        </Button>
      </Row>

      <Row title="Page width" description="Default line measure inside the note editor.">
        <div className="flex items-center gap-0.5">
          {(['narrow', 'normal', 'wide'] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onUpdatePrefs({ editorWidth: w })}
              className={`h-7 px-2.5 rounded-md text-[12px] capitalize cursor-pointer ${
                editorWidth === w ? 'bg-surface-active text-ink font-medium' : 'text-ink-muted hover:text-ink hover:bg-surface-hover'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </Row>

      <Row title="Text size" description="Reading size for note body prose.">
        <div className="flex items-center gap-0.5">
          {(
            [
              { id: 'sm', label: 'Small' },
              { id: 'md', label: 'Medium' },
              { id: 'lg', label: 'Large' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onUpdatePrefs({ editorFontSize: s.id })}
              className={`h-7 px-2.5 rounded-md text-[12px] cursor-pointer ${
                editorFontSize === s.id ? 'bg-surface-active text-ink font-medium' : 'text-ink-muted hover:text-ink hover:bg-surface-hover'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </Row>

      <Row title="Backup & import" description="Export everything as JSON or import Markdown files.">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportBackup}>
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </Button>
          <Button variant="secondary" size="sm" onClick={() => mdInputRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Import .md
          </Button>
          <Button variant="secondary" size="sm" onClick={() => jsonInputRef.current?.click()}>
            Restore JSON
          </Button>
          <Button variant="ghost" size="sm" onClick={onLoadStarterKit}>
            Add starter kit
          </Button>
          <input ref={mdInputRef} type="file" accept=".md,.markdown,.txt" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleMarkdownFile(f); e.target.value = ''; }} />
          <input ref={jsonInputRef} type="file" accept=".json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleJsonFile(f); e.target.value = ''; }} />
        </div>
      </Row>

      <Row title="Notebooks" description={`${notebooks.length} created`}>
        {notebooks.length === 0 ? (
          <span className="text-[12px] text-ink-faint">None</span>
        ) : (
          <div className="w-full max-w-xs space-y-1">
            {notebooks.map((nb) => (
              <div key={nb.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="text-ink truncate">{nb.title}</span>
                <IconButton size="sm" onClick={() => onDeleteNotebook(nb.id)} aria-label={`Delete ${nb.title}`}>
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </Row>

      <Row title="Tags" description={`${tags.length} created`}>
        {tags.length === 0 ? (
          <span className="text-[12px] text-ink-faint">None</span>
        ) : (
          <div className="w-full max-w-xs space-y-1">
            {tags.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="inline-flex items-center gap-2 text-ink truncate">
                  <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ backgroundColor: t.color }} />
                  {t.name}
                </span>
                <IconButton size="sm" onClick={() => onDeleteTag(t.id)} aria-label={`Delete ${t.name}`}>
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </Row>

      <Row title="Shortcuts" description="Navigate and write without leaving the keyboard.">
        <div className="w-full max-w-sm divide-y divide-border/70">
          {KEYBOARD_SHORTCUTS.map((sc) => (
            <div key={sc.keys} className="py-1.5 flex items-center justify-between gap-4 text-[12px]">
              <span className="text-ink-muted">{sc.label}</span>
              <kbd className="font-mono text-[10.5px] text-ink shrink-0">{sc.keys}</kbd>
            </div>
          ))}
        </div>
      </Row>

      <Row title="Account" description={profile?.email || ''}>
        <Button variant="secondary" size="sm" onClick={onSignOut}>
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </Button>
      </Row>
    </div>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="py-6 border-b border-border grid sm:grid-cols-12 gap-4 items-start">
      <div className="sm:col-span-4 space-y-0.5">
        <h2 className="text-[13.5px] font-medium text-ink">{title}</h2>
        {description && <p className="text-[12px] text-ink-faint">{description}</p>}
      </div>
      <div className="sm:col-span-8 flex flex-wrap items-center justify-start sm:justify-end">
        {children}
      </div>
    </div>
  );
}
