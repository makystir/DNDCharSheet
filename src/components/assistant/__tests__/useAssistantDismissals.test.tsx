import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAssistantDismissals } from '../useAssistantDismissals';
import { dismissStore } from '../dismissStore';
import type { Suggestion } from '../../../logic/assistant/types';

function s(id: string): Suggestion {
  return {
    id,
    title: id,
    rationale: '',
    category: 'advancement',
    urgency: 'recommended',
    action: { kind: 'navigate', page: 'advancement' },
  };
}

const RAW = [s('one'), s('two')];

describe('useAssistantDismissals', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('a dismissal survives a reload and a character switch, for that character only', () => {
    const first = renderHook(
      ({ id }: { id: string | null }) => useAssistantDismissals(id, RAW, 0),
      { initialProps: { id: 'A' } },
    );
    act(() => first.result.current.dismiss('one'));
    expect(first.result.current.visible.map((x) => x.id)).toEqual(['two']);

    // Switch to B: nothing is dismissed for B.
    first.rerender({ id: 'B' });
    expect(first.result.current.visible.map((x) => x.id)).toEqual(['one', 'two']);

    // Back to A: still dismissed.
    first.rerender({ id: 'A' });
    expect(first.result.current.visible.map((x) => x.id)).toEqual(['two']);

    // Reload: a brand new hook instance reads the persisted record.
    first.unmount();
    const reloaded = renderHook(() => useAssistantDismissals('A', RAW, 0));
    expect(reloaded.result.current.visible.map((x) => x.id)).toEqual(['two']);
  });

  it('is not wiped while loading (null id with an empty list) and never prunes another character', () => {
    dismissStore.dismiss('A', 'one');
    dismissStore.dismiss('B', 'zzz');

    // Loading: no ready character and no suggestions.
    const loading = renderHook(() => useAssistantDismissals(null, [], 0));
    expect(loading.result.current.visible).toEqual([]);
    loading.unmount();
    expect(dismissStore.read('A').dismissed).toEqual(['one']);

    // A is ready and still emits 'one': B's record is untouched by A's prune.
    renderHook(() => useAssistantDismissals('A', RAW, 0));
    expect(dismissStore.read('A').dismissed).toEqual(['one']);
    expect(dismissStore.read('B').dismissed).toEqual(['zzz']);
  });

  it('prunes a dismissal once the condition clears so it can reappear', () => {
    dismissStore.dismiss('A', 'one');
    const hook = renderHook(
      ({ raw }: { raw: Suggestion[] }) => useAssistantDismissals('A', raw, 0),
      { initialProps: { raw: RAW } },
    );
    hook.rerender({ raw: [s('two')] });
    expect(dismissStore.read('A').dismissed).toEqual([]);
    hook.rerender({ raw: RAW });
    expect(hook.result.current.visible.map((x) => x.id)).toEqual(['one', 'two']);
  });
});

describe('snooze keyed by stateKey (G-06)', () => {
  const counted = (need: number): Suggestion => ({ ...s('missing:spells:prepared:wizard'), stateKey: `spells:prepared:wizard|0/${need}`, dismissible: false });
  beforeEach(() => {
    localStorage.clear();
  });
  it('a snoozed counted item returns when its need grows, and not before', () => {
    const hook = renderHook(({ raw }: { raw: Suggestion[] }) => useAssistantDismissals('A', raw, 0), { initialProps: { raw: [counted(4)] } });
    act(() => hook.result.current.snooze('missing:spells:prepared:wizard'));
    expect(hook.result.current.visible).toEqual([]);
    expect(dismissStore.read('A').snoozedState).toEqual({ 'missing:spells:prepared:wizard': 'spells:prepared:wizard|0/4' });
    hook.rerender({ raw: [counted(5)] });
    expect(hook.result.current.visible.map((x) => x.id)).toEqual(['missing:spells:prepared:wizard']);
    expect(dismissStore.read('A').snoozedUntil).toEqual({});
  });
  it('a snooze saved before keys existed keeps hiding the item and is stamped with the current key', () => {
    localStorage.setItem(
      'dnd-assistant-dismissals-v2',
      JSON.stringify({ byCharacter: { A: { dismissed: [], snoozedUntil: { 'missing:spells:prepared:wizard': 1000 } } }, legacyMigrated: true }),
    );
    const hook = renderHook(({ raw }: { raw: Suggestion[] }) => useAssistantDismissals('A', raw, 0), { initialProps: { raw: [counted(4)] } });
    expect(hook.result.current.visible).toEqual([]);
    expect(dismissStore.read('A').snoozedUntil).toEqual({ 'missing:spells:prepared:wizard': 1000 });
    expect(dismissStore.read('A').snoozedState).toEqual({ 'missing:spells:prepared:wizard': 'spells:prepared:wizard|0/4' });
    hook.rerender({ raw: [counted(5)] });
    expect(hook.result.current.visible).toHaveLength(1);
  });
  it('the snooze still ends after 24 hours when nothing changed', () => {
    const until = Date.now() + 1000;
    dismissStore.snooze('A', 'missing:spells:prepared:wizard', until - 24 * 60 * 60 * 1000, 'spells:prepared:wizard|0/4');
    const raw = [counted(4)];
    expect(renderHook(() => useAssistantDismissals('A', raw, until - 1)).result.current.visible).toEqual([]);
    expect(renderHook(() => useAssistantDismissals('A', raw, until)).result.current.visible).toHaveLength(1);
  });
});