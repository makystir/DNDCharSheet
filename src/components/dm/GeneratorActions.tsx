/**
 * Buttons shared by the Generators page: "Add to session note" (any result) and "Add to encounter" (an NPC or a
 * shop or tavern owner). Both reuse the journal and encounter logic the rest of the DM workspace already uses
 * (`appendToLatestSession`, and the Add combatants dialog's NPC conversion via `addNpcToEncounter`).
 */
import { useState } from 'react';
import type { DmData } from '../../types/dm';
import type { DmApi } from './dmApi';
import { activeCampaign } from '../../logic/dm-campaign';
import { appendToLatestSession } from '../../logic/dm-journal';
import { addNpcToEncounter } from '../../logic/dm-npc-encounter';
import { clockNow } from '../../logic/dm-mode';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import styles from './dm.module.css';

interface AddToSessionNoteProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  /** The text to append, for example the same text "Copy text" copies. */
  text: string;
}

/** Appends a result to the latest session note (a new session note when there is none), without saving a journal entry of its own. */
export function AddToSessionNoteButton({ dm, onNotify, text }: AddToSessionNoteProps) {
  const campaign = activeCampaign(dm.data);
  // The text last added, so the same result is not added twice by a double click. A changed result can be added again.
  const [addedText, setAddedText] = useState<string | null>(null);
  const added = addedText === text;
  const add = () => {
    if (!campaign || added) return;
    const result = appendToLatestSession(dm.data, campaign.id, text, crypto.randomUUID(), clockNow());
    dm.replace(result.data);
    setAddedText(text);
    onNotify(`Added to ${result.created ? 'the new session note' : 'session note'} "${result.title}".`);
  };
  return (
    <button type="button" className={styles.btn} onClick={add} disabled={!campaign || added}>
      {added ? 'Added to session note' : 'Add to session note'}
    </button>
  );
}

/** What `prepare` returns: the data with the NPC's journal note saved, and that note. */
export interface PreparedNpcNote {
  data: DmData;
  note: { id: string; title: string };
  /** True when the note was saved just now (so the message can say so). */
  savedNow: boolean;
  /** Called once the NPC is in the encounter, to record that the note is saved. */
  onSaved: () => void;
}

interface AddToEncounterProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  /** The NPC's name, for the prompts. */
  npcName: string;
  /** The Library key of the chosen stat block (for example npc:guard), or undefined when none is picked. */
  statBlockKey: string | undefined;
  /** Saves the NPC's journal note in `data` (or finds it when it is already saved). Pure: nothing is stored until the add succeeds. */
  prepare: (data: DmData, now: number) => PreparedNpcNote;
  label?: string;
}

/**
 * Saves the NPC to the journal when it is not saved yet, then adds it to the open encounter with the chosen stat
 * block. With no open encounter (none, or it has finished) it offers to create one. Nothing is saved when the add fails.
 */
export function AddToEncounterButton({ dm, onNotify, npcName, statBlockKey, prepare, label = 'Add to encounter' }: AddToEncounterProps) {
  const campaign = activeCampaign(dm.data);
  const [asking, setAsking] = useState(false);

  const attempt = (createIfNone: boolean) => {
    const now = clockNow();
    const prepared = prepare(dm.data, now);
    const result = addNpcToEncounter(
      prepared.data,
      prepared.note,
      statBlockKey,
      { combatant: crypto.randomUUID(), encounter: crypto.randomUUID() },
      now,
      createIfNone,
    );
    if (result.ok) {
      dm.replace(result.data);
      prepared.onSaved();
      const where = result.encounterCreated ? `the new encounter "${result.encounterName}"` : `"${result.encounterName}"`;
      onNotify(`${prepared.note.title}${prepared.savedNow ? ' saved to the journal and' : ''} added to ${where}.`);
    } else if (result.reason === 'no-encounter') {
      setAsking(true);
    } else {
      onNotify(result.error);
    }
  };

  const noStatBlock = !statBlockKey;
  return (
    <>
      <button
        type="button"
        className={styles.btn}
        onClick={() => attempt(false)}
        disabled={!campaign || noStatBlock}
        title={noStatBlock ? 'Pick a stat block first' : undefined}
      >
        {label}
      </button>
      {campaign && noStatBlock && <span className={styles.muted}>Pick a stat block to add this NPC to an encounter.</span>}
      {asking && (
        <ConfirmDialog
          title="No open encounter"
          message={`There is no open encounter. Create a new one and add ${npcName} to it?`}
          confirmLabel="Create and add"
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            attempt(true);
          }}
        />
      )}
    </>
  );
}
