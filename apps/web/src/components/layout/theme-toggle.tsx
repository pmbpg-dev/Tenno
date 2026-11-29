'use client';
import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { fa } from '@/constants/fa';
import { cn } from '@/lib/utils';

const OPTIONS = [
  { value: 'light', label: fa.theme.light, Icon: Sun },
  { value: 'dark', label: fa.theme.dark, Icon: Moon },
  { value: 'system', label: fa.theme.system, Icon: Monitor },
] as const;

/** Three-way switch: light / dark / follow the device. The choice is persisted by next-themes (no flash on load). */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <div role="radiogroup" aria-label={fa.profile.theme} className={cn('inline-flex rounded-button bg-muted p-1', className)}>
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-xs font-medium transition-colors',
              active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Compact icon button for the header: toggles between light and dark. */
export function ThemeIconButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? fa.theme.light : fa.theme.dark}
      className="inline-flex size-10 items-center justify-center rounded-button text-foreground transition-colors hover:bg-muted active:scale-[0.97]"
    >
      {dark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}
    </button>
  );
}
