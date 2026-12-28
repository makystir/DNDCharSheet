import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { KnownSpellsCard } from '../KnownSpellsCard';
import { DetailView } from '../../../command-palette/DetailView';
import { createCharacter } from '../../../../storage/character-store';
import type { Character } from '../../../../types/character';
import type { SearchResultEntry } from '../../../command-palette/searchIndex';
afterEach(cleanup);
function druid(): Character {
  const base = createCharacter();
  return {
    ...base,
    level: 9,
    classes: [{ id: 'druid', level: 9 }],
    spellcasting: { ...base.spellcasting, byClass: { druid: { cantrips: [], prepared: ['giant-insect', 'entangle'] } } },
  } as Character;
}
describe('Giant Insect stat block in the known spells list', () => {
  it('shows the block under the prepared Giant Insect spell and not under other spells', () => {
    render(<KnownSpellsCard character={druid()} onEdit={vi.fn()} />);
    expect(screen.getAllByTestId('summon-block-giant-insect')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Giant Insect' })).toBeInTheDocument();
    expect(screen.getByLabelText('Spell slot level')).toBeInTheDocument();
    expect(screen.getByLabelText('Form')).toBeInTheDocument();
  });
});
describe('Giant Insect stat block in the spell detail view (command palette)', () => {
  const entry = (id: string): SearchResultEntry =>
    ({
      entity: {
        id: `character-spell-${id}`,
        name: id,
        type: 'spell',
        searchText: id,
        displayData: { type: 'character-entity', entityType: 'spell', summary: 's', sections: [{ label: 'Description', text: 'text' }] },
      },
    }) as unknown as SearchResultEntry;
  it('shows the block for a Summon spell and not for another spell', () => {
    render(<DetailView entity={entry('giant-insect')} onBack={vi.fn()} character={druid()} />);
    expect(screen.getByTestId('summon-block-giant-insect')).toBeInTheDocument();
    cleanup();
    render(<DetailView entity={entry('entangle')} onBack={vi.fn()} character={druid()} />);
    expect(screen.queryByTestId('summon-block-giant-insect')).toBeNull();
  });
});
