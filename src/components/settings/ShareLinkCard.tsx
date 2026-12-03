import { Link as LinkIcon } from 'lucide-react';
import type { Character } from '../../types/character';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { ShareLinkPanel } from '../shared/ShareLinkPanel';

export interface ShareLinkCardProps {
  /** The active character to share. */
  character: Character;
}

/**
 * The Settings "Share (read-only link)" card (Stage B5, reworked for UX report P21).
 *
 * The controls live in `ShareLinkPanel`, which the Actions sheet uses too, so a player can share
 * without opening Settings. The link embeds the whole character in its URL hash (no backend); a
 * recipient opening it sees the strictly read-only SharedCharacterViewer, with the date of the snapshot.
 * Nothing is written to the recipient's own characters.
 */
export function ShareLinkCard({ character }: ShareLinkCardProps) {
  return (
    <Card>
      <SectionHeader icon={LinkIcon} title="Share (read-only link)" />
      <ShareLinkPanel character={character} />
    </Card>
  );
}
