import { Shield } from 'lucide-react';
import type { DmCampaign } from '../../types/dm';
import type { DmApi } from './dmApi';
import { rulesOf } from '../../logic/dm-rules';
import {
  DMG_SESSION_ZERO_FIELDS,
  MAX_FIELD_VALUE,
  TASHA_SESSION_ZERO_FIELDS,
  sessionZeroOf,
  setSessionZeroField,
} from '../../logic/dm-session-zero';
import { clockNow } from '../../logic/dm-mode';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import styles from './dm.module.css';

/**
 * A private Session Zero / Game Expectations sheet (DMG 2024 pp.14-15 (sheet on p.14, "Using the Game Expectations Sheet" on p.15)). Local-only DM notes: never shown to
 * players, never put in a share code, and left out of a campaign export unless the DM ticks the include option
 * on that export.
 */
export function SessionZeroCard({ dm, campaign }: { dm: DmApi; campaign: DmCampaign }) {
  const sessionZero = sessionZeroOf(campaign);
  const rules = rulesOf(campaign);
  const fields = rules.sessionZeroTasha ? [...DMG_SESSION_ZERO_FIELDS, ...TASHA_SESSION_ZERO_FIELDS] : DMG_SESSION_ZERO_FIELDS;

  const setField = (key: string, value: string) => {
    dm.update((d) => setSessionZeroField(d, campaign.id, key, value, clockNow()));
  };

  return (
    <Card>
      <SectionHeader icon={Shield} title="Session Zero" />
      <p className={styles.muted}>
        Private notes only you can see. Never shown to players, never put in a share code, and left out of a
        campaign export unless you choose to include it when exporting.
      </p>
      <div className={styles.stack}>
        {fields.map((f) => (
          <label key={f.key} className={styles.field}>
            <span className={styles.fieldLabel}>{f.label}</span>
            {f.hint && <span className={styles.muted}>{f.hint}</span>}
            <textarea
              className={styles.textarea}
              value={sessionZero.fields[f.key] ?? ''}
              maxLength={MAX_FIELD_VALUE}
              onChange={(e) => setField(f.key, e.target.value)}
            />
          </label>
        ))}
      </div>
    </Card>
  );
}
