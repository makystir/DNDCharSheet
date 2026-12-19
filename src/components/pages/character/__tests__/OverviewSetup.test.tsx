import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { OverviewSetup } from '../OverviewSetup';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import { characterCompleteness } from '../../../../logic/completeness';
import { COMPLETE_ORIGIN } from '../../../../test-utils/complete-origin';

afterEach(cleanup);

describe('OverviewSetup', () => {
  it('renders nothing when no choices are pending', () => {
    const fighter: Character = {
      ...createCharacter('Done'),
      ...COMPLETE_ORIGIN,
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'acrobatics'] }],
      // Fighter 1 also picks a Fighting Style feat.
      advancement: { feats: [{ featId: 'archery', level: 0, grantedBy: 'fighter' }] },
      // ... and three Weapon Masteries.
      weaponMasteries: ['greatsword', 'flail', 'javelin'],
    };
    const { container } = render(<OverviewSetup character={fighter} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists level-1 class-feature picks and Rogue Expertise as links to Advancement', () => {
    const cleric: Character = {
      ...createCharacter('Cleric'),
      classes: [{ id: 'cleric', level: 1, skillChoices: ['history', 'insight'] }],
    };
    const { unmount } = render(<OverviewSetup character={cleric} />);
    const order = screen.getByTestId('overview-setup-choice-cleric.divineOrder');
    expect(order).toHaveTextContent('Divine Order');
    expect(order).toHaveTextContent('0 of 1');
    expect(within(order).getByRole('link')).toHaveAttribute('href', '#advancement');
    unmount();

    const rogue: Character = {
      ...createCharacter('Rogue'),
      classes: [{ id: 'rogue', level: 1, skillChoices: ['stealth', 'acrobatics', 'perception', 'sleightOfHand'] }],
    };
    render(<OverviewSetup character={rogue} />);
    expect(screen.getByTestId('overview-setup-expertise')).toHaveTextContent('0 of 2');
  });

  it('lists the class, species and background of a blank sheet as the things to finish first (G-01)', () => {
    render(<OverviewSetup character={createCharacter('None')} />);
    expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeInTheDocument();
    expect(screen.getByTestId('overview-setup-foundation:class')).toBeInTheDocument();
    expect(screen.getByTestId('overview-setup-foundation:species')).toBeInTheDocument();
    expect(screen.getByTestId('overview-setup-foundation:background')).toBeInTheDocument();
  });

  it('lists the open choices with counts and links, and the friendly intro', () => {
    const wizard: Character = {
      ...createCharacter('Wiz'),
      classes: [{ id: 'wizard', level: 1, skillChoices: ['arcana'] }],
    };
    render(<OverviewSetup character={wizard} />);
    expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeInTheDocument();
    expect(
      screen.getByText(/A few choices are still open\. These are reminders, not blockers: finish them any time/),
    ).toBeInTheDocument();
    const skills = screen.getByTestId('overview-setup-class-skills');
    expect(skills).toHaveTextContent('Class skills');
    expect(skills).toHaveTextContent('1 of 2');
    expect(within(skills).getByRole('link')).toHaveAttribute('href', '#character/build');
    for (const [kind, text] of [
      ['cantrips', '0 of 3'],
      ['spellbook', '0 of 6'],
      ['prepared', '0 of 4'],
    ] as const) {
      const row = screen.getByTestId('overview-setup-' + kind);
      expect(row).toHaveTextContent(text);
      expect(within(row).getByRole('link')).toHaveAttribute('href', '#spells/prepared');
    }
  });

  it('is read-only: it has no buttons or inputs', () => {
    const rogue: Character = { ...createCharacter('R'), classes: [{ id: 'rogue', level: 1 }] };
    render(<OverviewSetup character={rogue} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('names the class for each item on a multiclass caster', () => {
    const multi: Character = {
      ...createCharacter('M'),
      level: 2,
      classes: [
        { id: 'cleric', level: 1, skillChoices: ['history', 'insight'] },
        { id: 'wizard', level: 1 },
      ],
    };
    render(<OverviewSetup character={multi} />);
    expect(screen.getByText('Wizard spellbook spells')).toBeInTheDocument();
    expect(screen.getByText('Cleric cantrips')).toBeInTheDocument();
  });
});

describe('OverviewSetup Fighting Style', () => {
  it('lists a missing Fighting Style with a link to where it is chosen', () => {
    const fighter: Character = {
      ...createCharacter('Style'),
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'acrobatics'] }],
    };
    render(<OverviewSetup character={fighter} />);
    const row = screen.getByTestId('overview-setup-fighting-style-fighter');
    expect(row).toHaveTextContent('Fighter Fighting Style');
    expect(within(row).getByRole('link', { name: 'Choose on Level Up' })).toHaveAttribute('href', '#advancement');
  });
});

