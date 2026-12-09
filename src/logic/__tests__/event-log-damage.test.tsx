// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { mirrorRoll } from '../event-log-mirrors';
import { createCharacter } from '../../storage/character-store';
import { rollEventsToHistory } from '../../components/shared/rollHistoryAdapter';
import { RollHistoryPanel } from '../../components/shared/RollHistoryPanel';
import { RollLogContext } from '../../components/shared/rollLogContext';
import { AttackRollControls } from '../../components/combat/AttackRollControls';
import { ShortRestDialog } from '../../components/combat/ShortRestDialog';
import type { Character, LogEvent, RollEventPayload } from '../../types/character';

afterEach(cleanup);

const d20: RollEventPayload = { name: 'Stealth', total: 14, natural: 11, mode: 'normal', isCrit: false, isFumble: false };

describe('roll history: damage and Hit Die rolls (O33)', () => {
  it('logs a damage roll as a roll event with its dice total, flat part and detail', () => {
    const next = mirrorRoll(createCharacter('T'), {
      name: 'Longsword damage',
      total: 9,
      natural: 6,
      mode: 'normal',
      isCrit: false,
      isFumble: false,
      kind: 'damage',
      detail: '1d8: 6 + 3 slashing',
    });
    const event = next.eventLog?.[0];
    expect(event?.category).toBe('roll');
    expect(event?.type).toBe('roll.damage');
    expect(event?.summary).toBe('Longsword damage: 9 (1d8: 6 + 3 slashing)');
    const [entry] = rollEventsToHistory(next.eventLog ?? []);
    expect(entry).toMatchObject({ kind: 'damage', name: 'Longsword damage', total: 9, natural: 6, detail: '1d8: 6 + 3 slashing' });
  });

  it('logs a Hit Die roll', () => {
    const next = mirrorRoll(createCharacter('T'), {
      name: 'Hit Die d10',
      total: 7,
      natural: 5,
      mode: 'normal',
      isCrit: false,
      isFumble: false,
      kind: 'hit-die',
      detail: 'd10 5 + 2 Con',
    });
    expect(next.eventLog?.[0].type).toBe('roll.hit-die');
    expect(rollEventsToHistory(next.eventLog ?? [])[0].kind).toBe('hit-die');
  });

  it('old event logs (d20 entries with no kind) load unchanged as d20 rolls', () => {
    const old: LogEvent = {
      id: 'e1',
      timestamp: 1,
      category: 'roll',
      type: 'roll.generic',
      summary: 'Stealth: 14',
      payload: d20 as unknown as Record<string, unknown>,
    };
    const [entry] = rollEventsToHistory([old]);
    expect(entry.kind).toBe('d20');
    expect(entry.detail).toBeUndefined();
    expect(entry).toMatchObject({ name: 'Stealth', total: 14, natural: 11 });
  });

  it('a malformed kind reads as d20', () => {
    const odd: LogEvent = {
      id: 'e2',
      timestamp: 2,
      category: 'roll',
      type: 'roll.generic',
      summary: 'x',
      payload: { ...d20, kind: 'banana' } as unknown as Record<string, unknown>,
    };
    expect(rollEventsToHistory([odd])[0].kind).toBe('d20');
  });

  it('the panel shows a damage roll with its label, detail and total, and no d20 die', () => {
    const next = mirrorRoll(createCharacter('T'), {
      name: 'Longsword damage',
      total: 9,
      natural: 6,
      mode: 'normal',
      isCrit: true,
      isFumble: false,
      kind: 'damage',
      detail: '2d8: 3 + 3 +3 slashing',
    });
    render(<RollHistoryPanel history={rollEventsToHistory(next.eventLog ?? [])} onClear={vi.fn()} defaultExpanded />);
    expect(screen.getByText('Longsword damage')).toBeInTheDocument();
    expect(screen.getByText('2d8: 3 + 3 +3 slashing')).toBeInTheDocument();
    expect(screen.getByText('critical hit')).toBeInTheDocument();
    expect(screen.queryByTitle(/Kept d20/)).toBeNull();
  });
});

describe('damage and Hit Die rolls reach the roll log sink', () => {
  it('Roll damage logs one damage roll', () => {
    const logRoll = vi.fn();
    const character = createCharacter('T');
    render(
      <RollLogContext.Provider value={{ logRoll }}>
        <AttackRollControls
          character={character}
          name="Dagger"
          attackModifiers={[]}
          damage={{ dice: '1d4', flat: 2, breakdown: { total: 2, components: [{ label: 'Dex', value: 2 }] }, damageType: 'piercing' }}
        />
      </RollLogContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Roll damage for Dagger' }));
    expect(logRoll).toHaveBeenCalledTimes(1);
    const payload = logRoll.mock.calls[0][0] as RollEventPayload;
    expect(payload.kind).toBe('damage');
    expect(payload.name).toBe('Dagger damage');
    expect(payload.total).toBe(payload.natural + 2);
    expect(payload.detail).toContain('piercing');
  });

  it('Finish Short Rest logs each Hit Die spent', () => {
    const logRoll = vi.fn();
    const character: Character = {
      ...createCharacter('T'),
      level: 3,
      classes: [{ id: 'fighter', level: 3 }],
      hpMax: 30,
      currentHp: 10,
    };
    const onComplete = vi.fn();
    render(
      <RollLogContext.Provider value={{ logRoll }}>
        <ShortRestDialog character={character} onComplete={onComplete} onClose={vi.fn()} diceEntryMode="manual" />
      </RollLogContext.Provider>,
    );
    fireEvent.change(screen.getByLabelText(/Hit Die result/), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add Hit Die' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish Short Rest' }));
    expect(onComplete).toHaveBeenCalled();
    expect(logRoll).toHaveBeenCalledTimes(1);
    const payload = logRoll.mock.calls[0][0] as RollEventPayload;
    expect(payload).toMatchObject({ kind: 'hit-die', name: 'Hit Die d10', natural: 4 });
  });
});