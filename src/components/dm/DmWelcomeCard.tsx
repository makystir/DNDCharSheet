import { OrientationCard } from '../shared/OrientationCard';

export interface DmWelcomeCardProps {
  onOpenCampaign: () => void;
  onOpenSettings: () => void;
  onDismiss: () => void;
}

/** The one-time "Welcome to the DM side" card. The parent stores the dismissal per device. */
export function DmWelcomeCard({ onOpenCampaign, onOpenSettings, onDismiss }: DmWelcomeCardProps) {
  return (
    <OrientationCard
      id="dm-welcome-card"
      heading="Welcome to the DM side"
      intro="Three places to know about. Your player sheets are still one click away, and you can leave DM mode in Settings."
      pointers={[
        {
          title: 'Start with a campaign',
          text: 'The Campaign page is where you name a campaign and add your party. Most other pages work on the campaign that is open.',
          link: { label: 'Open Campaign', onClick: onOpenCampaign },
        },
        {
          title: 'Find your way',
          text: 'The menu groups pages as Prep, Run, Look up and Manage. Press Ctrl or Cmd + K to search for any page or entry.',
        },
        {
          title: 'Settings and backup',
          text: 'Your campaigns are saved in this browser. Export a backup file from DM Settings.',
          link: { label: 'Open DM Settings', onClick: onOpenSettings },
        },
      ]}
      onDismiss={onDismiss}
    />
  );
}
