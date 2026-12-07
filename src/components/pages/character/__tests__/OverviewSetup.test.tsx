import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { OverviewSetup } from '../OverviewSetup';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';

afterEach(cleanup);

describe('OverviewSetup', () => {
  it('renders nothing when no choices are pending', () => {
    const fighter: Character = {
      ...createCharacter('Done'),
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

  it('renders nothing without a class', () => {
    const { container } = render(<OverviewSetup character={createCharacter('None')} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists the open choices with counts and links, and the friendly intro', () => {
    const wizard: Character = {
      ...createCharacter('Wiz'),
      classes: [{ id: 'wizard', level: 1, skillChoices: ['arcana'] }],
    };
    render(<OverviewSetup character={wizard} />);
    expect(screen.getByRole('heading', { name: 'Finish setting up' })).toBeInTheDocument();
    expect(
      screen.getByText(/A few choices are still open\. Finish them any time/),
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
    // The creation languages and the background tool can only be set in the wizard: not listed here.
    expect(screen.queryByTestId('overview-setup-creation-languages')).toBeNull();
  });

  it('shows nothing for a species whose choices are all made', () => {
    const elf: Character = {
      ...createCharacter('Elf'),
      classes: [{ id: 'monk', level: 1, skillChoices: ['acrobatics', 'athletics'] }],
      classChoices: { 'monk.tool': ['viol'] },
      species: { id: 'elf', elvenLineage: 'highElf', spellcastingAbility: 'int', keenSensesSkill: 'perception' },
    };
    const { container } = render(<OverviewSetup character={elf} />);
    expect(container).toBeEmptyDOMElement();
  });
});