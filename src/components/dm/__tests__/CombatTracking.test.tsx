import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { SWUpdateProvider } from '../../../hooks/useSWUpdate';
import { DmShell } from '../DmShell';
import { DM_DATA_KEY } from '../../../storage/dm-store';
import type { DmPage } from '../../../logic/dm-mode';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { addCombatants, combatantFromMonsterManual, createEncounter, customCombatant, openEncounter, saveEncounter, startEncounter } from '../../../logic/dm-encounter';
import { MONSTER_MANUAL_2024_LIST } from '../../../data/monster-manual-2024';
import type { DmData, DmOptionalRules } from '../../../types/dm';

function Routed({ initial }: { initial: DmPage }) {
  const [page, setPage] = useState<DmPage>(initial);
  return (
    <SWUpdateProvider>
      <DmShell page={page} onNavigate={setPage} onOpenPlayer={() => {}} onTurnOff={() => {}} theme="dark" onThemeToggle={() => {}} />
    </SWUpdateProvider>
  );
}

function seed(rules?: DmOptionalRules, hurt = false): DmData {
  let data = createCampaign(emptyDmData(), { id: 'c', name: 'Test', now: 1 });
  const aboleth = MONSTER_MANUAL_2024_LIST.find((e) => e.name === 'Aboleth')!;
  const dragon = MONSTER_MANUAL_2024_LIST.find((e) => e.actions.some((a) => a.recharge === '5-6'))!;
  const a = { ...combatantFromMonsterManual(aboleth, 'ab'), initiative: 20 };
  const d = { ...combatantFromMonsterManual(dragon, 'dr'), initiative: 10 };
  const o = { ...customCombatant('og', { name: 'Ogre', ac: 11, hpMax: 30, initiativeMod: 0 }), initiative: 5 };
  if (hurt) o.hp = { ...o.hp, hp: 10 };
  const created = addCombatants(createEncounter('e', 'Fight', 1), [a, d, o]);
  const started = startEncounter(created);
  if (!started.ok) throw new Error(started.error);
  data = saveEncounter(data, 'c', started.encounter, 2);
  data = openEncounter(data, 'c', 'e');
  if (rules) data = { ...data, campaigns: data.campaigns.map((c) => ({ ...c, ext: { rules } })) };
  return data;
}

function show(data: DmData) {
  localStorage.setItem(DM_DATA_KEY, JSON.stringify(data));
  render(<Routed initial="encounter" />);
}

const card = (name: string) => screen.getAllByTestId('combatant-card').find((c) => c.querySelector('[class*="_name_"]')?.firstChild?.textContent?.trim() === name)!;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('limited-use abilities on the card (O02)', () => {
  it('spends Legendary Resistance and shows the count', () => {
    show(seed());
    const c = within(card('Aboleth'));
    fireEvent.click(c.getByRole('button', { name: 'Use Legendary Resistance for Aboleth' }));
    expect(c.getAllByTestId('ability-row')[0]).toHaveTextContent('2/3');
    fireEvent.click(c.getByRole('button', { name: 'Give back a use of Legendary Resistance for Aboleth' }));
    expect(c.getAllByTestId('ability-row')[0]).toHaveTextContent('3/3');
  });

  it('switches the count to the in-lair number when In Lair is ticked', () => {
    show(seed());
    const c = within(card('Aboleth'));
    fireEvent.click(c.getAllByLabelText('In Lair for Aboleth')[0]);
    expect(c.getAllByTestId('ability-row')[0]).toHaveTextContent('4/4');
  });

  it('marks a Recharge ability spent and offers the recharge roll', () => {
    show(seed());
    const dragonCard = screen.getAllByTestId('combatant-card')[1];
    const row = within(dragonCard).getAllByTestId('ability-row').find((r) => r.textContent?.includes('Recharge'))!;
    const use = within(row).getByRole('button', { name: /^Use / });
    fireEvent.click(use);
    expect(within(dragonCard).getByText('Spent')).toBeInTheDocument();
    expect(within(dragonCard).getByRole('button', { name: /Roll recharge for/ })).toBeInTheDocument();
  });
});

describe('lair actions panel (O14)', () => {
  it('lists lair actions only while in the lair, with a reminder and no timing', () => {
    show(seed());
    const c = within(card('Aboleth'));
    expect(c.queryByLabelText('Lair actions for Aboleth')).toBeNull();
    fireEvent.click(c.getAllByLabelText('In Lair for Aboleth')[0]);
    const list = c.getByLabelText('Lair actions for Aboleth');
    expect(list.querySelectorAll('input[type="checkbox"]').length).toBeGreaterThan(0);
    expect(c.getByText('Reminder only. Timing is not tracked.')).toBeInTheDocument();
    expect(card('Aboleth').textContent).not.toMatch(/initiative count 20/i);
    const tick = list.querySelector('input[type="checkbox"]') as HTMLInputElement;
    fireEvent.click(tick);
    expect(tick.checked).toBe(true);
  });
});

