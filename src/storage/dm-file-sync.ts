/**
 * Optional file sync for DM data through the File System Access API (Chromium browsers only; feature-detected).
 * The DM picks a file once (for example in a folder their cloud drive syncs); after that, every change is written
 * to it, debounced, and "Save now" writes at once. There is no server: the file is the only shared thing.
 *
 * Safety rules:
 * - Write-only: the app never reads the file on its own. "Load from the file" goes through the normal import, which
 *   asks first and downloads a backup.
 * - Never overwrite a file someone else changed: before each write the file's last-modified time is compared with
 *   the one recorded after this browser's own last write. If it differs (another device or program wrote it), sync
 *   stops in a "conflict" state until the DM chooses to overwrite, load the file, or stop.
 * - Permission is per session in most browsers: after a reload the stored handle needs the DM's click to reconnect.
 * Browsers without the API see none of this; the normal Export and Import stay as they are.
 */

/** The parts of the File System Access API used here (not all are in TypeScript's DOM library). */
export interface SyncFileHandle {
  name: string;
  getFile(): Promise<{ lastModified: number; text(): Promise<string> }>;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  queryPermission?(opts: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(opts: { mode: 'readwrite' }): Promise<PermissionState>;
}

interface PickerWindow {
  showSaveFilePicker?: (opts: {
    suggestedName?: string;
    types?: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<SyncFileHandle>;
}

/** True when this browser can save to a chosen file (Chromium desktop browsers). */
export function isFileSyncSupported(win: unknown = typeof window === 'undefined' ? undefined : window): boolean {
  return typeof (win as PickerWindow | undefined)?.showSaveFilePicker === 'function';
}

export interface StoredHandle {
  handle: SyncFileHandle;
  /** The file's last-modified time right after this browser's last write, or null before the first write. */
  lastModified: number | null;
  /** Real time of this browser's last write. */
  lastWrittenAt: number | null;
}

/** Where the chosen file handle is kept between visits (IndexedDB can hold a handle; localStorage cannot). */
export interface HandleStore {
  load(): Promise<StoredHandle | null>;
  save(h: StoredHandle): Promise<void>;
  clear(): Promise<void>;
}

export type FileSyncStatus = 'unsupported' | 'off' | 'needs-permission' | 'ready' | 'writing' | 'conflict' | 'error';

export interface FileSyncState {
  status: FileSyncStatus;
  fileName: string | null;
  lastWrittenAt: number | null;
  /** The last problem, in plain words. */
  message: string | null;
}

export interface FileSyncDeps {
  win: unknown;
  store: HandleStore;
  now: () => number;
  delayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

export const FILE_SYNC_DELAY_MS = 5000;

export function createFileSync(deps: FileSyncDeps) {
  const delay = deps.delayMs ?? FILE_SYNC_DELAY_MS;
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const supported = isFileSyncSupported(deps.win);
  let state: FileSyncState = { status: supported ? 'off' : 'unsupported', fileName: null, lastWrittenAt: null, message: null };
  let stored: StoredHandle | null = null;
  let timer: unknown = null;
  let pending: (() => string) | null = null;
  const listeners = new Set<() => void>();

  const set = (patch: Partial<FileSyncState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  const cancelTimer = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  async function permitted(request: boolean): Promise<boolean> {
    const h = stored?.handle;
    if (!h) return false;
    if (!h.queryPermission) return true;
    if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
    if (!request || !h.requestPermission) return false;
    return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
  }

  /** Write now, unless the file changed since our own last write (then stop in conflict). `force` skips that check. */
  async function write(json: string, force = false): Promise<boolean> {
    if (!stored) return false;
    cancelTimer();
    pending = null;
    try {
      if (!force && stored.lastModified !== null) {
        const current = (await stored.handle.getFile()).lastModified;
        if (current !== stored.lastModified) {
          set({ status: 'conflict', message: 'The file was changed by another device or program since this browser last saved it.' });
          return false;
        }
      }
      set({ status: 'writing' });
      const w = await stored.handle.createWritable();
      await w.write(json);
      await w.close();
      const lastModified = (await stored.handle.getFile()).lastModified;
      stored = { ...stored, lastModified, lastWrittenAt: deps.now() };
      await deps.store.save(stored);
      set({ status: 'ready', lastWrittenAt: stored.lastWrittenAt, message: null });
      return true;
    } catch (e) {
      set({ status: 'error', message: e instanceof Error && e.message ? `Could not save to the file: ${e.message}` : 'Could not save to the file.' });
      return false;
    }
  }

  return {
    getState: (): FileSyncState => state,
    subscribe(fn: () => void): () => void {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** On start: find a stored file and check whether this session may still write to it (no prompt). */
    async init(): Promise<void> {
      if (!supported) return;
      try {
        stored = await deps.store.load();
      } catch {
        stored = null;
      }
      if (!stored) return;
      set({ fileName: stored.handle.name, lastWrittenAt: stored.lastWrittenAt });
      try {
        set({ status: (await permitted(false)) ? 'ready' : 'needs-permission' });
      } catch {
        set({ status: 'needs-permission' });
      }
    },
    /** Ask for a file (the browser's own Save dialog confirms replacing an existing file) and write to it. */
    async choose(json: string, suggestedName: string): Promise<boolean> {
      const picker = (deps.win as PickerWindow).showSaveFilePicker;
      if (!picker) return false;
      let handle: SyncFileHandle;
      try {
        handle = await picker({ suggestedName, types: [{ description: 'DM data', accept: { 'application/json': ['.json'] } }] });
      } catch {
        return false; // The DM cancelled the dialog.
      }
      stored = { handle, lastModified: null, lastWrittenAt: null };
      set({ fileName: handle.name, lastWrittenAt: null, message: null });
      return write(json, true);
    },
    /** After a reload: the DM's click grants write access again. */
    async reconnect(): Promise<boolean> {
      try {
        const ok = await permitted(true);
        set({ status: ok ? 'ready' : 'needs-permission', message: ok ? null : 'The browser did not allow writing to the file.' });
        return ok;
      } catch {
        set({ status: 'needs-permission' });
        return false;
      }
    },
    /** Called after every change to the DM data; writes after a quiet spell. The JSON is built only when written. */
    dataChanged(json: () => string): void {
      if (state.status !== 'ready' && state.status !== 'writing' && state.status !== 'error') return;
      pending = json;
      cancelTimer();
      timer = setTimer(() => {
        timer = null;
        const p = pending;
        if (p) void write(p());
      }, delay);
    },
    saveNow(json: string): Promise<boolean> {
      return write(json);
    },
    /** Conflict resolved by the DM choosing to replace the file with this browser's data. */
    overwrite(json: string): Promise<boolean> {
      return write(json, true);
    },
    /** Read the file (for "Load from the file", which then goes through the normal import). */
    async readFile(): Promise<string | null> {
      if (!stored) return null;
      try {
        if (!(await permitted(true))) return null;
        return await (await stored.handle.getFile()).text();
      } catch {
        set({ status: 'error', message: 'Could not read the file.' });
        return null;
      }
    },
    /** After loading the file's data, take its current version as the one this browser has seen. */
    async acceptFileVersion(): Promise<void> {
      if (!stored) return;
      try {
        stored = { ...stored, lastModified: (await stored.handle.getFile()).lastModified };
        await deps.store.save(stored);
        set({ status: 'ready', message: null });
      } catch {
        set({ status: 'error', message: 'Could not read the file.' });
      }
    },
    /** Stop syncing and forget the file (the file itself is left alone). */
    async stop(): Promise<void> {
      cancelTimer();
      pending = null;
      stored = null;
      try {
        await deps.store.clear();
      } catch {
        // Nothing stored, or IndexedDB unavailable: either way nothing is kept.
      }
      set({ status: supported ? 'off' : 'unsupported', fileName: null, lastWrittenAt: null, message: null });
    },
  };
}

export type FileSync = ReturnType<typeof createFileSync>;

// ------------------------------------------------------------------ IndexedDB handle store

const DB_NAME = 'dnd-dm-file-sync';
const STORE = 'handles';
const KEY = 'dm';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open the file sync store.'));
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('File sync store error.'));
        };
      }),
  );
}

export const idbHandleStore: HandleStore = {
  async load() {
    const v = (await run('readonly', (s) => s.get(KEY))) as StoredHandle | undefined;
    return v && typeof v === 'object' && v.handle ? v : null;
  },
  async save(h) {
    await run('readwrite', (s) => s.put(h, KEY));
  },
  async clear() {
    await run('readwrite', (s) => s.delete(KEY));
  },
};

let shared: FileSync | null = null;
/** The app-wide file sync (created on first use). */
export function dmFileSync(): FileSync {
  shared ??= createFileSync({ win: typeof window === 'undefined' ? undefined : window, store: idbHandleStore, now: () => Date.now() });
  return shared;
}
