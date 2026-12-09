// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerServiceWorker } from '../sw-register';
import type { SWUpdateState } from '../sw/types';

type Listener = () => void;

/** A minimal EventTarget-like fake with a firing helper. */
function fakeTarget() {
  const handlers = new Map<string, Listener[]>();
  return {
    addEventListener: (name: string, fn: Listener) => {
      handlers.set(name, [...(handlers.get(name) ?? []), fn]);
    },
    fire: (name: string) => (handlers.get(name) ?? []).forEach((fn) => fn()),
  };
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

let sw: ReturnType<typeof fakeTarget> & {
  controller: object | null;
  register: ReturnType<typeof vi.fn>;
};

beforeEach(() => {
  sw = Object.assign(fakeTarget(), { controller: {}, register: vi.fn() });
  vi.stubGlobal('navigator', { ...navigator, serviceWorker: sw });
});

describe('registerServiceWorker', () => {
  it('notifies a new subscriber with the initial state and stops after unsubscribe', () => {
    const api = registerServiceWorker('/app/');
    const seen: SWUpdateState[] = [];
    const off = api.subscribe((s) => seen.push(s));
    expect(seen).toEqual([{ updateAvailable: false, applying: false, error: null }]);
    off();
    api.dismiss();
    expect(seen).toHaveLength(1);
  });

  it('dismiss clears updateAvailable', () => {
    const api = registerServiceWorker('/app/');
    const seen: SWUpdateState[] = [];
    api.subscribe((s) => seen.push(s));
    api.dismiss();
    expect(seen.at(-1)?.updateAvailable).toBe(false);
  });

  it('registers sw.js under the base URL on window load and flags a waiting worker', async () => {
    const reg = Object.assign(fakeTarget(), { waiting: {}, installing: null, update: vi.fn() });
    sw.register.mockResolvedValue(reg);
    const api = registerServiceWorker('/app/');
    const seen: SWUpdateState[] = [];
    api.subscribe((s) => seen.push(s));
    window.dispatchEvent(new Event('load'));
    await flush();
    expect(sw.register).toHaveBeenCalledWith('/app/sw.js');
    expect(seen.at(-1)?.updateAvailable).toBe(true);
  });

  it('flags an update when an installing worker finishes installing under a controller', async () => {
    const worker = Object.assign(fakeTarget(), { state: 'installing' });
    const reg = Object.assign(fakeTarget(), { waiting: null, installing: worker, update: vi.fn() });
    sw.register.mockResolvedValue(reg);
    const api = registerServiceWorker('/app/');
    const seen: SWUpdateState[] = [];
    api.subscribe((s) => seen.push(s));
    window.dispatchEvent(new Event('load'));
    await flush();
    reg.fire('updatefound');
    expect(seen.at(-1)?.updateAvailable).toBe(false);
    worker.state = 'installed';
    worker.fire('statechange');
    expect(seen.at(-1)?.updateAvailable).toBe(true);
  });

  it('logs and continues when registration fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    sw.register.mockRejectedValue(new Error('nope'));
    registerServiceWorker('/app/');
    window.dispatchEvent(new Event('load'));
    await flush();
    expect(errorSpy).toHaveBeenCalledWith('Service worker registration failed:', expect.any(Error));
  });

  it('returns a working API when service workers are unsupported', () => {
    vi.stubGlobal('navigator', {});
    const api = registerServiceWorker('/app/');
    const seen: SWUpdateState[] = [];
    api.subscribe((s) => seen.push(s));
    expect(seen).toHaveLength(1);
  });
});
