import { useCallback, useEffect, useState } from 'react';
/**
 * Text-size preference (player UX report O24).
 *
 * A per-device UI PREFERENCE, not a game mechanic: it scales the root font size
 * so every rem-based size in the app grows together. Stored app-wide in
 * localStorage (like the theme and the dice-entry mode), never on a character.
 *
 * - 'normal' - 100% (default).
 * - 'large'  - 112.5%.
 * - 'larger' - 125%.
 *
 * The scale is applied as a class on the document element (`text-size-large`,
 * `text-size-larger`); global.css maps the class to a root font-size. The 44px
 * touch targets are fixed px and are deliberately not scaled down.
 */
export type TextSize = 'normal' | 'large' | 'larger';
export const TEXT_SIZES: readonly TextSize[] = ['normal', 'large', 'larger'];
export const TEXT_SIZE_KEY = 'dnd-text-size';
export const TEXT_SIZE_EVENT = 'dnd-text-size-change';
const CLASS_PREFIX = 'text-size-';
/** Synchronously read the stored text size; unknown values fall back to 'normal'. */
export function getTextSize(): TextSize {
  try {
    const raw = localStorage.getItem(TEXT_SIZE_KEY);
    return raw === 'large' || raw === 'larger' ? raw : 'normal';
  } catch {
    return 'normal';
  }
}
/** Persist the text size. Safe to call in private-browsing / quota states. */
export function setTextSizeStorage(size: TextSize): void {
  try {
    localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // Ignore: the preference simply will not persist.
  }
}
/** Put the matching class on <html> (and remove the others). */
export function applyTextSizeClass(size: TextSize): void {
  const list = document.documentElement.classList;
  for (const s of TEXT_SIZES) list.remove(CLASS_PREFIX + s);
  if (size !== 'normal') list.add(CLASS_PREFIX + size);
}
/**
 * React hook exposing the text size and a setter. Applying the class here
 * means the app shell only has to call the hook once. Mounted consumers stay
 * in sync within a tab via a custom event, and across tabs via `storage`.
 */
export function useTextSize(): { size: TextSize; setSize: (size: TextSize) => void } {
  const [size, setSizeState] = useState<TextSize>(() => getTextSize());
  useEffect(() => {
    applyTextSizeClass(size);
  }, [size]);
  useEffect(() => {
    const sync = () => setSizeState(getTextSize());
    window.addEventListener('storage', sync);
    window.addEventListener(TEXT_SIZE_EVENT, sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener(TEXT_SIZE_EVENT, sync);
    };
  }, []);
  const setSize = useCallback((next: TextSize) => {
    setTextSizeStorage(next);
    setSizeState(next);
    window.dispatchEvent(new Event(TEXT_SIZE_EVENT));
  }, []);
  return { size, setSize };
}
