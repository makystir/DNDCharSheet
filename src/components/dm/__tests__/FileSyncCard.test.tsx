import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FileSyncCard } from '../FileSyncCard';
import { createFileSync, type SyncFileHandle } from '../../../storage/dm-file-sync';
import { emptyDmData } from '../../../logic/dm-campaign';
import type { DmApi } from '../dmApi';

function fake() {
  const f = { content: '', lastModified: 1 };
  const handle: SyncFileHandle = {
    name: 'campaigns.json',
    getFile: async () => ({ lastModified: f.lastModified, text: async () => f.content }),
    createWritable: async () => ({
      write: async (d: string) => {
        f.content = d;
      },
      close: async () => {
        f.lastModified++;
      },
    }),
  };
  const store = { load: async () => null, save: async () => {}, clear: async () => {} };
  const sync = createFileSync({ win: { showSaveFilePicker: async () => handle }, store, now: () => 1 });
  return { f, sync };
}

const dm = { data: emptyDmData() } as unknown as DmApi;

describe('FileSyncCard', () => {
  it('chooses a file, saves, and on a conflict asks before replacing or loads through the import', async () => {
    const { f, sync } = fake();
    const onLoad = vi.fn();
    render(<FileSyncCard dm={dm} onNotify={() => {}} onLoad={onLoad} sync={sync} />);
    expect(screen.getByTestId('file-sync-status')).toHaveTextContent('Off.');
    fireEvent.click(screen.getByRole('button', { name: 'Choose a file' }));
    await waitFor(() => expect(screen.getByTestId('file-sync-status')).toHaveTextContent('campaigns.json: On.'));
    expect(JSON.parse(f.content).v).toBe(1);

    f.content = '{"other":true}';
    f.lastModified += 100;
    fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
    await waitFor(() => expect(screen.getByTestId('file-sync-status')).toHaveTextContent('Paused: the file was changed somewhere else.'));
    expect(f.content).toBe('{"other":true}');

    fireEvent.click(screen.getByRole('button', { name: 'Load from the file' }));
    await waitFor(() => expect(onLoad).toHaveBeenCalledWith('{"other":true}'));

    fireEvent.click(screen.getByRole('button', { name: "Replace the file with this browser's data" }));
    expect(screen.getByRole('dialog', { name: 'Replace the file' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Replace the file' }));
    await waitFor(() => expect(JSON.parse(f.content).v).toBe(1));
  });
});
