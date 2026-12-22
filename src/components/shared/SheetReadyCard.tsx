import { OrientationCard } from './OrientationCard';
import { DATA_BACKUP_HASH, DATA_BACKUP_LINK_TEXT, DATA_BACKUP_WHERE } from '../../logic/data-backup';

/** The one-time "Your sheet is ready" card shown after the creation wizard. The parent stores the dismissal. */
export function SheetReadyCard({ onDismiss }: { onDismiss: () => void }) {
  return (
    <OrientationCard
      id="sheet-ready-card"
      heading="Your sheet is ready"
      intro="Three places to know about. You can change anything on the sheet later."
      pointers={[
        {
          title: 'Quick tools',
          text: 'The dice button in the bar at the top: roll a check, take a short or long rest, undo your last change, and more.',
        },
        {
          title: 'To do',
          text: 'Open the Assistant to see what is left to pick or fill in. Its "N to do" count shows beside the Assistant button, and the list takes you to each place.',
        },
        {
          title: 'Settings and backup',
          text: `Your character is saved in this browser. To keep a copy or share it, go to ${DATA_BACKUP_WHERE}.`,
          link: {
            label: DATA_BACKUP_LINK_TEXT,
            onClick: () => {
              window.location.hash = DATA_BACKUP_HASH;
            },
          },
        },
      ]}
      onDismiss={onDismiss}
    />
  );
}
