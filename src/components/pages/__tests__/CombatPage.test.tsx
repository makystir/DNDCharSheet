import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CombatPage } from '../CombatPage';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';

function renderPage(overrides = {}) {
  const character = { ...createCharacter('Tester'), ...overrides };
  const onChange = vi.fn();
  render(<CombatPage character={character} onChange={onChange} />);
  return { character, onChange };
}

function renderStatefulPage(overrides = {}) {
  const onChange = vi.fn();
  function Harness() {
    const [character, setCharacter] = useState<Character>({
      ...createCharacter('Tester'),
      ...overrides,
    });
    return (
      <CombatPage
        character={character}
        onChange={(next) => {
          onChange(next);
          setCharacter(next);
        }}
      />
    );
  }
  render(<Harness />);
  return { onChange };
}

/**
 * The sticky summary strip is the one place the Combat page shows AC, Speed,
 * HP and Passive Perception (the old "Defenses & Combat Stats" panel only
 * repeated them and is gone; its Adjust editors moved to the Overview Vitals).
 */
function defensePanel() {
  return screen.getByRole('group', { name: 'Combat summary' });
}

describe('CombatPage — out of combat (flat stack)', () => {
  it('renders the derived combat stats through CalculatedValue triggers', () => {
    renderPage({ hpMax: 20 });
    const panel = within(defensePanel());
    expect(panel.getByRole('button', { name: /Armor Class/ })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: /^Speed:/ })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: /Passive Perception/ })).toBeInTheDocument();
    expect(panel.getByRole('button', { name: /^Max HP/ })).toBeInTheDocument();
    // The Initiative modifier sits on the Fight card, beside the roll.
    expect(within(screen.getByTestId('initiative-modifier')).getByRole('button', { name: /^Initiative/ })).toBeInTheDocument();
  });

  it('shows Armor Class once, in the strip (no repeated Defenses panel)', () => {
    renderPage();
    expect(screen.queryByRole('heading', { name: 'Combat Stats' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Defenses & Combat Stats' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Armor Class/ })).toHaveLength(1);
  });

  it('shows base AC 12 for Dex 14 and no override', () => {
    renderPage({ abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 } });
    const ac = within(defensePanel()).getByRole('button', { name: /Armor Class/ });
    expect(ac).toHaveTextContent('12');
  });

  it('has no setup editors (AC override and Initiative bonus live on the Overview)', () => {
    renderPage();
    expect(screen.queryByLabelText('Armor Class override')).toBeNull();
    expect(screen.queryByLabelText('Initiative bonus')).toBeNull();
  });

  it('shows the Hit Point Maximum read-only (no editable HP input on Combat)', () => {
    // P1: HP max is authoritative on the Advancement tab; Combat shows only the
    // read-only CalculatedValue, so the editable #hp-max input is gone.
    renderPage({ hpMax: 20 });
    const panel = within(defensePanel());
    expect(panel.getByRole('button', { name: /^Max HP/ })).toBeInTheDocument();
    expect(screen.queryByLabelText('Hit Point maximum')).toBeNull();
  });

  it('does not render the rolled-HP house-rule toggle on Combat (P1)', () => {
    // The rolled-HP house rule moved off Combat; its toggle and total input are
    // no longer part of the in-combat glance.
    renderPage();
    expect(screen.queryByLabelText('Use rolled HP')).toBeNull();
    expect(screen.queryByLabelText('Rolled HP total')).toBeNull();
  });

  it('surfaces the HP max for a selected class, and no Hit Dice or rests', () => {
    // Wizard d6, level 3, Con 14 (+2).
    renderPage({
      level: 3,
      abilities: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 },
      classes: [{ id: 'wizard', level: 3 }],
    });
    // HP max: L1 6+2=8, then 2 levels of (4+2)=6 => 8+12 = 20.
    const hp = within(defensePanel()).getByRole('button', { name: /^Max HP/ });
    expect(hp.getAttribute('aria-description')).toContain('= 20');
    // Rolling Initiative interrupts a rest (PHB 2024 L21256 / L21485): Hit Dice
    // and the rest buttons live on the Character Overview, not here.
    expect(screen.queryByRole('button', { name: /Hit Dice total/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Short Rest' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Long Rest' })).toBeNull();
  });

  it('surfaces Dwarven Toughness in the HP breakdown when hpMax is set', () => {
    renderPage({ species: { id: 'dwarf' }, level: 3, hpMax: 30 });
    const hp = within(defensePanel()).getByRole('button', { name: /^Max HP/ });
    expect(hp.getAttribute('aria-description')).toMatch(/Dwarven Toughness/);
  });

  it('has no Attack/Defend/Status tablist, initiative tracker or turn panel', () => {
    renderPage();
    expect(screen.queryByRole('tablist', { name: 'Combat mode' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start Combat' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next Turn' })).toBeNull();
    expect(screen.queryByText('Movement used')).toBeNull();
  });

  it('groups the page into Status, Attacks and Resources', () => {
    renderPage({
      level: 1,
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      classes: [{ id: 'fighter', level: 1 }],
    });
    for (const name of ['Status', 'Attacks', 'Resources']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    // The cards that used to live behind the three modes are all on the page.
    expect(screen.getByRole('heading', { name: 'Hit Points' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Saving Throws' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Affecting you' })).toBeInTheDocument();
    // Merged cards: one HP card (Take damage inside it), one Attacks card.
    expect(screen.queryByRole('heading', { name: 'Take Damage', level: 3 })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Unarmed Strike' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Effects' })).toBeNull();
    // Out-of-fight cards are elsewhere.
    expect(screen.queryByRole('heading', { name: 'Hit Dice' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Rest' })).toBeNull();
    expect(screen.queryByLabelText('Add a weapon')).toBeNull();
  });

  it('hides the Resources group (heading too) when there is nothing to track', () => {
    renderPage();
    expect(screen.queryByRole('heading', { level: 2, name: 'Resources' })).toBeNull();
  });

  it('hides Death Saves above 0 HP and Concentration when not concentrating', () => {
    renderPage({ hpMax: 20, currentHp: 20 });
    expect(screen.queryByRole('heading', { name: /Death Saves/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'End Concentration' })).toBeNull();
  });

  it('shows a summary strip with HP, AC, Speed and Passive Perception', () => {
    renderPage();
    const strip = screen.getByRole('group', { name: 'Combat summary' });
    expect(within(strip).getByTestId('strip-ac')).toBeInTheDocument();
    expect(within(strip).getByTestId('strip-passive-perception')).toHaveTextContent('10');
    expect(within(strip).getByTestId('strip-speed')).toHaveTextContent('ft');
    expect(within(strip).getByTestId('strip-hp')).toBeInTheDocument();
    expect(within(strip).queryByTestId('strip-round')).toBeNull();
  });
});

describe('CombatPage - fight tracker', () => {
  it('starts a fight at round 1 and counts rounds with Next round', () => {
    renderStatefulPage();
    expect(screen.getByTestId('round-number')).toHaveTextContent('-');
    fireEvent.click(screen.getByRole('button', { name: 'Start fight' }));
    expect(screen.getByTestId('round-number')).toHaveTextContent('1');
    expect(within(screen.getByRole('group', { name: 'Combat summary' })).getByTestId('strip-round')).toHaveTextContent('Round 1');
    fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
    expect(screen.getByTestId('round-number')).toHaveTextContent('3');
  });

  it('Next round counts down timed conditions and effects and says what ended', () => {
    const { onChange } = renderStatefulPage({
      conditions: [
        { id: 'poisoned', duration: { kind: 'rounds', rounds: 1 } },
        { id: 'blinded', duration: { kind: 'rounds', rounds: 3 } },
      ],
      effects: [
        { id: 'e1', name: 'Bless', rounds: 1 },
        { id: 'e2', name: 'Rage', rounds: 4 },
        { id: 'e3', name: 'Mage Armor' },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start fight' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next round' }));
    const next = onChange.mock.calls.at(-1)![0] as Character;
    expect(next.combat?.round).toBe(2);
    expect(next.conditions).toEqual([{ id: 'blinded', duration: { kind: 'rounds', rounds: 2 } }]);
    expect(next.effects).toEqual([
      { id: 'e2', name: 'Rage', rounds: 3 },
      { id: 'e3', name: 'Mage Armor' },
    ]);
    const status = screen.getByTestId('round-status');
    expect(status).toHaveTextContent('Round 2. Ended: Poisoned, Bless.');
  });

  it('records an initiative roll, starting the fight, and clears it when the fight ends', () => {
    const { onChange } = renderStatefulPage();
    fireEvent.click(screen.getByRole('button', { name: 'Roll initiative' }));
    const rolled = onChange.mock.calls.at(-1)![0] as Character;
    expect(rolled.combat?.inCombat).toBe(true);
    expect(typeof rolled.combat?.initiative).toBe('number');
    expect(screen.getByTestId('initiative-result')).toHaveTextContent(String(rolled.combat?.initiative));

    fireEvent.click(screen.getByRole('button', { name: 'End fight' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End fight' }));
    const ended = onChange.mock.calls.at(-1)![0] as Character;
    expect(ended.combat).toBeUndefined();
  });
});

describe('CombatPage - saving throws', () => {
  it('shows all six saves with their bonus', () => {
    renderPage({ abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 } });
    for (const ability of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
      expect(screen.getByTestId(`save-${ability}`)).toBeInTheDocument();
    }
    expect(within(screen.getByTestId('save-dex')).getByRole('button', { name: /Dexterity Save/ })).toHaveTextContent('+2');
  });

  it('flags what conditions do to a save', () => {
    renderPage({ conditions: [{ id: 'restrained' }, { id: 'paralyzed' }] });
    expect(screen.getByTestId('save-str')).toHaveTextContent('Auto-fail (Paralyzed)');
    expect(screen.getByTestId('save-dex')).toHaveTextContent('Auto-fail');
    expect(screen.getByTestId('save-wis')).not.toHaveTextContent('Auto-fail');
  });

  it('shows Disadvantage on Dexterity saves while Restrained', () => {
    renderPage({ conditions: [{ id: 'restrained' }] });
    expect(screen.getByTestId('save-dex')).toHaveTextContent('Disadvantage (Restrained)');
    expect(screen.getByTestId('save-con')).not.toHaveTextContent('Disadvantage');
  });

  it('rolls a save and shows the result', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Roll Wisdom saving throw' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('save-result')).toHaveTextContent(/Wisdom save: -?\d+ \(rolled \d+/);
  });

  it('starts a Dexterity save with Disadvantage while Restrained', () => {
    renderPage({ conditions: [{ id: 'restrained' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Roll Dexterity saving throw' }));
    expect(screen.getByRole('button', { name: 'Disadvantage', pressed: true })).toBeInTheDocument();
  });
});

describe('CombatPage - tracked effects', () => {
  it('adds an effect with rounds, takes rounds off and ends it', () => {
    renderStatefulPage();
    expect(screen.queryByLabelText('Effect name')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Track effect' }));
    fireEvent.change(screen.getByLabelText('Effect name'), { target: { value: 'Haste' } });
    fireEvent.change(screen.getByLabelText('Effect rounds'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add effect' }));
    const list = screen.getByRole('list', { name: 'Tracked effects' });
    expect(within(list).getByText('Haste')).toBeInTheDocument();
    expect(within(list).getByText('2 rounds left')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take a round off Haste' }));
    expect(within(list).getByText('1 round left')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take a round off Haste' }));
    expect(screen.queryByRole('list', { name: 'Tracked effects' })).toBeNull();
  });

  it('rejects a bad round count', () => {
    renderStatefulPage();
    fireEvent.click(screen.getByRole('button', { name: 'Track effect' }));
    fireEvent.change(screen.getByLabelText('Effect name'), { target: { value: 'Haste' } });
    fireEvent.change(screen.getByLabelText('Effect rounds'), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Add effect' })).toBeDisabled();
    expect(screen.getByRole('note')).toHaveTextContent(/whole number of 1 or more/);
  });
});

describe('CombatPage — Unarmored Defense and Speed reflect the new logic', () => {
  it('a Barbarian with no armour shows the Con-based Unarmored Defense AC', () => {
    // Barbarian, Dex 14 (+2), Con 16 (+3), no armour → 10 + 2 + 3 = 15.
    renderPage({
      level: 1,
      abilities: { str: 10, dex: 14, con: 16, int: 10, wis: 10, cha: 10 },
      classes: [{ id: 'barbarian', level: 1 }],
    });
    const ac = within(defensePanel()).getByRole('button', { name: /Armor Class/ });
    expect(ac).toHaveTextContent('15');
    expect(ac.getAttribute('aria-description')).toMatch(/Unarmored Defense/);
  });

  it('a Monk loses Unarmored Defense when wielding a Shield', () => {
    // Monk, Dex 14 (+2), Wis 16 (+3), trained with Shields via Lightly Armored.
    // With a Shield, UD is unavailable: plain 10 + Dex (+2) + Shield (+2) = 14
    // (NOT 10 + 2 + 3 + 2 = 17).
    const shieldItem = {
      id: 'shield-1',
      kind: 'armor' as const,
      catalogId: 'shield',
      quantity: 1,
    };
    renderPage({
      level: 1,
      abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 16, cha: 10 },
      classes: [{ id: 'monk', level: 1 }],
      advancement: { feats: [{ featId: 'lightly-armored', level: 4 }] },
      inventory: [shieldItem],
      equipped: { shieldItemId: 'shield-1' },
    });
    const ac = within(defensePanel()).getByRole('button', { name: /Armor Class/ });
    expect(ac).toHaveTextContent('14');
  });

  it('an untrained Shield adds no AC and leaves Monk Unarmored Defense on', () => {
    // No Shield training: the Shield is not counted (PHB 2024 "Armor Training"),
    // so 10 + Dex (+2) + Wis (+3) = 15.
    renderPage({
      level: 1,
      abilities: { str: 10, dex: 14, con: 10, int: 10, wis: 16, cha: 10 },
      classes: [{ id: 'monk', level: 1 }],
      inventory: [{ id: 'shield-1', kind: 'armor' as const, catalogId: 'shield', quantity: 1 }],
      equipped: { shieldItemId: 'shield-1' },
    });
    const ac = within(defensePanel()).getByRole('button', { name: /Armor Class/ });
    expect(ac).toHaveTextContent('15');
  });

  it('Plate armor with low Strength shows the -10 Speed penalty in the readout', () => {
    // Plate Armor requires Str 15; a Str-10 wearer loses 10 ft of Speed.
    const plateItem = {
      id: 'plate-1',
      kind: 'armor' as const,
      catalogId: 'plate-armor',
      quantity: 1,
    };
    renderPage({
      level: 1,
      species: { id: 'human' },
      abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      inventory: [plateItem],
      equipped: { armorItemId: 'plate-1' },
    });
    // The strip's Speed trigger carries the penalty in its breakdown.
    // Human base speed 30 − 10 (Str requirement) = 20 ft.
    const speed = within(defensePanel()).getByRole('button', { name: /^Speed:/ });
    expect(speed).toHaveTextContent('20 ft');
    expect(speed.getAttribute('aria-description')).toMatch(/Armor Strength requirement/);
  });
});

describe('CombatPage - layout and jump links', () => {
  it('lays the sections out in the intended order, each heading once', () => {
    renderPage({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const columns = screen.getByTestId('combat-columns');
    expect(Array.from(columns.children).map((el) => el.getAttribute('data-testid'))).toEqual([
      'combat-item-status',
      'combat-item-situational',
      'combat-item-resources',
      'combat-item-attacks',
      'combat-item-turn',
    ]);
    for (const name of ['Status', 'Attacks', 'Turn options', 'Resources']) {
      expect(screen.getAllByRole('heading', { level: 2, name })).toHaveLength(1);
    }
    const status = within(screen.getByTestId('combat-item-status'));
    expect(status.getByRole('heading', { name: 'Hit Points' })).toBeInTheDocument();
    expect(status.getByRole('heading', { name: 'Saving Throws' })).toBeInTheDocument();
  });
  it('keeps the phone order (--narrow-order) unchanged: Attacks 1, Turn options 2, Resources 3, Status 4, situational 5', () => {
    renderPage({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const order = (k: string) => screen.getByTestId('combat-item-' + k).style.getPropertyValue('--narrow-order');
    expect(['attacks', 'turn', 'resources', 'status', 'situational'].map(order)).toEqual(['1', '2', '3', '4', '5']);
  });
  it('without resources the wide order is Status, situational, Attacks, turn options', () => {
    renderPage();
    const columns = screen.getByTestId('combat-columns');
    expect(Array.from(columns.children).map((el) => el.getAttribute('data-testid'))).toEqual([
      'combat-item-status',
      'combat-item-situational',
      'combat-item-attacks',
      'combat-item-turn',
    ]);
  });
  it('never renders an empty situational item: with no condition, concentration or ally it still holds Affecting you and Allies', () => {
    renderPage();
    const situational = within(screen.getByTestId('combat-item-situational'));
    expect(situational.getByTestId('affecting-you-empty')).toBeInTheDocument();
    expect(situational.getByTestId('allies-empty')).toBeInTheDocument();
    // Concentration shows nothing visible (only its screen-reader live region), so it adds no space.
    expect(situational.queryByTestId('concentration-chip')).not.toBeInTheDocument();
    expect(screen.getByTestId('combat-item-situational').textContent?.trim()).not.toBe('');
  });

  it('leaves out the Resources section for a character with no resources', () => {
    renderPage();
    expect(screen.queryByTestId('combat-item-resources')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Resources' })).not.toBeInTheDocument();
  });

  it('names the spells group for a caster', () => {
    renderPage({ level: 1, classes: [{ id: 'wizard', level: 1 }] });
    expect(screen.getByRole('heading', { level: 2, name: 'Spells and turn options' })).toBeInTheDocument();
    const nav = within(screen.getByRole('navigation', { name: 'Combat sections' }));
    expect(nav.getByRole('link', { name: 'Spells' })).toBeInTheDocument();
  });

  it('offers a jump link per section that is on the page, and no Resources link without resources', () => {
    renderPage();
    const nav = within(screen.getByRole('navigation', { name: 'Combat sections' }));
    expect(nav.getAllByRole('link').map((a) => a.textContent)).toEqual(['Attacks', 'Turn options', 'Status']);
  });

  it('a jump link scrolls to and focuses its section heading without changing the page hash', () => {
    renderPage({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const heading = screen.getByRole('heading', { level: 2, name: 'Attacks' });
    const scroll = vi.fn();
    heading.scrollIntoView = scroll;
    const link = within(screen.getByRole('navigation', { name: 'Combat sections' })).getByRole('link', {
      name: 'Attacks',
    });
    const notPrevented = fireEvent.click(link);
    expect(notPrevented).toBe(false); // default navigation prevented: the hash route stays #combat
    expect(scroll).toHaveBeenCalled();
    expect(document.activeElement).toBe(heading);
  });

  it('puts Attacks, Spells and Resources before Status in the narrow one-column order', () => {
    renderPage({ level: 1, classes: [{ id: 'fighter', level: 1 }] });
    const nav = within(screen.getByRole('navigation', { name: 'Combat sections' }));
    // The jump links follow the narrow reading order; the wide two-column layout restores Status on the left in CSS.
    expect(nav.getAllByRole('link').map((a) => a.textContent)).toEqual(['Attacks', 'Turn options', 'Resources', 'Status']);
  });
  it('leaves Hit Points, Armor Class and Concentration out of the strip when the shell vitals bar shows them', () => {
    const character = { ...createCharacter('Tester'), hpMax: 20 };
    render(<CombatPage character={character} onChange={vi.fn()} vitalsInShell />);
    const strip = within(screen.getByRole('group', { name: 'Combat summary' }));
    expect(strip.queryByTestId('strip-hp')).toBeNull();
    expect(strip.queryByTestId('strip-ac')).toBeNull();
    expect(strip.getByTestId('strip-speed')).toBeInTheDocument();
  });
});

describe('Rest pointer (P-E1)', () => {
  it('points to Character > Overview for Hit Dice and rests, without adding rest controls', () => {
    renderPage();
    const pointer = screen.getByTestId('combat-rest-pointer');
    expect(pointer).toHaveTextContent('Resting? Hit Dice are on Character › Overview');
    expect(pointer).toHaveTextContent('Rests: Quick tools, at the top of any page.');
    expect(pointer).not.toHaveTextContent(/Actions/);
    expect(within(pointer).getByRole('link', { name: 'Character › Overview' })).toHaveAttribute('href', '#character/identity');
    expect(screen.queryByRole('button', { name: /long rest|short rest/i })).toBeNull();
  });
});

describe('Combat top of page (simplicity pass 2 item 15)', () => {
  it('puts the optional-rules note and the jump links in one row, with the rule details in a tooltip', () => {
    renderPage({ houseRules: { rolledHp: true } });
    const note = screen.getByRole('note', { name: 'Optional rules on' });
    const jump = screen.getByRole('navigation', { name: 'Combat sections' });
    expect(note.parentElement).toBe(jump.parentElement);
    fireEvent.click(within(note).getByRole('button', { name: 'Rolled HP' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('HP gained per level is rolled instead of the fixed value');
  });

  it('shows the Fight card as one line: round, initiative and the buttons, with no hint paragraph', () => {
    renderPage();
    const round = screen.getByTestId('round-number');
    const row = round.closest('div')!.parentElement!;
    expect(within(row).getByRole('heading', { name: 'Fight' })).toBeInTheDocument();
    expect(within(row).getByTestId('initiative-result')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Start fight' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Roll initiative' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Start a fight to count rounds/);
  });
});