describe('OverviewSetup reads the creation open-items model', () => {
  it('lists an unpicked Weapon Mastery with a link to Class & Features', () => {
    const fighter: Character = {
      ...createCharacter('Mastery'),
      classes: [{ id: 'fighter', level: 1, skillChoices: ['athletics', 'acrobatics'] }],
      advancement: { feats: [{ featId: 'archery', level: 0, grantedBy: 'fighter' }] },
      weaponMasteries: ['greatsword'],
    };
    render(<OverviewSetup character={fighter} />);
    const row = screen.getByTestId('overview-setup-weapon-mastery');
    expect(row).toHaveTextContent('Weapon Mastery');
    expect(row).toHaveTextContent('1 of 3');
    expect(within(row).getByRole('link', { name: 'Choose on Class & Features' })).toHaveAttribute('href', '#character/build');
  });

  it('lists a species sub-choice that was never made, linking to Personal Details', () => {
    const elf: Character = {
      ...createCharacter('Elf'),
      classes: [{ id: 'monk', level: 1, skillChoices: ['acrobatics', 'athletics'] }],
      species: { id: 'elf' },
    };
    render(<OverviewSetup character={elf} />);
    const row = screen.getByTestId('overview-setup-species-elvenLineage');
    expect(row).toHaveTextContent(/lineage/i);
    expect(row).toHaveTextContent('not chosen');
    expect(within(row).getByRole('link')).toHaveAttribute('href', '#character/identity');
    // The creation languages are edited on Personal Details too (OriginChoicesCard): listed, with a count.
    expect(screen.getByTestId('overview-setup-creation-languages')).toHaveTextContent('0 of 2');
  });

  it('shows nothing for a species whose choices are all made', () => {
    const elf: Character = {
      ...createCharacter('Elf'),
      classes: [{ id: 'monk', level: 1, skillChoices: ['acrobatics', 'athletics'] }],
      classChoices: { 'monk.tool': ['viol'] },
      backgroundSelection: COMPLETE_ORIGIN.backgroundSelection,
      species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' },
      languages: { chosen: ['elvish', 'dwarvish'] },
    };
    const { container } = render(<OverviewSetup character={elf} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('OverviewSetup rows the card did not show before (AS-12, AS-15, AS-07)', () => {
  it('lists Expertise owed from level 2 (Bard)', () => {
    const bard: Character = {
      ...createCharacter('Bard'),
      level: 2,
      classes: [{ id: 'bard', level: 2, skillChoices: ['acrobatics', 'arcana', 'history'] }],
      classChoices: { 'bard.instruments': ['lute', 'flute', 'drum'] },
    };
    render(<OverviewSetup character={bard} />);
    const row = screen.getByTestId('overview-setup-expertise');
    expect(row).toHaveTextContent('0 of 2');
    expect(within(row).getByRole('link')).toHaveAttribute('href', '#advancement');
  });

  it('lists Weapon Mastery growth (Fighter 4 with three of four)', () => {
    const fighter: Character = {
      ...createCharacter('Fighter'),
      level: 4,
      classes: [{ id: 'fighter', level: 4, skillChoices: ['athletics', 'acrobatics'] }],
      advancement: { feats: [{ featId: 'archery', level: 0, grantedBy: 'fighter' }] },
      weaponMasteries: ['greatsword', 'flail', 'javelin'],
    };
    render(<OverviewSetup character={fighter} />);
    expect(screen.getByTestId('overview-setup-weapon-mastery')).toHaveTextContent('3 of 4');
    // Level-area items (subclass, feat slot) are rows too (G-10).
    expect(screen.getByTestId('overview-setup-subclass:fighter')).toBeInTheDocument();
    expect(screen.getByTestId('overview-setup-slot:feat:4:fighter')).toBeInTheDocument();
  });

  it('lists Pact of the Tome with a link to Spells', () => {
    const warlock: Character = {
      ...createCharacter('Lock'),
      level: 5,
      classes: [{ id: 'warlock', level: 5, skillChoices: ['arcana', 'deception'] }],
      classChoices: { 'warlock.invocations': ['pact-of-the-tome'] },
    };
    render(<OverviewSetup character={warlock} />);
    const row = screen.getByTestId('overview-setup-pact-of-the-tome');
    expect(row).toHaveTextContent('0 of 5');
    expect(within(row).getByRole('link')).toHaveAttribute('href', '#spells/prepared');
  });
});

describe('OverviewSetup agrees with the completeness model (cross-surface)', () => {
  it('renders one row per model item of the card areas, each with a unique test id', () => {
    const characters: Character[] = [
      { ...createCharacter('a'), level: 1, classes: [{ id: 'wizard', level: 1, skillChoices: ['arcana'] }] },
      { ...createCharacter('b'), level: 4, classes: [{ id: 'fighter', level: 4 }] },
      { ...createCharacter('c'), level: 9, classes: [{ id: 'bard', level: 9 }] },
      { ...createCharacter('d'), level: 3, classes: [{ id: 'cleric', level: 1 }, { id: 'rogue', level: 2 }] },
      { ...createCharacter('e'), level: 5, classes: [{ id: 'warlock', level: 5 }], classChoices: { 'warlock.invocations': ['pact-of-the-tome'] } },
    ];
    for (const c of characters) {
      const expected = characterCompleteness(c).filter(
        (i) =>
          i.severity !== 'info' &&
          ['origin', 'class', 'proficiency', 'spells', 'level', 'equipment'].includes(i.area) &&
          (i.area !== 'origin' || i.sheetEditable),
      );
      const { container, unmount } = render(<OverviewSetup character={c} />);
      const rows = Array.from(container.querySelectorAll('li[data-testid]'));
      expect(rows, c.name).toHaveLength(expected.length);
      expect(new Set(rows.map((r) => r.getAttribute('data-testid'))).size, c.name).toBe(rows.length);
      unmount();
    }
  });
});

describe('OverviewSetup level-area rows (G-10)', () => {
  const lists = (c: Character): string[] => Array.from(render(<OverviewSetup character={c} />).container.querySelectorAll('li[data-testid]')).map((r) => r.getAttribute('data-testid') ?? '');
  it('lists the subclass, an open feat slot and an earned level, each linking to Level Up', () => {
    const c: Character = {
      ...createCharacter('Lvl'),
      ...COMPLETE_ORIGIN,
      level: 4,
      classes: [{ id: 'fighter', level: 4 }],
      advancement: { leveling: { mode: 'xp', xp: 355000 } },
    };
    const ids = lists(c);
    expect(ids).toEqual(expect.arrayContaining(['overview-setup-subclass:fighter', 'overview-setup-slot:feat:4:fighter', 'overview-setup-level-up:5']));
    expect(within(screen.getByTestId('overview-setup-level-up:5')).getByRole('link')).toHaveAttribute('href', '#advancement');
    expect(screen.getByTestId('overview-setup-level-up:5')).toHaveTextContent('not applied');
  });
  it('lists unrecorded rolled Hit Points, and not the fixed-value note', () => {
    const c: Character = { ...createCharacter('Hp'), ...COMPLETE_ORIGIN, level: 2, classes: [{ id: 'fighter', level: 2 }], houseRules: { rolledHp: true } };
    expect(lists(c)).toContain('overview-setup-hp-unrecorded:2');
    cleanup();
    expect(lists({ ...c, houseRules: undefined })).not.toContain('overview-setup-hp-unrecorded');
  });
});