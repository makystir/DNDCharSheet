import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CharacterPage } from '../CharacterPage';
import { createCharacter } from '../../../storage/character-store';
import type { Character } from '../../../types/character';
import { AssistantProvider } from '../../assistant/AssistantContext';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function renderOverview(character: Character) {
  render(<CharacterPage character={character} onChange={vi.fn()} subTab="identity" />);
}

/** Headings (h3 from SectionHeader) in document order. */
function headingOrder(): string[] {
  return screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent ?? '');
}

describe('CharacterPage Overview order', () => {
  it('places Personal Details first, then Vitals, with the Assistant link above them only when choices are to do', () => {
    const pending: Character = {
      ...createCharacter('Pending'),
      classes: [{ id: 'wizard', level: 1 }],
    };
    const owed = { total: 3, components: [{ label: 'Required', value: 2 }, { label: 'Recommended', value: 1 }] };
    render(
      <AssistantProvider>
        <CharacterPage character={pending} onChange={vi.fn()} subTab="identity" assistantOwed={owed} />
      </AssistantProvider>,
    );
    const order = headingOrder();
    expect(order.some((h) => h.includes('To do'))).toBe(false);
    expect(order.findIndex((h) => h.includes('Personal Details'))).toBeLessThan(order.findIndex((h) => h.includes('Vitals')));
    const link = screen.getByTestId('overview-assistant-link');
    expect(link).toHaveTextContent('3 to do');
    expect(screen.getByRole('button', { name: 'Open the Assistant' })).toBeInTheDocument();
    // The link comes before the Personal Details section.
    expect(link.compareDocumentPosition(screen.getByRole('heading', { name: 'Personal Details' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    render(
      <AssistantProvider>
        <CharacterPage
          character={pending}
          onChange={vi.fn()}
          subTab="identity"
          assistantOwed={{ total: 0, components: [{ label: 'Required', value: 0 }, { label: 'Recommended', value: 0 }] }}
        />
      </AssistantProvider>,
    );
    expect(screen.queryByTestId('overview-assistant-link')).toBeNull();
  });
  it('folds Personal Details to one line with Edit, and Traits & Feats, until opened', () => {
    renderOverview({ ...createCharacter('Tess'), species: { id: 'dwarf' }, classes: [{ id: 'fighter', level: 1 }] });
    expect(screen.getByTestId('pd-summary')).toHaveTextContent('Tess');
    expect(screen.getByTestId('pd-summary')).toHaveTextContent('Dwarf');
    expect(screen.getByRole('button', { name: 'Edit personal details' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('personal-details-grid')).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Traits & Feats' })).toHaveAttribute('aria-expanded', 'false');
  });
  it('shows the Right now rows inside the Vitals card, not as a card of their own', () => {
    renderOverview({ ...createCharacter('Hurt'), conditions: [{ id: 'poisoned' }], classes: [{ id: 'fighter', level: 1 }] });
    expect(screen.queryByRole('heading', { level: 3, name: 'Right now' })).toBeNull();
    const card = screen.getByTestId('overview-now-embedded').parentElement as HTMLElement;
    expect(within(card).getByRole('group', { name: 'Vitals' })).toBeInTheDocument();
    expect(within(card).getByTestId('now-condition-poisoned')).toBeInTheDocument();
  });  it('stacks Personal Details, Vitals, Inspiration, then the grid cards (Personal Details leads the Overview)', () => {
    const wizard: Character = {
      ...createCharacter('Caster'),
      level: 5,
      classes: [{ id: 'wizard', level: 5 }],
    };
    renderOverview(wizard);
    const order = headingOrder();
    const expected = [
      'Personal Details',
      'Vitals',
      'Heroic Inspiration',
      'Spellcasting',
      'Traits & Feats',
      'Abilities, Saves & Skills',
    ];
    const positions = expected.map((title) => order.findIndex((h) => h.includes(title)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('omits Spellcasting for a non-caster without leaving a gap in the order', () => {
    const fighter: Character = {
      ...createCharacter('Fighter'),
      level: 5,
      classes: [{ id: 'fighter', level: 5 }],
    };
    renderOverview(fighter);
    const order = headingOrder();
    expect(order.some((h) => h.includes('Spellcasting'))).toBe(false);
    expect(order.some((h) => h.includes('Traits & Feats'))).toBe(true);
    // No empty placeholder is left in the left column either: it holds exactly
    // Traits & Feats.
    const column = screen.getByTestId('overview-column-now');
    expect(column.children).toHaveLength(1);
  });

  it('no longer repeats the Combat cards (conditions, reactions, resources, attacks) on the Overview', () => {
    const fighter: Character = {
      ...createCharacter('Fighter'),
      level: 5,
      classes: [{ id: 'fighter', level: 5 }],
    };
    renderOverview(fighter);
    const order = headingOrder();
    for (const gone of ['Conditions & Effects', 'Reactions', 'Resources', 'Attacks', 'Spell Slots']) {
      expect(order.some((h) => h === gone)).toBe(false);
    }
  });

  it('lays the grid cards out as two independent column stacks (no shared rows)', () => {
    const wizard: Character = {
      ...createCharacter('Caster'),
      level: 5,
      classes: [{ id: 'wizard', level: 5 }],
    };
    renderOverview(wizard);
    const titlesIn = (testId: string) =>
      within(screen.getByTestId(testId))
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent ?? '');
    // Left: Spellcasting, then Traits & Feats (balance). Right now sits in the Vitals card.
    expect(titlesIn('overview-column-now')).toEqual(['Spellcasting', 'Traits & Feats']);
    // Right: Abilities, Saves & Skills. Each card has exactly ONE header.
    expect(titlesIn('overview-column-reference')).toEqual(['Abilities, Saves & Skills']);
  });

  it('renders no SRD status text anywhere on the Overview', () => {
    const hermit: Character = {
      ...createCharacter('Hermit'),
      species: { id: 'elf' },
      backgroundSelection: { id: 'hermit' },
      classes: [{ id: 'wizard', level: 3, subclassId: 'evoker' }],
      level: 3,
    };
    renderOverview(hermit);
    // The selected background still shows, by name only.
    expect(screen.getByTestId('pd-selected-background')).toHaveTextContent('Hermit');
    expect(document.body.textContent).not.toMatch(/srd/i);
    // ...and no hover copy (title attributes) mentions it either.
    const titles = [...document.querySelectorAll('[title]')].map((el) => el.getAttribute('title'));
    expect(titles.filter((t) => /srd/i.test(t ?? ''))).toEqual([]);
  });
});

describe('stale structure text guard', () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        if (name === '__tests__') continue;
        walk(full, out);
      } else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) {
        out.push(full);
      }
    }
    return out;
  }

  it('no source file refers to the removed Identity / Species / Build tabs', () => {
    const stale = /\b(Identity|Species|Build) (tab|sub-?tab)\b/i;
    const offenders = walk(join(process.cwd(), 'src')).filter((f) =>
      stale.test(readFileSync(f, 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
