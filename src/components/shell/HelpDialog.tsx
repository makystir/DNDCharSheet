import { useState } from 'react';
import { resetOrientationTips } from '../../logic/orientation';
import { HELP_GLOSSARY, HELP_TOPICS, USER_GUIDE_URL } from '../../logic/help-topics';
import { Button } from '../shared/Button';
import { SheetDialog } from './SheetDialog';
import styles from './HelpDialog.module.css';
export interface HelpDialogProps {
  onClose: () => void;
  /** Called after the welcome tips are reset, so the shell can show the tips card now. */
  onShowWelcomeTips?: () => void;
}
/**
 * The "Start here" Help page: five short topics, the glossary of the app's own words, a switch that brings the
 * welcome tips back, and a link to the full user guide. It is a full sheet rather than a route so it opens from
 * anywhere, including the Welcome screen where no page or character exists yet. Nothing here changes saved data.
 */
export function HelpDialog({ onClose, onShowWelcomeTips }: HelpDialogProps) {
  const [tipsShown, setTipsShown] = useState(false);
  return (
    <SheetDialog title="Start here" onClose={onClose}>
      <p className={styles.intro}>Short answers for using this sheet. Open a topic to read it.</p>
      <div className={styles.topics}>
        {HELP_TOPICS.map((topic, index) => (
          <details key={topic.id} className={styles.topic} open={index === 0}>
            <summary className={styles.summary}>{topic.title}</summary>
            {topic.body.map((paragraph) => (
              <p key={paragraph} className={styles.text}>
                {paragraph}
              </p>
            ))}
          </details>
        ))}
      </div>
      <section aria-labelledby="help-glossary-heading" className={styles.section}>
        <h3 id="help-glossary-heading" className={styles.heading}>
          Words used in the app
        </h3>
        <dl className={styles.glossary}>
          {HELP_GLOSSARY.map((entry) => (
            <div key={entry.term} className={styles.glossaryRow}>
              <dt className={styles.term}>{entry.term}</dt>
              <dd className={styles.meaning}>{entry.meaning}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="help-tips-heading" className={styles.section}>
        <h3 id="help-tips-heading" className={styles.heading}>
          Welcome tips
        </h3>
        <p className={styles.text}>Bring back the tip cards you closed with Got it.</p>
        <Button
          onClick={() => {
            resetOrientationTips();
            setTipsShown(true);
            onShowWelcomeTips?.();
          }}
        >
          Show the welcome tips again
        </Button>
        <p className={styles.text} role="status">
          {tipsShown ? 'The tips are back. They show on the Character page and in Dungeon Master mode.' : ''}
        </p>
      </section>
      <section aria-labelledby="help-guide-heading" className={styles.section}>
        <h3 id="help-guide-heading" className={styles.heading}>
          Full user guide
        </h3>
        <p className={styles.text}>Every page and feature, in detail. It opens in a new tab and needs a connection.</p>
        <a className={styles.link} href={USER_GUIDE_URL} target="_blank" rel="noopener noreferrer">
          Open the full user guide
        </a>
      </section>
      <div className={styles.footer}>
        <Button onClick={onClose}>Close</Button>
      </div>
    </SheetDialog>
  );
}

