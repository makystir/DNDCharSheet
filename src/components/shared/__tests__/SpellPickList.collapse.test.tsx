import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { SpellPickList, type CollapseUnselected, type SpellPickListProps } from '../SpellPickList';
import { spellsForClass, type SpellId } from '../../../data/spells';
import { openMoreChoices } from '../../../test-utils/render-helpers';

const cantrips = spellsForClass('wizard').filter((s) => s.level === 0).slice(0, 8);
const ids = cantrips.map((s) => s.id);

function Harness({
  start,
  cap,
  collapse = true,
  ...rest
}: { start: SpellId[]; cap: number; collapse?: boolean } & Partial<SpellPickListProps>) {
  const [selected, setSelected] = useState<SpellId[]>(start);
  const fold: CollapseUnselected = { label: 'cantrips you can learn', sessionKey: 'h:cantrips', chosen: selected.length, cap };
  return (
    <SpellPickList
      spells={cantrips}
      selectedIds={selected}
      atCap={selected.length >= cap}
      onToggle={(id, checked) => setSelected((cur) => (checked ? [...cur, id] : cur.filter((c) => c !== id)))}
      collapseUnselected={collapse ? fold : undefined}
      {...rest}
    />
  );
}

describe('SpellPickList collapseUnselected', () => {
  it('renders every row in one list without the prop', () => {
    render(<Harness start={[ids[0]]} cap={3} collapse={false} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(cantrips.length);
    expect(screen.queryByRole('button', { name: /^More / })).toBeNull();
  });

  it('shows only the chosen rows and a closed fold when the picks are made', () => {
    render(<Harness start={ids.slice(0, 2)} cap={2} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    const header = screen.getByRole('button', { name: /More cantrips you can learn \(6\)/ });
    expect(header).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens the fold with To do while a pick is owed', () => {
    render(<Harness start={[ids[0]]} cap={2} />);
    expect(screen.getByRole('button', { name: /More cantrips you can learn \(7\)/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('To do')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(cantrips.length);
  });

  it('says so when nothing is chosen yet', () => {
    render(<Harness start={[]} cap={2} />);
    expect(screen.getByText('Nothing chosen yet.')).toBeInTheDocument();
  });

  it('moves a ticked spell into the visible list, drops the count, focuses it and announces it', () => {
    render(<Harness start={[ids[0]]} cap={3} />);
    const target = cantrips[3];
    fireEvent.click(screen.getByRole('checkbox', { name: target.name }));
    const chosenList = screen.getByRole('list', { name: 'Spell choices' });
    const moved = within(chosenList).getByRole('checkbox', { name: target.name });
    expect(moved).toBeChecked();
    expect(moved).toHaveFocus();
    expect(screen.getByRole('button', { name: /More cantrips you can learn \(6\)/ })).toBeInTheDocument();
    expect(screen.getByText(`Added ${target.name}. 2 of 3 chosen.`)).toBeInTheDocument();
  });

  it('moves an unticked spell back into the fold', () => {
    render(<Harness start={ids.slice(0, 2)} cap={2} />);
    const first = cantrips[0];
    fireEvent.click(screen.getByRole('checkbox', { name: first.name }));
    // One pick is now owed, so the fold opens by itself and holds the spell again.
    const fold = screen.getByRole('list', { name: 'More spell choices' });
    expect(within(fold).getByRole('checkbox', { name: first.name })).toHaveFocus();
    expect(screen.getByText(`Removed ${first.name}. 1 of 2 chosen.`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /More cantrips you can learn \(7\)/ })).toBeInTheDocument();
  });

  it('disables the rows in the fold at the cap', () => {
    render(<Harness start={ids.slice(0, 2)} cap={2} />);
    openMoreChoices();
    const fold = screen.getByRole('list', { name: 'More spell choices' });
    for (const box of within(fold).getAllByRole('checkbox')) expect(box).toBeDisabled();
  });

  it('keeps a locked row visible and disabled', () => {
    render(<Harness start={ids.slice(0, 2)} cap={2} lockedIds={[ids[0]]} />);
    const chosenList = screen.getByRole('list', { name: 'Spell choices' });
    expect(within(chosenList).getByRole('checkbox', { name: new RegExp(`${cantrips[0].name} \\(required\\)`) })).toBeDisabled();
  });

  it('leaves spells another source grants out of the count and lists them last', () => {
    render(<Harness start={ids.slice(0, 1)} cap={1} unavailableIds={{ [ids[1]]: 'your Elf' }} />);
    expect(screen.getByRole('button', { name: /More cantrips you can learn \(6\)/ })).toBeInTheDocument();
    openMoreChoices();
    const rows = within(screen.getByRole('list', { name: 'More spell choices' })).getAllByRole('listitem');
    expect(rows).toHaveLength(7);
    expect(within(rows[rows.length - 1]).getByRole('checkbox')).toBeDisabled();
    expect(screen.getByTestId(`spell-held-${ids[1]}`)).toBeInTheDocument();
  });

  it('puts the filter bar inside the fold', () => {
    render(<Harness start={ids.slice(0, 1)} cap={1} filterable />);
    expect(screen.queryByRole('searchbox')).toBeNull();
    openMoreChoices();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });
});
