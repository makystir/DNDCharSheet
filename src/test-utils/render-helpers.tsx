/* eslint-disable react-refresh/only-export-components -- test utility module, not a Fast Refresh boundary */
import { useState, type ReactElement } from 'react';
import { render } from '@testing-library/react';
import { SWUpdateProvider } from '../hooks/useSWUpdate';
import type { Character } from '../types/character';
import { createCharacter } from '../storage/character-store';

/** A fresh blank character with the given fields overridden. Prefer this over a per-file builder. */
export function makeCharacter(overrides: Partial<Character> = {}, name = 'Tester'): Character {
  return { ...createCharacter(name), ...overrides };
}

/** Renders `ui` inside the providers the app shell supplies (currently the service-worker update context). */
export function renderWithProviders(ui: ReactElement) {
  return render(<SWUpdateProvider>{ui}</SWUpdateProvider>);
}

export interface CharacterHarnessProps {
  initial: Character;
  /** Called with every character the component under test passes to `onChange`. */
  onChange?: (next: Character) => void;
  children: (character: Character, onChange: (next: Character) => void) => ReactElement;
}

/** Holds a character in state so a component that edits it re-renders with the result, like the app does. */
export function CharacterHarness({ initial, onChange, children }: CharacterHarnessProps) {
  const [character, setCharacter] = useState<Character>(initial);
  return children(character, (next) => {
    onChange?.(next);
    setCharacter(next);
  });
}
