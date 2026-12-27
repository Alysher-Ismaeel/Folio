import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:pointer-events-none';
  const sizes = {
    sm: 'h-7 px-2.5 text-[12px]',
    md: 'h-8 px-3.5 text-[13px]',
  };
  const variants = {
    primary: 'bg-accent text-accent-ink hover:bg-accent-hover',
    secondary: 'bg-surface border border-border-strong text-ink hover:bg-surface-hover',
    ghost: 'text-ink-muted hover:text-ink hover:bg-surface-hover',
    danger: 'text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40',
  };
  return <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...props} />;
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  size?: 'sm' | 'md';
}

export function IconButton({
  active = false,
  size = 'md',
  className = '',
  ...props
}: IconButtonProps) {
  const sizes = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8',
  };
  return (
    <button
      className={`inline-flex items-center justify-center rounded-md shrink-0 cursor-pointer disabled:opacity-35 disabled:pointer-events-none ${sizes[size]} ${
        active
          ? 'bg-surface-active text-ink'
          : 'text-ink-faint hover:text-ink hover:bg-surface-hover'
      } ${className}`}
      {...props}
    />
  );
}

export function TextInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-8 px-2.5 rounded-md bg-surface border border-border text-[13px] text-ink placeholder:text-ink-faint focus:outline-none focus:border-accent ${className}`}
      {...props}
    />
  );
}

export function SelectInput({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-8 px-2 rounded-md bg-transparent border border-border text-[12px] text-ink-muted hover:text-ink hover:border-border-strong focus:outline-none focus:border-accent cursor-pointer ${className}`}
      {...props}
    />
  );
}

export function SectionLabel({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 pb-2 border-b border-border">
      <h2 className="text-[12px] font-semibold tracking-[0.01em] text-ink-muted">{children}</h2>
      {action}
    </div>
  );
}

export function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
  compact = false,
}: {
  tabs: ReadonlyArray<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  compact?: boolean;
}) {
  return (
    <div className={`flex items-center ${compact ? 'gap-3' : 'gap-5'} border-b border-border overflow-x-auto`}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`relative ${compact ? 'py-2.5 text-[12px]' : 'py-2 text-[13px]'} whitespace-nowrap shrink-0 cursor-pointer ${
              active ? 'text-ink font-medium' : 'text-ink-faint hover:text-ink'
            }`}
          >
            {t.label}
            {typeof t.count === 'number' && (
              <span className="ml-1.5 text-[11px] tabular-nums text-ink-faint">{t.count}</span>
            )}
            {active && (
              <span className="absolute inset-x-0 bottom-[-1px] h-[1.5px] bg-accent" aria-hidden="true" />
            )}
          </button>
        );
      })}
    </div>
  );
}
