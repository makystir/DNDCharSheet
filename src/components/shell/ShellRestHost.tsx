import { useState } from 'react';
import type { Character } from '../../types/character';
import { ShortRestDialog } from '../combat/ShortRestDialog';
import { LongRestDialog } from '../combat/LongRestDialog';

export type RestRequest = 'short' | 'long';

export interface ShellRestHostProps {
  character: Character;
  /** Which rest dialog to show first. Mount this component only while a rest is requested. */
  request: RestRequest;
  /** The shell's undoable edit path (a finished rest offers Undo). */
  onChange: (next: Character) => void;
  onNotify?: (message: string) => void;
  onClose: () => void;
}

/**
 * The Short Rest and Long Rest dialogs, reachable from anywhere (action sheet, command palette; UX report
 * P14). It is the same dialogs the Character Overview Rest card opens, so the rules and the list of what
 * resets are unchanged. A Long Rest interrupted after an hour hands over to the Short Rest dialog.
 */
export function ShellRestHost({ character, request, onChange, onNotify, onClose }: ShellRestHostProps) {
  const [open, setOpen] = useState<RestRequest>(request);
  // Captured once when the host mounts: the Long Rest record and the 16-hour advisory use it.
  const [openedAt] = useState(() => Date.now());
  const finish = (next: Character, message: string) => {
    onChange(next);
    onNotify?.(message);
    onClose();
  };
  return open === 'short' ? (
    <ShortRestDialog character={character} onComplete={finish} onClose={onClose} />
  ) : (
    <LongRestDialog
      character={character}
      now={openedAt}
      onComplete={finish}
      onInterruptedToShortRest={() => setOpen('short')}
      onClose={onClose}
    />
  );
}
