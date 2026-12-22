import { formatHash } from './hash-route';

/**
 * Data & Backup is the single place to save, restore and share a character. Every pointer to it (Quick tools,
 * the Assistant's backup note, the save-failed banner, Settings) uses these words and this link, so the app
 * names it one way.
 */
export const DATA_BACKUP_TITLE = 'Data & Backup';
/** The fix anchor on the Data & Backup card (`#settings//data-backup`). */
export const DATA_BACKUP_ANCHOR = 'data-backup';
/** Hash link that opens Settings at the Data & Backup card. */
export const DATA_BACKUP_HASH = formatHash('settings', null, DATA_BACKUP_ANCHOR);
/** The label of every link or button that opens it. */
export const DATA_BACKUP_LINK_TEXT = `Open ${DATA_BACKUP_TITLE}`;
/** How a sentence names its location. */
export const DATA_BACKUP_WHERE = `Settings, ${DATA_BACKUP_TITLE}`;
