import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRollLogSink } from '../useRollLogSink';
import { createCharacter } from '../../storage/character-store';
import { rollEventsToHistory } from '../../components/shared/rollHistoryAdapter';
import type { Character, RollEventPayload } from '../../types/character';

const roll = (name: string, total: number): RollEventPayload => ({
  name,
  total,
  natural: total - 2,
  mode: 'normal',
  isCrit: false,
  isFumble: false,
});

const flush = () => Promise.resolve();

describe('useRollLogSink (UX report P25)', () => {
  it('appends a roll to the newest character through the save path', async () => {
    const base = createCharacter('Tester');
    const save = vi.fn();
    const { result } = renderHook(() => useRollLogSink(() => base, save));
    result.current.logRoll(roll('Dex save', 15));
    expect(save).not.toHaveBeenCalled(); // deferred one microtask
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    const saved = save.mock.calls[0][0] as Character;
    expect(saved.id).toBe(base.id);
    expect(rollEventsToHistory(saved.eventLog ?? []).map((e) => [e.name, e.total])).toEqual([['Dex save', 15]]);
  });

  it('builds on an edit made in the same event instead of overwriting it', async () => {
    let latest = createCharacter('Tester');
    const save = vi.fn();
    const { result } = renderHook(() => useRollLogSink(() => latest, save));
    result.current.logRoll(roll('Death save', 12)); // the prompt logs first ...
    latest = { ...latest, hpMax: 33 }; // ... then applies its own edit in the same event
    await flush();
    const saved = save.mock.calls[0][0] as Character;
    expect(saved.hpMax).toBe(33);
    expect(rollEventsToHistory(saved.eventLog ?? [])).toHaveLength(1);
  });

  it('writes rolls logged in one event together, newest first in the history', async () => {
    const base = createCharacter('Tester');
    const save = vi.fn();
    const { result } = renderHook(() => useRollLogSink(() => base, save));
    result.current.logRoll(roll('First', 10));
    result.current.logRoll(roll('Second', 11));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    const saved = save.mock.calls[0][0] as Character;
    expect(rollEventsToHistory(saved.eventLog ?? []).map((e) => e.name)).toEqual(['Second', 'First']);
  });

  it('does nothing when no character is active', async () => {
    const save = vi.fn();
    const { result } = renderHook(() => useRollLogSink(() => null, save));
    result.current.logRoll(roll('Orphan', 9));
    await flush();
    expect(save).not.toHaveBeenCalled();
  });
});
