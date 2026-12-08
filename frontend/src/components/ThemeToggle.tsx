"use client";

import { MoonIcon, SunIcon } from "./Icons";

/**
 * The theme lives in the `data-theme` attribute on <html>, not in React state.
 * CSS picks the visible icon, so the button renders the same on server and client.
 */
export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Storage can be unavailable (private mode); the theme still changes for this visit.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch between light and dark theme"
      title="Switch theme"
      className="rounded-md border border-line bg-surface p-2 text-muted hover:text-ink"
    >
      <MoonIcon className="size-4 dark:hidden" />
      <SunIcon className="hidden size-4 dark:block" />
    </button>
  );
}
