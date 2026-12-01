import { useMemo, useState } from 'react';
import { NPC_TEMPLATE_LIST } from '../../data/npc-templates';
import { builtInMonsters } from '../../logic/dm-library';
import { describeSuggestion, savedTemplateId, statBlockTooltip, suggestStatBlockForNote, type StatBlockSuggestion } from '../../logic/npc-stat-blocks';
import type { DmNote } from '../../types/dm';
import { ContentTooltip } from '../shared/ContentTooltip';
import { MonsterStatBlock } from './MonsterStatBlock';
import styles from './dm.module.css';
import gen from './generators.module.css';

const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));

interface NpcStatBlockRowProps {
  /** What the app suggests for this NPC. */
  suggestion: StatBlockSuggestion;
  /** The chosen template id, or '' for no stat block. */
  value: string;
  onChange: (templateId: string) => void;
  /** Visible label of the select, e.g. "Use as a stat block". */
  label?: string;
  /** Replaces the basis line (for example when the block is already saved on the note). */
  note?: string;
  /** Opens the Library page on this block. Left out where there is no route to the Library. */
  onOpenLibrary?: (key: string) => void;
}

/**
 * The stat block of a generated NPC: its printed name and numbers (read straight from the Library
 * entry, nothing computed), why it was suggested, a select to pick another Monster Manual block,
 * and the full block on demand. Monster Manual 2024 Appendix B; DMG 2024 "Nonplayer Characters".
 */
export function NpcStatBlockRow({ suggestion, value, onChange, label = 'Use as a stat block', note, onOpenLibrary }: NpcStatBlockRowProps) {
  const [open, setOpen] = useState(false);
  const monsters = useMemo(() => builtInMonsters(), []);
  const monster = monsters.find((m) => m.key === `npc:${value}`);
  const isSuggested = value === suggestion.templateId;
  return (
    <section className={gen.statRow} aria-label="Stat block">
      {monster ? (
        <div>
          <strong>Stat block.</strong>{' '}
          <ContentTooltip content={statBlockTooltip(monster)} ariaLabel={`About the ${monster.name} stat block`}>
            {monster.name}
          </ContentTooltip>{' '}
          ({monster.source}). CR {monster.cr ?? '?'}, AC {monster.ac ?? '?'}, HP {monster.hpAverage ?? '?'}
          {monster.initiativeMod !== null ? `, Initiative ${signed(monster.initiativeMod)}` : ''}.
        </div>
      ) : (
        <div>
          <strong>Stat block.</strong> None. This NPC has no combat stats.
        </div>
      )}
      <span className={styles.muted}>{note ?? (isSuggested ? describeSuggestion(suggestion) : 'Picked by you instead of the suggestion.')}</span>
      <div className={styles.row}>
        <label className={styles.field} style={{ flex: '0 1 320px' }}>
          <span className={styles.fieldLabel}>{label}</span>
          <select className={styles.input} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">No stat block</option>
            {NPC_TEMPLATE_LIST.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (CR {t.stats.cr ?? '?'})
              </option>
            ))}
          </select>
        </label>
        {monster && (
          <button type="button" className={styles.btn} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? 'Hide full stat block' : 'Full stat block'}
          </button>
        )}
        {monster && onOpenLibrary && (
          <button type="button" className={styles.btn} onClick={() => onOpenLibrary(monster.key)}>
            Open in Library
          </button>
        )}
      </div>
      {monster && open && <MonsterStatBlock monster={monster} />}
    </section>
  );
}


/**
 * The stat block section of an NPC journal entry. An entry saved before stat blocks were
 * generated shows the suggestion read from its first line and an Attach button; attaching only
 * stores the Library key (the text is not rewritten).
 */
export function JournalNpcStatBlock({ note, onAttach }: { note: DmNote; onAttach: (key: string) => void }) {
  const saved = savedTemplateId(note);
  const suggestion = suggestStatBlockForNote(note);
  const [pick, setPick] = useState<string>(suggestion.templateId);
  if (saved) {
    return (
      <NpcStatBlockRow
        suggestion={suggestion}
        value={saved}
        label="Change stat block"
        note="Saved with this entry. It is used when you add this NPC to an encounter."
        onChange={(id) => onAttach(id ? `npc:${id}` : '')}
      />
    );
  }
  return (
    <div className={styles.stack}>
      <strong>No stat block yet.</strong>
      <NpcStatBlockRow suggestion={suggestion} value={pick} onChange={setPick} />
      <div className={styles.row}>
        <button type="button" className={styles.btn} disabled={pick === ''} onClick={() => onAttach(`npc:${pick}`)}>
          Attach stat block
        </button>
      </div>
    </div>
  );
}