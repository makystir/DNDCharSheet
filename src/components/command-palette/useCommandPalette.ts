import { useEffect } from 'react';
import { useCommandPaletteContext } from './commandPaletteContextValue';

/**
 * Registers a global keyboard shortcut (Ctrl+K on Windows/Linux, Cmd+K on macOS)
 * that toggles the command palette open/closed.
 *
 * Ported as-is (framework) from PWACharSheet's useCommandPalette.ts. This hook
 * is called once at the app level inside the CommandPaletteProvider. Ctrl/Cmd+K
 * is a NEW binding that does not conflict with the number-key page shortcuts
 * registered by Navigation (integration point 2). It overrides default browser
 * behaviour (e.g. Ctrl+K focusing the address bar) and works regardless of
 * which element currently has focus.
 */
export function useCommandPalette(): void {
  const { toggle, openShortcuts, shortcutsOpen } = useCommandPaletteContext();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      const isCtrlK = event.ctrlKey && event.key === 'k';
      const isCmdK = event.metaKey && event.key === 'k';

      if (isCtrlK || isCmdK) {
        event.preventDefault();
        toggle();
        return;
      }

      // "?" opens the shortcuts overlay (HP-4). Never while typing in a field, so a question mark in a note stays a
      // question mark, and not with Ctrl, Cmd or Alt held (those are other shortcuts).
      if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey && !shortcutsOpen) {
        const target = event.target as HTMLElement | null;
        const typing =
          !!target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (typing) return;
        event.preventDefault();
        openShortcuts();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toggle, openShortcuts, shortcutsOpen]);
}
