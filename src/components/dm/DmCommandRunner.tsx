import { useDmCommand } from '../../hooks/useDmCommand';
import type { DmCommandId, DmCommandRequest } from '../../logic/dm-actions';

/**
 * Runs a Dungeon Master command from inside a page's main render, for pages that return early (for example with no
 * campaign) before the functions the command needs are defined. Renders nothing.
 */
export function DmCommandRunner({
  command,
  onHandled,
  handler,
}: {
  command: DmCommandRequest | null | undefined;
  onHandled: (() => void) | undefined;
  handler: (id: DmCommandId) => void;
}) {
  useDmCommand(command, onHandled, handler);
  return null;
}
