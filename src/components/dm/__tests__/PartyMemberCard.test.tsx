import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { PartyMemberCard } from '../PartyMemberCard';
import { memberStats } from '../../../logic/dm-campaign';
import { createCharacter } from '../../../storage/character-store';
import { TABLE_CARD_FIELDS } from '../../../logic/table-card';
import type { DmPartyMember } from '../../../types/dm';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderCard(member: DmPartyMember) {
  const stats = memberStats(member)!;
  return render(<PartyMemberCard member={member} stats={stats} onUpdate={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} now={1_000_000} />);
}

const imported: DmPartyMember = {
  id: 'm1',
  name: 'Mira',
  source: 'imported',
  character: { ...createCharacter('Mira'), level: 5 },
  addedAt: 1,
  updatedAt: 1_000_000,
};

describe('DM Party member card: Table card', () => {
  it('shows every table field for a shared character, with breakdown tooltips on the numbers', () => {
    renderCard(imported);
    const card = screen.getByTestId('party-table-card');
    expect(screen.getByText('Table card')).toBeInTheDocument();
    // The one constant drives the list: AC, HP max, speed, passives, languages, darkvision, proficiency bonus, size.
    for (const { id, label } of TABLE_CARD_FIELDS) {
      if (id === 'spellSaveDc' || id === 'spellAttack') continue; // one field per spellcasting class; none for this character
      expect(within(card).getByText(label)).toBeInTheDocument();
    }
    expect(within(card).getByRole('button', { name: /^AC:/ })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^Proficiency bonus:/ })).toBeInTheDocument();
  });

  it('Copy as text copies the card as plain lines', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
    vi.stubGlobal('ClipboardItem', undefined);
    renderCard(imported);
    fireEvent.click(screen.getByRole('button', { name: 'Copy as text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const lines = String(writeText.mock.calls[0][0]).split('\n');
    expect(lines[0]).toBe('Mira');
    expect(lines).toContain('Proficiency bonus: +3');
    expect(await screen.findByText('Table card copied as text.')).toBeInTheDocument();
  });

  it('is not shown for a member entered by hand (there is no full sheet to read)', () => {
    renderCard({
      id: 'm2',
      name: 'Hand',
      source: 'manual',
      manual: { classLabel: 'Rogue 4', level: 4, ac: 15, hpMax: 30, hpCurrent: 30, passivePerception: 12, passiveInsight: 10, passiveInvestigation: 10, spellSaveDc: null, speed: 30, darkvisionFt: 0, languages: [], conditions: [] },
      addedAt: 1,
      updatedAt: 1,
    });
    expect(screen.queryByTestId('party-table-card')).toBeNull();
  });
});