import { fireEvent, screen, within } from '@testing-library/react';

/**
 * Finish the Species step the way a player must: pick the species, answer every
 * sub-choice ("choose…" selects: lineage, ancestry, size, skill, spellcasting
 * ability) and pick the two creation languages. Next stays disabled until then.
 */
export function chooseSpecies(id: string, languages: string[] = ['Elvish', 'Dwarvish']): void {
  fireEvent.change(screen.getByLabelText('Species'), { target: { value: id } });
  for (const select of document.querySelectorAll<HTMLSelectElement>('select[id^="wiz-species-"]')) {
    if (select.value !== '') continue;
    const first = [...select.options].find((o) => o.value !== '' && !o.disabled);
    if (first) fireEvent.change(select, { target: { value: first.value } });
  }
  for (const language of languages) {
    const box = screen.getByRole('checkbox', { name: language }) as HTMLInputElement;
    if (!box.checked) fireEvent.click(box);
  }
}
/** On the Skills step: tick class skills until the counter reads "N of N chosen". */
export function pickClassSkills(): void {
  for (let guard = 0; guard < 20; guard++) {
    const m = /(\d+) of (\d+)/.exec(screen.getByTestId('skills-counter').textContent ?? '');
    if (!m || Number(m[1]) >= Number(m[2])) return;
    const box = screen
      .getAllByRole('checkbox')
      .find((b) => !(b as HTMLInputElement).checked && !(b as HTMLInputElement).disabled);
    if (!box) return;
    fireEvent.click(box);
  }
}

/**
 * On the Class Features step: make every pick the class asks for (Fighting Style,
 * Divine / Primal Order, Invocations, Bard instruments, Monk tool, Expertise, one feature language, Weapon
 * Mastery from the suggested package weapons), so Finish is no longer blocked.
 */
export function completeFeatures(): void {
  const style = screen.queryByTestId('features-fighting-style');
  if (style) fireEvent.click(within(style).getAllByRole('radio')[0]);
  for (const section of screen.queryAllByTestId(/^features-(cleric|druid|warlock|bard|monk)\./)) {
    for (let guard = 0; guard < 10; guard++) {
      const m = /(\d+) of (\d+) chosen/.exec(section.textContent ?? '');
      if (!m || Number(m[1]) >= Number(m[2])) break;
      const input = within(section)
        .queryAllByRole('radio')
        .concat(within(section).queryAllByRole('checkbox'))
        .find((i) => !(i as HTMLInputElement).checked && !(i as HTMLInputElement).disabled);
      if (!input) break;
      fireEvent.click(input);
    }
  }
  const expertise = screen.queryByTestId('features-expertise');
  if (expertise) {
    for (const box of within(expertise).queryAllByRole('checkbox').slice(0, 2)) fireEvent.click(box);
  }
  const language = screen.queryByLabelText('Goblin (feature)');
  if (language && !(language as HTMLInputElement).checked) fireEvent.click(language);
  const mastery = screen.queryByTestId('features-weapon-mastery');
  if (mastery) {
    for (let guard = 0; guard < 6; guard++) {
      const add = within(mastery).queryAllByRole('button', { name: /^Add [A-Z]/ })[0];
      if (!add) break;
      fireEvent.click(add);
    }
  }
}

/**
 * Finish a Magic Initiate pick (Acolyte, Guide, Sage): the spellcasting ability, two cantrips and one
 * level 1 spell from the first rows of its lists (PHB 2024 p.201). Does nothing for other feats.
 */
export function completeOriginSpells(source = 'background'): void {
  const box = document.querySelector<HTMLElement>(`[data-testid="origin-feat-${source}"]`);
  if (!box) return;
  const ability = within(box).queryByLabelText(/spellcasting ability/);
  if (!ability) return;
  fireEvent.change(ability, { target: { value: 'wis' } });
  const lists = within(box).queryAllByRole('list', { name: 'Spell choices' });
  [2, 1].forEach((count, i) => {
    const list = lists[i];
    if (!list) return;
    for (const checkbox of within(list).queryAllByRole('checkbox').slice(0, count)) fireEvent.click(checkbox);
  });
}

/** Choose a background and finish its Magic Initiate picks, when it has any. */
export function chooseBackground(id: string): void {
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: id } });
  completeOriginSpells();
}