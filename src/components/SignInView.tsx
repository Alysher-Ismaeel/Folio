import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { EDITORIAL_IMAGES } from '../lib/constants';
import { signInWithGoogle } from '../lib/firebase';
import { IconButton } from './ui';
import type { ThemeMode } from '../types';

interface SignInViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function SignInView({ theme, onToggleTheme }: SignInViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Sign-in did not complete. Please allow popups for this site and try again.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="h-14 px-6 md:px-10 flex items-center justify-between border-b border-border shrink-0">
        <span className="font-display text-[19px] font-semibold tracking-tight text-ink">
          Folio
        </span>
        <IconButton
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
          title="Toggle color theme"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" strokeWidth={1.6} /> : <Sun className="w-4 h-4" strokeWidth={1.6} />}
        </IconButton>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12 md:px-10">
        <div className="max-w-5xl w-full grid lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          <div className="lg:col-span-5 space-y-7">
            <div className="space-y-3.5">
              <h1 className="font-display text-[32px] sm:text-[38px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                Quiet space for notes, thinking, and daily work.
              </h1>
              <p className="text-[14.5px] text-ink-muted leading-[1.65]">
                Write cleanly with Markdown shortcuts, connect ideas across notebooks and nested folders, track tasks, and ask questions across your own archive.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={loading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-10 px-5 rounded-md bg-ink text-canvas font-medium text-[13.5px] hover:opacity-90 disabled:opacity-55 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="currentColor"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="currentColor"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {loading ? 'Signing in…' : 'Continue with Google'}
              </button>
              <p className="text-[12px] text-ink-faint">
                Synced privately to your account across devices.
              </p>
              {error && <p className="text-[12px] text-red-700 dark:text-red-400">{error}</p>}
            </div>

            <div className="pt-5 border-t border-border flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-faint">
              <span>Rich text &amp; Markdown</span>
              <span aria-hidden="true">·</span>
              <span>Backlinks</span>
              <span aria-hidden="true">·</span>
              <span>Tasks</span>
              <span aria-hidden="true">·</span>
              <span>Cited AI Q&amp;A</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="aspect-[4/3] rounded-lg overflow-hidden border border-border bg-sidebar">
              <img
                src={EDITORIAL_IMAGES.heroDesk}
                alt="Open cotton-paper notebook on a pale travertine desk with a dark green fountain pen in morning light"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
