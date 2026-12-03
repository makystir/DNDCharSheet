import { describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import { CombatStatusStrip } from '../CombatStatusStrip';
import { OverviewVitals } from '../../pages/character/OverviewVitals';
import { createCharacter } from '../../../storage/character-store';
import { passiveSkillBreakdown } from '../../../logic/passive-checks';
import type { Character } from '../../../types/character';
import { quickRules } from '../../../logic/quick-rules';
import { SITUATIONAL_RULES } from '../../../data/situational-rules';

afterEach(cleanup);

// A level 5 Wizard with Int 16 (+3) and Wis 10 (+0): Investigation 10 + 3 (+ proficiency if trained), Insight 10 + 0.
function wizard(): Character {
  return {
    ...createCharacter('Tester'),
    level: 5,
    classes: [{ id: 'wizard', level: 5 }],
    abilities: { str: 10, dex: 12, con: 12, int: 16, wis: 10, cha: 10 },
  };
}

describe('passive Insight and Investigation (O08)', () => {
  it('shows both on the Combat strip with breakdown tooltips', () => {
    const c = wizard();
    render(<CombatStatusStrip character={c} />);
    const insight = passiveSkillBreakdown(c, 'insight');
    const investigation = passiveSkillBreakdown(c, 'investigation');
    expect(screen.getByTestId('strip-passive-insight')).toHaveTextContent(String(insight.total));
    expect(screen.getByTestId('strip-passive-investigation')).toHaveTextContent(String(investigation.total));
    fireEvent.focus(screen.getByRole('button', { name: /^Passive Investigation:/ }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Base');
    expect(screen.getByRole('tooltip')).toHaveTextContent(`= ${investigation.total}`);
  });

  it('shows both on the Overview vitals next to Passive Perception', () => {
    const c = wizard();
    render(<OverviewVitals character={c} onChange={() => {}} />);
    expect(screen.getByText('Passive Perception')).toBeInTheDocument();
    expect(screen.getByTestId('vital-passive-insight')).toHaveTextContent(String(passiveSkillBreakdown(c, 'insight').total));
    expect(screen.getByTestId('vital-passive-investigation')).toHaveTextContent(
      String(passiveSkillBreakdown(c, 'investigation').total),
    );
  });
});

describe('situational rules in the player Quick rules (O07)', () => {
  it('lists mounted combat, underwater combat and cover from the shared data', () => {
    const rules = quickRules();
    for (const s of SITUATIONAL_RULES) {
      const rule = rules.find((r) => r.id === `situational:${s.id}`);
      expect(rule, s.id).toBeDefined();
      const text = rule!.content.sections.map((x) => x.text).join(' ');
      for (const part of s.parts) expect(text).toContain(part.text);
      expect(rule!.content.sections.at(-1)).toEqual({ label: 'Source', text: s.source });
    }
  });
});
