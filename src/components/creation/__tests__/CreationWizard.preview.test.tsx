import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { CreationWizard } from '../CreationWizard';
import type { Character } from '../../../types/character';
import { createCharacter } from '../../../storage/character-store';
import { goTo, next, toSkills, toAfterAbilities, setCompleteFeaturePicks } from '../../../test-utils/wizard-driver';

// buildCharacter() starts from createCharacter(), so its call count is the number of preview builds.
vi.mock('../../../storage/character-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../storage/character-store')>();
  return { ...actual, createCharacter: vi.fn(actual.createCharacter) };
});

afterEach(() => {
  cleanup();
  setCompleteFeaturePicks(false);
});

const builds = () => vi.mocked(createCharacter).mock.calls.length;

describe('CreationWizard preview character (one build per render)', () => {
  it('builds the preview character at most once per render on the Review and Class Features steps', () => {
    render(<CreationWizard onComplete={vi.fn()} onCancel={vi.fn()} />);
    toSkills('cleric');
    toAfterAbilities(9);
    // On Spells: Next goes to Details, then Review. Each press renders the new step once.
    for (const heading of [/Alignment & Details/, /Review/]) {
      const before = builds();
      goTo(heading, () => fireEvent.click(screen.getByRole('button', { name: /^(Next|Finish)$/ })));
      // The step change re-renders once (a render-time state fix-up may add one more).
      expect(builds() - before).toBeLessThanOrEqual(2);
    }
  });

  it('the shared preview is never mutated: revisiting steps leaves the finished character unchanged', () => {
    const finish = (detour: boolean): Character => {
      setCompleteFeaturePicks(true);
      const onComplete = vi.fn();
      render(<CreationWizard onComplete={onComplete} onCancel={vi.fn()} />);
      toSkills('fighter');
      toAfterAbilities(9);
      goTo(/Review/);
      if (detour) {
        // Back through every step and forward again: each render builds its own preview.
        for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Back' }));
        next();
        next();
        next();
        goTo(/Review/);
      }
      fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
      const done = onComplete.mock.calls[0][0] as Character;
      cleanup();
      return done;
    };
    // Generated ids (character and item uuids) and timestamps (also in log entries) differ between two runs by design.
    const strip = (c: Character) =>
      JSON.parse(
        JSON.stringify({ ...c, createdAt: 0, updatedAt: 0 }).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'uuid')
          .replace(/"timestamp":\d+/g, '"timestamp":0'),
      );
    const straight = finish(false);
    const detoured = finish(true);
    expect(strip(detoured)).toEqual(strip(straight));
  });
});