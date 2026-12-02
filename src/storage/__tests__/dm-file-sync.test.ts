import { describe, it, expect, vi } from 'vitest';
import { createFileSync, isFileSyncSupported, type HandleStore, type StoredHandle, type SyncFileHandle } from '../dm-file-sync';

/** A pretend file: each write bumps lastModified. `external()` simulates another device writing it. */
function fakeFile(name = 'dm.json', permission: PermissionState = 'granted') {
  const f = {
    content: '',
    lastModified: 1000,
    writes: 0,
    permission,
    fail: false,
  };
  const handle: SyncFileHandle = {
    name,
    getFile: async () => ({ lastModified: f.lastModified, text: async () => f.content }),
    createWritable: async () => {
      if (f.fail) throw new Error('disk full');
      let buf = '';
      return {
        write: async (d: string) => {
          buf += d;
        },
        close: async () => {
          f.content = buf;
          f.lastModified += 10;
          f.writes++;
        },
      };
    },
    queryPermission: async () => f.permission,
    requestPermission: async () => {
      f.permission = 'granted';
      return 'granted';
    },
  };
  return { f, handle, external: (text: string) => ((f.content = text), (f.lastModified += 5)) };
}

function memStore(initial: StoredHandle | null = null): HandleStore & { value: StoredHandle | null } {
  const s = {
    value: initial,
    load: async () => s.value,
    save: async (h: StoredHandle) => {
      s.value = h;
    },
    clear: async () => {
      s.value = null;
    },
  };
  return s;
}

function setup(opts: { stored?: StoredHandle | null; permission?: PermissionState } = {}) {
  const file = fakeFile('dm.json', opts.permission ?? 'granted');
  const store = memStore(opts.stored === undefined ? null : opts.stored && { ...opts.stored, handle: file.handle });
  const timers: { fn: () => void; ms: number }[] = [];
  const win = { showSaveFilePicker: vi.fn(async () => file.handle) };
  const sync = createFileSync({
    win,
    store,
    now: () => 5,
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length - 1;
    },
    clearTimer: (t) => {
      timers[t as number] = { fn: () => {}, ms: -1 };
    },
  });
  const flush = async () => {
    const live = timers.splice(0).filter((t) => t.ms >= 0);
    live.forEach((t) => t.fn());
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  };
  return { ...file, store, sync, win, timers, flush };
}

describe('feature detection', () => {
  it('is supported only with showSaveFilePicker', () => {
    expect(isFileSyncSupported({ showSaveFilePicker: () => {} })).toBe(true);
    expect(isFileSyncSupported({})).toBe(false);
    expect(isFileSyncSupported(undefined)).toBe(false);
  });
  it('an unsupported browser stays inert', async () => {
    const sync = createFileSync({ win: {}, store: memStore(), now: () => 0 });
    await sync.init();
    sync.dataChanged(() => {
      throw new Error('must not build the JSON');
    });
    expect(sync.getState().status).toBe('unsupported');
    expect(await sync.choose('{}', 'x.json')).toBe(false);
  });
});

describe('file sync', () => {
  it('choosing a file writes at once and stores the handle', async () => {
    const t = setup();
    expect(await t.sync.choose('{"a":1}', 'dm.json')).toBe(true);
    expect(t.f.content).toBe('{"a":1}');
    expect(t.store.value?.lastModified).toBe(t.f.lastModified);
    expect(t.sync.getState()).toMatchObject({ status: 'ready', fileName: 'dm.json', lastWrittenAt: 5 });
  });
  it('a cancelled picker changes nothing', async () => {
    const t = setup();
    t.win.showSaveFilePicker.mockRejectedValueOnce(new Error('AbortError'));
    expect(await t.sync.choose('{}', 'dm.json')).toBe(false);
    expect(t.sync.getState().status).toBe('off');
  });
  it('writes after the debounce, once for a burst of changes, with the latest data', async () => {
    const t = setup();
    await t.sync.choose('v0', 'dm.json');
    const build = vi.fn(() => 'v2');
    t.sync.dataChanged(() => 'v1');
    t.sync.dataChanged(build);
    expect(t.f.writes).toBe(1);
    // The second change cancels the first timer: one live 5 s timer.
    expect(t.timers.filter((x) => x.ms === 5000)).toHaveLength(1);
    await t.flush();
    expect(t.f.content).toBe('v2');
    expect(t.f.writes).toBe(2);
    expect(build).toHaveBeenCalledTimes(1);
  });
  it('stops in conflict instead of overwriting a file changed elsewhere; overwrite is explicit', async () => {
    const t = setup();
    await t.sync.choose('mine', 'dm.json');
    t.external('theirs');
    t.sync.dataChanged(() => 'mine 2');
    await t.flush();
    expect(t.f.content).toBe('theirs');
    expect(t.sync.getState().status).toBe('conflict');
    // While in conflict, changes are not even queued.
    t.sync.dataChanged(() => 'mine 3');
    expect(t.timers.filter((x) => x.ms >= 0)).toHaveLength(0);
    expect(await t.sync.saveNow('mine 4')).toBe(false);
    expect(t.f.content).toBe('theirs');
    expect(await t.sync.overwrite('mine 5')).toBe(true);
    expect(t.f.content).toBe('mine 5');
    expect(t.sync.getState().status).toBe('ready');
  });
  it('loading the file and accepting its version resumes saving', async () => {
    const t = setup();
    await t.sync.choose('mine', 'dm.json');
    t.external('theirs');
    await t.sync.saveNow('x');
    expect(await t.sync.readFile()).toBe('theirs');
    await t.sync.acceptFileVersion();
    expect(t.sync.getState().status).toBe('ready');
    expect(await t.sync.saveNow('merged')).toBe(true);
    expect(t.f.content).toBe('merged');
  });
  it('after a reload, a stored file without permission waits for a click; reconnect allows writing', async () => {
    const t = setup({ stored: { handle: null as unknown as SyncFileHandle, lastModified: 1000, lastWrittenAt: 3 }, permission: 'prompt' });
    await t.sync.init();
    expect(t.sync.getState()).toMatchObject({ status: 'needs-permission', fileName: 'dm.json', lastWrittenAt: 3 });
    t.sync.dataChanged(() => 'x');
    expect(t.timers).toHaveLength(0);
    expect(await t.sync.reconnect()).toBe(true);
    expect(await t.sync.saveNow('after')).toBe(true);
    expect(t.f.content).toBe('after');
  });
  it('surfaces a write error and stays able to retry', async () => {
    const t = setup();
    await t.sync.choose('ok', 'dm.json');
    t.f.fail = true;
    expect(await t.sync.saveNow('x')).toBe(false);
    expect(t.sync.getState()).toMatchObject({ status: 'error' });
    expect(t.sync.getState().message).toMatch(/disk full/);
    t.f.fail = false;
    expect(await t.sync.saveNow('y')).toBe(true);
  });
  it('stop forgets the file and leaves it alone', async () => {
    const t = setup();
    await t.sync.choose('keep', 'dm.json');
    await t.sync.stop();
    expect(t.store.value).toBeNull();
    expect(t.sync.getState().status).toBe('off');
    t.sync.dataChanged(() => 'nope');
    expect(t.timers.filter((x) => x.ms >= 0)).toHaveLength(0);
    expect(t.f.content).toBe('keep');
  });
  it('notifies subscribers', async () => {
    const t = setup();
    const fn = vi.fn();
    const off = t.sync.subscribe(fn);
    await t.sync.choose('a', 'dm.json');
    expect(fn).toHaveBeenCalled();
    off();
  });
});
