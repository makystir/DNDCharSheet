// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { getItem, setItem, removeItem, onStorageError } from '../local-storage';

describe('local-storage adapter', () => {
  it('writes, reads and removes a value', () => {
    expect(setItem('k', 'v')).toEqual({ ok: true });
    expect(getItem('k')).toBe('v');
    removeItem('k');
    expect(getItem('k')).toBeNull();
  });

  it('returns null for a missing key', () => {
    expect(getItem('missing')).toBeNull();
  });

  it('getItem returns null when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(getItem('k')).toBeNull();
  });

  it('removeItem swallows errors when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => removeItem('k')).not.toThrow();
  });

  it('reports quota-exceeded, logs, and notifies listeners', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const listener = vi.fn();
    const off = onStorageError(listener);
    expect(setItem('big', 'x')).toEqual({ ok: false, reason: 'quota-exceeded' });
    expect(listener).toHaveBeenCalledWith('quota-exceeded');
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('"big"'));
    off();
  });

  it('reports unavailable for any other write failure', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('private mode');
    });
    const listener = vi.fn();
    const off = onStorageError(listener);
    expect(setItem('k', 'v')).toEqual({ ok: false, reason: 'unavailable' });
    expect(listener).toHaveBeenCalledWith('unavailable');
    off();
  });

  it('unsubscribed listeners are no longer notified', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('private mode');
    });
    const listener = vi.fn();
    onStorageError(listener)();
    setItem('k', 'v');
    expect(listener).not.toHaveBeenCalled();
  });
});
