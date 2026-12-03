import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { requestPersistentStorage, resetPersistAttemptForTests } from '../persist-storage';

/** UX report P4: ask the browser to keep storage, once per page load, never throw. */
function setStorage(value: unknown) {
  Object.defineProperty(navigator, 'storage', { value, configurable: true });
}

describe('requestPersistentStorage', () => {
  beforeEach(() => resetPersistAttemptForTests());
  afterEach(() => {
    setStorage(undefined);
    vi.restoreAllMocks();
  });

  it('reports unsupported when the Storage API is missing', async () => {
    setStorage(undefined);
    expect(await requestPersistentStorage()).toBe('unsupported');
  });

  it('asks once and reports granted', async () => {
    const persist = vi.fn().mockResolvedValue(true);
    setStorage({ persisted: vi.fn().mockResolvedValue(false), persist });
    expect(await requestPersistentStorage()).toBe('granted');
    expect(await requestPersistentStorage()).toBe('already');
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('does not ask again when storage is already persistent', async () => {
    const persist = vi.fn();
    setStorage({ persisted: vi.fn().mockResolvedValue(true), persist });
    expect(await requestPersistentStorage()).toBe('already');
    expect(persist).not.toHaveBeenCalled();
  });

  it('treats a denial or a throw as non-fatal', async () => {
    setStorage({ persisted: vi.fn().mockResolvedValue(false), persist: vi.fn().mockResolvedValue(false) });
    expect(await requestPersistentStorage()).toBe('denied');
    resetPersistAttemptForTests();
    setStorage({ persisted: vi.fn().mockRejectedValue(new Error('boom')), persist: vi.fn() });
    expect(await requestPersistentStorage()).toBe('denied');
  });
});
