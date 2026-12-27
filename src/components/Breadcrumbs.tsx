import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, MoreHorizontal } from 'lucide-react';
import { IconButton } from './ui';
import type { BreadcrumbItem } from '../types';

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  canGoBack: boolean;
  canGoForward?: boolean;
  onBack: () => void;
  onForward?: () => void;
  backLabel?: string;
  compact?: boolean;
}

export function Breadcrumbs({
  items,
  canGoBack,
  canGoForward = false,
  onBack,
  onForward,
  backLabel,
  compact = false,
}: BreadcrumbsProps) {
  const [overflowOpen, setOverflowOpen] = useState(false);
  const overflowRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!overflowOpen) return;
    const onDown = (e: MouseEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [overflowOpen]);

  // Collapse middle segments when path has > 4 items
  const shouldCollapse = items.length > 4;
  const leading = shouldCollapse ? [items[0]] : items;
  const hidden = shouldCollapse ? items.slice(1, items.length - 2) : [];
  const trailing = shouldCollapse ? items.slice(items.length - 2) : [];

  const renderCrumb = (item: BreadcrumbItem, isLast: boolean) => {
    const labelClass = compact ? 'text-[12px]' : 'text-[12.5px]';
    if (isLast || !item.onClick) {
      return (
        <span
          className={`${labelClass} truncate max-w-[160px] sm:max-w-[220px] ${
            isLast ? 'text-ink font-medium' : 'text-ink-muted'
          }`}
          title={item.label}
          aria-current={isLast ? 'page' : undefined}
        >
          {item.label}
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={item.onClick}
        title={item.label}
        className={`${labelClass} text-ink-muted hover:text-ink hover:underline underline-offset-2 truncate max-w-[110px] sm:max-w-[160px] cursor-pointer`}
      >
        {item.label}
      </button>
    );
  };

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 min-w-0">
      <div className="flex items-center gap-0.5 shrink-0 mr-1">
        <IconButton
          type="button"
          size="sm"
          onClick={onBack}
          disabled={!canGoBack}
          title={backLabel ? `Back to ${backLabel} (Alt + ←)` : 'Back (Alt + ←)'}
          aria-label={backLabel ? `Back to ${backLabel}` : 'Back'}
          className={!canGoBack ? 'opacity-25' : ''}
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.7} />
        </IconButton>
        {onForward && (
          <IconButton
            type="button"
            size="sm"
            onClick={onForward}
            disabled={!canGoForward}
            title="Forward (Alt + →)"
            aria-label="Forward"
            className={`hidden sm:inline-flex ${!canGoForward ? 'opacity-25' : ''}`}
          >
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.7} />
          </IconButton>
        )}
      </div>

      {/* Mobile: compact parent + current */}
      <ol className="flex sm:hidden items-center gap-1 min-w-0 overflow-hidden">
        {items.length >= 2 && (
          <>
            <li className="min-w-0 truncate">{renderCrumb(items[items.length - 2], false)}</li>
            <li aria-hidden="true" className="text-ink-faint/60 shrink-0">
              <ChevronRight className="w-3 h-3" />
            </li>
          </>
        )}
        {items.length > 0 && <li className="min-w-0 truncate">{renderCrumb(items[items.length - 1], true)}</li>}
      </ol>

      {/* Desktop: full path with smart middle collapse */}
      <ol className="hidden sm:flex items-center gap-1 min-w-0">
        {leading.map((item, idx) => {
          const isLast = !shouldCollapse && idx === leading.length - 1;
          return (
            <li key={item.id} className="flex items-center gap-1 min-w-0">
              {renderCrumb(item, isLast)}
              {!isLast && (
                <ChevronRight className="w-3 h-3 text-ink-faint/55 shrink-0" aria-hidden="true" />
              )}
            </li>
          );
        })}

        {shouldCollapse && (
          <li className="flex items-center gap-1 relative shrink-0" ref={overflowRef}>
            <button
              type="button"
              onClick={() => setOverflowOpen((v) => !v)}
              aria-label="Show parent folders"
              title="Show parent folders"
              className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-surface-hover text-ink-faint hover:text-ink cursor-pointer"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
            {overflowOpen && (
              <div className="absolute top-full left-0 mt-1 w-48 rounded-lg bg-surface border border-border-strong shadow-lg py-1 z-50 folio-fade-in">
                {hidden.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      h.onClick?.();
                      setOverflowOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12.5px] text-ink-muted hover:text-ink hover:bg-surface-hover truncate cursor-pointer"
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            )}
            <ChevronRight className="w-3 h-3 text-ink-faint/55 shrink-0" aria-hidden="true" />
          </li>
        )}

        {trailing.map((item, idx) => {
          const isLast = idx === trailing.length - 1;
          return (
            <li key={item.id} className="flex items-center gap-1 min-w-0">
              {renderCrumb(item, isLast)}
              {!isLast && (
                <ChevronRight className="w-3 h-3 text-ink-faint/55 shrink-0" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
