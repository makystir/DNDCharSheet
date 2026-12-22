import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DataBackupCard } from '../DataBackupCard';
import { createCharacter } from '../../../storage/character-store';
import { parseHash } from '../../../logic/hash-route';
import {
  DATA_BACKUP_ANCHOR,
  DATA_BACKUP_HASH,
  DATA_BACKUP_LINK_TEXT,
  DATA_BACKUP_TITLE,
  DATA_BACKUP_WHERE,
} from '../../../logic/data-backup';

/** Data & Backup is the single place; every pointer uses one name, one link text and one hash. */
describe('Data & Backup single place', () => {
  it('uses one name, one link text and one location phrase', () => {
    expect(DATA_BACKUP_TITLE).toBe('Data & Backup');
    expect(DATA_BACKUP_LINK_TEXT).toBe('Open Data & Backup');
    expect(DATA_BACKUP_WHERE).toBe('Settings, Data & Backup');
  });

  it('links to the Settings page and the data-backup anchor, and that hash parses back', () => {
    expect(DATA_BACKUP_HASH).toBe('#settings//data-backup');
    expect(parseHash(DATA_BACKUP_HASH)).toEqual({ page: 'settings', subTab: null, anchor: DATA_BACKUP_ANCHOR });
  });

  it('the card carries that anchor and the same title', () => {
    const { container } = render(
      <DataBackupCard character={createCharacter('Anchor')} onImport={async () => []} onRestored={() => undefined} />,
    );
    expect(container.querySelector(`#fix-${DATA_BACKUP_ANCHOR}`)).not.toBeNull();
    expect(screen.getByRole('heading', { name: DATA_BACKUP_TITLE })).toBeInTheDocument();
  });
});