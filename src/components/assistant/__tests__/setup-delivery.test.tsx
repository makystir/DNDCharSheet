import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { Suggestion } from '../../../logic/assistant/types';
import { orderSuggestions } from '../../../logic/assistant/ordering';
import { SuggestionItem } from '../SuggestionItem';

afterEach(cleanup);

const base: Suggestion = {
  id: 'missing:mastery',
  title: 'Weapon Mastery: 1 of 3 chosen',
  rationale: 'Pick 2 more weapons.',
  category: 'setup',
  urgency: 'recommended',
  action: { kind: 'navigate', page: 'character', subTab: 'build', anchor: 'weapon-mastery', label: 'Choose Weapon Mastery' },
};

function renderItem(s: Suggestion) {
  const onAction = vi.fn();
  render(
    <ul>
      <SuggestionItem suggestion={s} onAction={onAction} onDismiss={vi.fn()} onSnooze={vi.fn()} />
    </ul>,
  );
  return onAction;
}

describe('setup suggestions in the item', () => {
  it('uses the action label carried as data and passes the whole action', () => {
    const onAction = renderItem(base);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Weapon Mastery' }));
    expect(onAction).toHaveBeenCalledWith(base.action);
  });

  it('hides Dismiss when dismissible is false but keeps Snooze', () => {
    renderItem({ ...base, dismissible: false });
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Snooze' })).toBeTruthy();
  });

  it('shows Dismiss by default', () => {
    renderItem(base);
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
  });
});

describe('ordering of the setup group', () => {
  const mk = (id: string, category: Suggestion['category'], priority?: number): Suggestion => ({
    ...base,
    id,
    category,
    ...(priority !== undefined ? { priority } : {}),
  });
  const raw = [mk('advancement:x', 'advancement'), mk('missing:b', 'setup', 1), mk('missing:a', 'setup', 1), mk('missing:z', 'setup', 0), mk('combat:x', 'combat'), mk('health:x', 'health')];

  it('puts setup first out of combat, required before recommended, then id', () => {
    const ids = orderSuggestions(raw, { inCombat: false }).map((s) => s.id);
    expect(ids).toEqual(['missing:z', 'missing:a', 'missing:b', 'advancement:x', 'health:x', 'combat:x']);
  });

  it('puts setup after combat and health in combat', () => {
    const ids = orderSuggestions(raw, { inCombat: true }).map((s) => s.id);
    expect(ids.slice(0, 4)).toEqual(['combat:x', 'health:x', 'missing:z', 'missing:a']);
  });
});