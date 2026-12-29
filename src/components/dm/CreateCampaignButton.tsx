import type { DmApi } from './dmApi';
import { createCampaign } from '../../logic/dm-campaign';
import styles from './dm.module.css';

interface CreateCampaignButtonProps {
  dm: DmApi;
  onNotify: (text: string) => void;
  /** Overrides the button style (Play uses its own classes elsewhere, but this button keeps the DM primary style). */
  className?: string;
}

/**
 * C2: a one-tap "Create campaign" for the DM pages that need a campaign. It creates one with the default name
 * ("New campaign", renameable on the Campaign page) and stays on the page, which then shows its content.
 */
export function CreateCampaignButton({ dm, onNotify, className }: CreateCampaignButtonProps) {
  return (
    <button
      type="button"
      className={className ?? styles.btnPrimary}
      onClick={() => {
        dm.update((d) => createCampaign(d, { id: crypto.randomUUID(), name: '', now: Date.now() }));
        onNotify('Campaign created. You can rename it on the Campaign page.');
      }}
    >
      Create campaign
    </button>
  );
}
