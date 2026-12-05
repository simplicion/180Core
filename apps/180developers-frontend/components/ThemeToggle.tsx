'use client';

import React, { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

interface ThemeToggleProps {
  showLabel?: boolean;
  className?: string;
}

export default function ThemeToggle({ showLabel = false, className }: ThemeToggleProps) {
  const [isDark, setIsDark] = useState<boolean>(false);
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const hasDarkClass = document.documentElement.classList.contains('dark');
    setIsDark(hasDarkClass);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    try {
      localStorage.setItem('180_theme_user_set', 'true');
      if (nextDark) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('180_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('180_theme', 'light');
      }
    } catch (e) {}
  };

  if (showLabel) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={
          className ||
          'inline-flex items-center gap-2 px-3 py-1.5 rounded-none border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white hover:border-primary transition-colors cursor-pointer select-none'
        }
        title={mounted ? (isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode') : 'Toggle Theme'}
        aria-label="Toggle theme"
      >
        {mounted ? (
          isDark ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 rotate-0 transition-transform duration-300" />
              <span>Light Mode</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-zinc-600 transition-transform duration-300" />
              <span>Dark Mode</span>
            </>
          )
        ) : (
          <>
            <Moon className="w-3.5 h-3.5 text-zinc-400 opacity-60" />
            <span>Dark Mode</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={
        className ||
        'w-10 h-10 min-w-[40px] min-h-[40px] rounded-none bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-white/10 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-all duration-200 cursor-pointer shadow-none'
      }
      title={mounted ? (isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode') : 'Toggle Theme'}
      aria-label="Toggle theme"
    >
      {mounted ? (
        isDark ? (
          <Sun className="w-4 h-4 text-amber-400 hover:rotate-90 transition-transform duration-300" />
        ) : (
          <Moon className="w-4 h-4 text-zinc-600 hover:-rotate-12 transition-transform duration-300" />
        )
      ) : (
        <Sun className="w-4 h-4 text-zinc-400 opacity-60" />
      )}
    </button>
  );
}
