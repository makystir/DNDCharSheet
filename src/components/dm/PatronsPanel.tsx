/**
 * Reference page "Group patrons" tab (shown only with the Group patrons optional rule on).
 * Tasha's 2020 (5e, 2014 rules) ch.2 "Group Patrons": data in src/data/tasha-patrons.ts.
 */
import { useState } from 'react';
import { Card } from '../shared/Card';
import type { DmApi } from './dmApi';
import { EntryActions } from './ReferenceParts';
import { ASSIGNMENTS_TEXT, GROUP_ASSISTANCE, GROUP_PATRONS, patronText } from '../../data/tasha-patrons';
import { createDefaultRng, type RNG } from '../../logic/random';
import styles from './dm.module.css';

interface Props {
  dm: DmApi;
  onNotify: (text: string) => void;
  rng?: RNG;
}

export function PatronsPanel({ dm, onNotify, rng }: Props) {
  const [rolled, setRolled] = useState<Record<string, number>>({});
  return (
    <div>
      <p className={styles.muted}>
        A group patron binds the party together in service to a greater purpose. Each patron's perks, contacts and roles are in
        the book; the introduction and the Quests table are quoted here.
      </p>
      <Card>
        <h2 className={styles.pageTitle}>Group assistance</h2>
        <p>{GROUP_ASSISTANCE}</p>
        <h2 className={styles.pageTitle}>Assignments</h2>
        <p>{ASSIGNMENTS_TEXT}</p>
      </Card>
      {GROUP_PATRONS.map((p) => {
        const r = rolled[p.id];
        return (
          <Card key={p.id}>
            <h2 className={styles.pageTitle}>{p.name}</h2>
            {p.intro.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
            <ol aria-label={`${p.name} quests`}>
              {p.quests.map((x, i) => (
                <li key={x.title} aria-current={r === i + 1 ? 'true' : undefined}>
                  <strong>{x.title}.</strong> {x.text}
                </li>
              ))}
            </ol>
            <div className={styles.row}>
              <button
                type="button"
                className={styles.btn}
                onClick={() => setRolled((m) => ({ ...m, [p.id]: Math.min(6, Math.floor((rng ?? createDefaultRng())() * 6) + 1) }))}
                aria-label={`Roll a ${p.name} quest`}
              >
                Roll a quest (1d6)
              </button>
              {r !== undefined && (
                <span data-testid={`patron-roll-${p.id}`}>
                  {r}: {p.quests[r - 1].title}
                </span>
              )}
            </div>
            <EntryActions dm={dm} onNotify={onNotify} name={p.name} text={patronText(p)} />
          </Card>
        );
      })}
    </div>
  );
}
