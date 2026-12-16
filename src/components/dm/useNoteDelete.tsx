import { useState, type ReactNode } from 'react';
import type { DmNote } from '../../types/dm';
import type { DmApi } from './dmApi';
import { deleteNote, deleteNoteMessage, restoreNote } from '../../logic/dm-journal';
import { clockNow } from '../../logic/dm-mode';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { Toast } from '../shared/Toast';
import { useUndoToast } from '../../hooks/useUndoToast';

interface UseNoteDeleteOptions {
  dm: DmApi;
  campaignId: string;
  journal: DmNote[];
  /** Dialog title, e.g. "Delete entry". */
  title: string;
  /** Text added to the confirmation after the shared wording. */
  extraMessage?: string;
  /** Called after the note is removed (before the Undo toast shows). */
  onDeleted?: (note: DmNote) => void;
  /** Called after Undo has put the note back. */
  onRestored?: (note: DmNote) => void;
}

/**
 * The journal Delete flow shared by the Journal and Library pages: a confirmation that names the entry and its
 * incoming links, then the delete itself and an Undo toast that puts the exact note back at its old position.
 * Render `dialog` and `toast` somewhere in the page.
 */
export function useNoteDelete({ dm, campaignId, journal, title, extraMessage, onDeleted, onRestored }: UseNoteDeleteOptions): {
  request: (note: DmNote) => void;
  dialog: ReactNode;
  toast: ReactNode;
} {
  const [deleting, setDeleting] = useState<DmNote | null>(null);
  const undoToast = useUndoToast();
  const dialog = deleting ? (
    <ConfirmDialog
      title={title}
      message={deleteNoteMessage(journal, deleting, extraMessage)}
      confirmLabel="Delete"
      onCancel={() => setDeleting(null)}
      onConfirm={() => {
        const removed = deleting;
        const index = journal.findIndex((n) => n.id === removed.id);
        dm.update((d) => deleteNote(d, campaignId, removed.id, clockNow()));
        setDeleting(null);
        onDeleted?.(removed);
        undoToast.show(`"${removed.title}" deleted`, removed, Math.max(index, 0), (item, at) => {
          dm.update((d) => restoreNote(d, campaignId, item as DmNote, clockNow(), at));
          onRestored?.(item as DmNote);
        });
      }}
    />
  ) : null;
  const toast = (
    <Toast
      message={undoToast.pending?.message ?? null}
      duration={5000}
      action={undoToast.pending ? { label: 'Undo', onAction: undoToast.undo } : undefined}
    />
  );
  return { request: setDeleting, dialog, toast };
}
