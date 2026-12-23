import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import type { Suggestion } from '../../../logic/assistant/types';
import { orderSuggestions } from '../../../logic/assistant/ordering';
import { SuggestionItem } from '../SuggestionItem';
import { AssistantProvider } from '../AssistantContext';
import { useAssistantContext } from '../assistantContextValue';
import { AssistantPanel } from '../AssistantPanel';

afterEach(cleanup);

const base: Suggestion = {
  id: 'missing:mastery',
  title: 'Weapon Mastery: 1 of 3 chosen',
  rationale: 'Pick 2 more weapons.',
  category: 'setup',
  urgency: 'recommended',
  action: { kind: 'navigate', page: 'character', subTab: 'build', anchor: 'weapon-mastery', label: 'Choose Weapon Mastery' },
};

/** Open the More menu of the (only) item on screen. */
function openMore() {
  fireEvent.click(screen.getByRole('button', { name: /^More:/ }));
}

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

  it('hides Hide when dismissible is false but keeps Remind me later', () => {
    renderItem({ ...base, dismissible: false });
    openMore();
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remind me later' })).toBeTruthy();
  });

  it('shows Hide by default', () => {
    renderItem(base);
    openMore();
    expect(screen.getByRole('button', { name: 'Hide' })).toBeTruthy();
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

function Opener() {
  const { open } = useAssistantContext();
  return (
    <button type="button" data-testid="open-trigger" onClick={open}>
      open
    </button>
  );
}

function renderPanel(suggestions: Suggestion[]) {
  render(
    <AssistantProvider>
      <Opener />
      <AssistantPanel suggestions={suggestions} onAction={vi.fn()} onDismiss={vi.fn()} onSnooze={vi.fn()} />
    </AssistantProvider>,
  );
  act(() => {
    fireEvent.click(screen.getByTestId('open-trigger'));
  });
}

describe('To do group', () => {
  const twelve: Suggestion[] = Array.from({ length: 12 }, (_, i) => ({
    ...base,
    id: `missing:item-${String(i).padStart(2, '0')}`,
    title: `Item ${i}`,
    priority: i < 3 ? 0 : 1,
    dismissible: false,
  }));

  it('shows 5 of 12 items with a 44px-class Show 7 more button that reveals the rest', () => {
    renderPanel(twelve);
    expect(screen.getByRole('heading', { name: 'To do (12)' })).toBeTruthy();
    expect(screen.getAllByTestId(/^suggestion-missing:/)).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Show 7 more' }));
    expect(screen.getAllByTestId(/^suggestion-missing:/)).toHaveLength(12);
    expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull();
  });

  it('shows no button when there are 5 or fewer items', () => {
    renderPanel(twelve.slice(0, 5));
    expect(screen.getAllByTestId(/^suggestion-missing:/)).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /Show \d+ more/ })).toBeNull();
  });

  it('renders no Hide button for required items', () => {
    renderPanel(twelve.slice(0, 2));
    for (const more of screen.getAllByRole('button', { name: /^More:/ })) fireEvent.click(more);
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Remind me later' })).toHaveLength(2);
  });
});