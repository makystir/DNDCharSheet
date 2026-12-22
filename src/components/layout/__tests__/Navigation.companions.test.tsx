import { describe, it, expect, afterEach, beforeEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import App from '../../../App';
import { _resetDbForTests, createCharacter, saveCharacter } from '../../../storage/character-store';
import { indexedDB } from 'fake-indexeddb';

/**
 * The Companions tab is keyed '7' and shows in the nav only once the character has a companion, mount,
 * hireling, sidekick or NPC party member (its route always works). These check that it appears then, routes on click, responds to its number
 * key and deep-links, including a sub-tab.
 */
async function seedCharacter(withCompanion = true) {
  _resetDbForTests();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('dnd-char-sheet');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
  const character = createCharacter('Router');
  await saveCharacter(
    withCompanion ? { ...character, hirelings: [{ id: 'h1', name: 'Smith', kind: 'skilled', units: 1 }] } : character,
  );
}

beforeEach(() => {
  history.replaceState(null, '', '#');
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '#');
});

/**
 * App loads the Companions page with React.lazy. Preload it so the first visit
 * in a worker does not transform the page module graph inside a findBy wait,
 * which overruns under full-suite load.
 */
beforeAll(async () => {
  await import('../../pages/CompanionsPage');
}, 60_000);

async function renderApp(withCompanion = true) {
  await seedCharacter(withCompanion);
  render(<App />);
  await screen.findByRole('heading', { name: 'Personal Details' });
}

describe('Companions tab routing', () => {
  it('shows the Companions nav item once the character has a hireling', async () => {
    await renderApp();
    expect(screen.getByRole('button', { name: /^Companions/ })).toBeInTheDocument();
  });

  it('routes to Companions on click, moving aria-current and the hash', async () => {
    await renderApp();
    fireEvent.click(screen.getByRole('button', { name: /^Companions/ }));
    await screen.findByRole('heading', { name: 'No creatures yet' });
    expect(screen.getByRole('button', { name: /^Companions/ })).toHaveAttribute('aria-current', 'page');
    expect(window.location.hash).toMatch(/^#companions/);
  });

  it('switches to Companions via its number-key shortcut (7)', async () => {
    await renderApp();
    fireEvent.keyDown(document.body, { key: '7' });
    await screen.findByRole('heading', { name: 'No creatures yet' });
    expect(screen.getByRole('button', { name: /^Companions/ })).toHaveAttribute('aria-current', 'page');
  });

  it('deep-links #companions directly', async () => {
    await seedCharacter();
    history.replaceState(null, '', '#companions');
    render(<App />);
    await screen.findByRole('heading', { name: 'No creatures yet' });
    expect(window.location.hash).toMatch(/^#companions/);
  });

  it('deep-links a legacy sub-tab (#companions/hirelings) to People, Hirelings filter', async () => {
    await seedCharacter();
    history.replaceState(null, '', '#companions/hirelings');
    render(<App />);
    await screen.findByRole('tab', { name: 'People', selected: true });
    expect(screen.getByRole('button', { name: /^Hirelings \(/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('Companions nav item is hidden until there is someone to track', () => {
  it('leaves the nav item out for a character with no companion, mount, hireling, sidekick or NPC', async () => {
    await renderApp(false);
    expect(screen.queryByRole('button', { name: /^Companions/ })).toBeNull();
    // Its number key is inert while the item is hidden.
    fireEvent.keyDown(document.body, { key: '7' });
    expect(window.location.hash).not.toMatch(/^#companions/);
  });
  it('keeps the hash route working when typed or linked, and shows the item while the page is open', async () => {
    await seedCharacter(false);
    history.replaceState(null, '', '#companions');
    render(<App />);
    await screen.findByRole('heading', { name: 'No creatures yet' });
    expect(window.location.hash).toMatch(/^#companions/);
    expect(screen.getByRole('button', { name: /^Companions/ })).toHaveAttribute('aria-current', 'page');
  });
  it('the Overview link "Add a companion, mount or hireling" opens the Companions page', async () => {
    await renderApp(false);
    const link = await screen.findByRole('link', { name: 'Add a companion, mount or hireling' });
    expect(link).toHaveAttribute('href', '#companions/creatures');
    expect(screen.getByTestId('overview-companions-link')).toHaveTextContent('Allies and companions');
    history.replaceState(null, '', '#companions/creatures');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await screen.findByRole('heading', { name: 'No creatures yet' });
  });
  it('lists who is tracked on the Overview once a companion exists', async () => {
    await renderApp(true);
    expect(screen.getByTestId('overview-companions-link')).toHaveTextContent('Smith');
    expect(screen.getByRole('link', { name: 'Open Companions' })).toHaveAttribute('href', '#companions');
  });
});

describe('Command palette reaches the hidden Companions page', () => {
  it('"Add a companion, mount or hireling" in the palette opens Companions', async () => {
    await renderApp(false);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open command palette' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: 'add a companion' } });
    fireEvent.click(within(dialog).getByText('Add a companion, mount or hireling'));
    await screen.findByRole('heading', { name: 'No creatures yet' });
    expect(window.location.hash).toMatch(/^#companions/);
  });
  it('"Go to Companions" is found by the palette even while the nav item is hidden', async () => {
    await renderApp(false);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open command palette' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    fireEvent.change(screen.getByTestId('command-palette-input'), { target: { value: 'companions' } });
    fireEvent.click(within(dialog).getByText('Go to Companions'));
    await screen.findByRole('heading', { name: 'No creatures yet' });
  });
});