describe('bookkeeping on the card (O07)', () => {
  it('shows a Bloodied badge only at half Hit Points or fewer', () => {
    show(seed(undefined, true));
    expect(within(card('Ogre')).getByTestId('bloodied-badge')).toBeInTheDocument();
    expect(within(card('Aboleth')).queryByTestId('bloodied-badge')).toBeNull();
  });

  it('toggles Reaction used and shows the chip', () => {
    show(seed());
    const c = within(card('Ogre'));
    fireEvent.click(c.getByRole('button', { name: 'Reaction used for Ogre' }));
    expect(c.getByText('Reaction used')).toBeInTheDocument();
  });

  it('adds a timed effect from More and ends it', () => {
    show(seed());
    const c = within(card('Ogre'));
    fireEvent.click(c.getByRole('button', { name: 'Show more for Ogre' }));
    fireEvent.change(c.getByLabelText('Effect label for Ogre'), { target: { value: 'Blessed' } });
    fireEvent.change(c.getByLabelText('Effect rounds for Ogre'), { target: { value: '3' } });
    fireEvent.click(c.getByRole('button', { name: 'Add effect' }));
    expect(c.getByText('Blessed (3)')).toBeInTheDocument();
    fireEvent.click(c.getByRole('button', { name: 'End effect Blessed on Ogre' }));
    expect(c.queryByText('Blessed (3)')).toBeNull();
  });

  it('shows the ongoing-effect banner on that combatant turn', () => {
    show(seed());
    const ab = within(card('Aboleth'));
    fireEvent.click(ab.getByRole('button', { name: 'Show more for Aboleth' }));
    fireEvent.change(ab.getByLabelText('Ongoing effect for Aboleth'), { target: { value: '1d6 acid' } });
    fireEvent.blur(ab.getByLabelText('Ongoing effect for Aboleth'));
    // Aboleth is the active combatant.
    expect(within(card('Aboleth')).getByTestId('ongoing-banner')).toHaveTextContent('1d6 acid');
  });
});

describe('optional and always-on tools', () => {
  it('hides the mob helper unless the rule is on', () => {
    show(seed());
    expect(screen.queryByText('Mob attacks (optional rule)')).toBeNull();
    cleanup();
    localStorage.clear();
    show(seed({ mobAttacks: true }));
    expect(screen.getByText('Mob attacks (optional rule)')).toBeInTheDocument();
  });

  it('computes a mob result from the printed table', () => {
    show(seed({ mobAttacks: true }));
    fireEvent.change(screen.getByLabelText('Mob target number'), { target: { value: '18' } });
    fireEvent.change(screen.getByLabelText('Mob monster bonus'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Mob size'), { target: { value: '8' } });
    expect(screen.getByTestId('mob-result')).toHaveTextContent('2/8');
  });

  it('shows the situational rules with the Cover table', () => {
    show(seed());
    expect(screen.getByTestId('situational-mounted')).toHaveTextContent('DC 10 Dexterity saving throw');
    expect(screen.getByTestId('situational-cover')).toHaveTextContent('+5 bonus to AC and Dexterity saving throws');
  });

  it('runs a chase: add a participant, require the Con modifier, count Dashes, roll a complication', () => {
    show(seed());
    fireEvent.click(screen.getByRole('button', { name: 'Start a chase' }));
    fireEvent.change(screen.getByLabelText('Chase participant'), { target: { value: 'og' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to chase' }));
    const row = screen.getByTestId('chase-participant');
    expect(within(row).getByText(/Type the Constitution modifier/)).toBeInTheDocument();
    fireEvent.change(within(row).getByLabelText('Constitution modifier for Ogre'), { target: { value: '2' } });
    expect(within(row).getByText('0/5')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('button', { name: 'Dash for Ogre' }));
    expect(within(row).getByText('1/5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Roll complication (1d12)' }));
    expect(screen.getByTestId('chase-complication')).toBeInTheDocument();
  });

  it('shows Use Initiative scores in setup only when the rule is on', () => {
    const data = seed({ initiativeScores: true });
    const setupEnc = createEncounter('s', 'Setup', 1);
    const withSetup = openEncounter(saveEncounter(data, 'c', addCombatants(setupEnc, [customCombatant('x', { name: 'Goblin', ac: 12, hpMax: 7, initiativeMod: 2 })]), 3), 'c', 's');
    show(withSetup);
    fireEvent.click(screen.getByRole('button', { name: 'Use Initiative scores' }));
    expect((screen.getByLabelText('Initiative for Goblin') as HTMLInputElement).value).toBe('12');
  });
});
