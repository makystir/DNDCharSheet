import { describe, it, expect } from 'vitest';
import { CHASE_COMPLICATIONS, complicationFor, ESCAPE_FACTORS } from '../../data/dmg-chase';
import { SITUATIONAL_RULES } from '../../data/situational-rules';
import type { DmChaseParticipant } from '../../types/dm';
import {
  addParticipant,
  complicationCoverage,
  createChase,
  dashLimit,
  highestPursuerPerception,
  leadPursuer,
  nextChaseRound,
  nextDashNeedsSave,
  participantFromCombatant,
  removeParticipant,
  rollComplication,
  setChaseKind,
  takeDash,
  undoDash,
  updateParticipant,
} from '../dm-chase';
import { combatantFromMonsterManual, createEncounter, addCombatants, customCombatant } from '../dm-encounter';
import { MONSTER_MANUAL_2024_LIST } from '../../data/monster-manual-2024';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { sanitizeDmData } from '../dm-sanitize';
import { saveEncounter } from '../dm-encounter';

const p = (id: string, patch: Partial<DmChaseParticipant> = {}): DmChaseParticipant => ({ id, name: id, role: 'pursuer', conMod: 0, dashes: 0, ...patch });

describe('Dash limit (DMG 2024 "Dashing")', () => {
  it('is 3 plus the Constitution modifier with a breakdown that sums to the total', () => {
    const b = dashLimit(2)!;
    expect(b.total).toBe(5);
    expect(b.components.reduce((n, c) => n + c.value, 0)).toBe(5);
    expect(dashLimit(0)!.total).toBe(3);
  });
  it('has a minimum of once', () => {
    const b = dashLimit(-4)!;
    expect(b.total).toBe(1);
    expect(b.components.reduce((n, c) => n + c.value, 0)).toBe(1);
  });
  it('is unknown until the modifier is typed in', () => {
    expect(dashLimit(null)).toBeUndefined();
    expect(nextDashNeedsSave(p('a', { conMod: null, dashes: 50 }))).toBe(false);
  });
  it('asks for the DC 10 Constitution save only past the limit', () => {
    let chase = addParticipant(createChase(), p('a', { conMod: 0 }));
    for (let i = 0; i < 3; i++) {
      expect(nextDashNeedsSave(chase.participants[0])).toBe(false);
      chase = takeDash(chase, 'a');
    }
    expect(chase.participants[0].dashes).toBe(3);
    expect(nextDashNeedsSave(chase.participants[0])).toBe(true);
    chase = undoDash(undoDash(chase, 'a'), 'a');
    expect(chase.participants[0].dashes).toBe(1);
    expect(undoDash(undoDash(chase, 'a'), 'a').participants[0].dashes).toBe(0);
  });
});

describe('chase state', () => {
  it('adds, updates and removes participants without duplicates', () => {
    let chase = addParticipant(createChase(), p('a'));
    expect(addParticipant(chase, p('a'))).toBe(chase);
    chase = updateParticipant(chase, 'a', { conMod: 3 });
    expect(chase.participants[0].conMod).toBe(3);
    expect(removeParticipant(chase, 'a').participants).toEqual([]);
  });
  it('names the pursuer closest to the quarry as the lead', () => {
    let chase = createChase();
    chase = addParticipant(chase, p('q', { role: 'quarry' }));
    chase = addParticipant(chase, p('far', { distance: 60 }));
    chase = addParticipant(chase, p('near', { distance: 15 }));
    chase = addParticipant(chase, p('unknown'));
    expect(leadPursuer(chase)?.id).toBe('near');
    expect(leadPursuer(createChase())).toBeUndefined();
  });
  it('compares the escape check with the highest pursuer Passive Perception', () => {
    let chase = createChase();
    chase = addParticipant(chase, p('a', { passivePerception: 11 }));
    chase = addParticipant(chase, p('b', { passivePerception: 14 }));
    chase = addParticipant(chase, p('q', { role: 'quarry', passivePerception: 20 }));
    expect(highestPursuerPerception(chase)).toEqual({ value: 14, of: 'b' });
    expect(highestPursuerPerception(addParticipant(createChase(), p('x')))).toBeUndefined();
  });
  it('advances the round and clears the last complication; switching table clears it too', () => {
    let chase = rollComplication(createChase(), () => 0);
    expect(chase.lastComplication).toBeDefined();
    expect(nextChaseRound(chase)).toMatchObject({ round: 2 });
    expect(nextChaseRound(chase).lastComplication).toBeUndefined();
    chase = setChaseKind(chase, 'wilderness');
    expect(chase.kind).toBe('wilderness');
    expect(chase.lastComplication).toBeUndefined();
  });
});

describe('complication tables (DMG 2024 p.54)', () => {
  it('cover every result from 1 to 12 exactly once', () => {
    for (const kind of ['urban', 'wilderness'] as const) {
      expect(complicationCoverage(kind)).toBe(12);
      const rolls = CHASE_COMPLICATIONS[kind].flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i));
      expect(rolls).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
      for (let n = 1; n <= 12; n++) expect(complicationFor(kind, n), `${kind} ${n}`).toBeDefined();
    }
  });
  it('matches printed spot checks', () => {
    expect(complicationFor('urban', 5)?.text).toContain('DC 15 Strength, Dexterity, or Charisma');
    expect(complicationFor('urban', 5)?.text).toContain('2d4 Bludgeoning');
    expect(complicationFor('urban', 6)?.text).toContain('1d4 Bludgeoning');
    expect(complicationFor('urban', 9)?.text).toBe('There is no complication.');
    expect(complicationFor('wilderness', 1)?.text).toContain('Swarm of Insects');
    expect(complicationFor('wilderness', 5)?.text).toContain('1d10 Slashing');
    expect(complicationFor('wilderness', 12)?.text).toBe('There is no complication.');
    expect(complicationFor('urban', 13)).toBeUndefined();
  });
  it('rolls within range with an injected RNG', () => {
    expect(rollComplication(createChase('urban'), () => 0).lastComplication?.roll).toBe(1);
    expect(rollComplication(createChase('urban'), () => 0.999).lastComplication?.roll).toBe(12);
    expect(rollComplication(createChase('wilderness'), () => 0.5).lastComplication?.roll).toBe(7);
    expect(rollComplication(createChase('wilderness'), () => 0.5).lastComplication?.text).toBe('There is no complication.');
  });
  it('lists the four printed Escape Factors', () => {
    expect(ESCAPE_FACTORS.map((f) => f.check)).toEqual(['Advantage', 'Advantage', 'Disadvantage', 'Disadvantage']);
  });
});

describe('participants from combatants', () => {
  it('reads Constitution and Passive Perception from a library stat block', () => {
    const e = MONSTER_MANUAL_2024_LIST.find((x) => x.name === 'Aboleth')!;
    const c = combatantFromMonsterManual(e, 'a');
    const enc = addCombatants(createEncounter('e', 'T', 1), [c]);
    const part = participantFromCombatant(c, { party: [] }, enc, [], 'pursuer');
    expect(part.conMod).toBe(e.abilities.con.mod);
    expect(part.passivePerception).toBe(e.senses.passivePerception);
  });
  it('leaves the Constitution modifier unknown for a custom-tab or manual combatant', () => {
    const c = customCombatant('x', { name: 'Thug', ac: 11, hpMax: 10, initiativeMod: 0 });
    const part = participantFromCombatant(c, { party: [] }, createEncounter('e', 'T', 1), [], 'quarry');
    expect(part).toMatchObject({ conMod: null, role: 'quarry', dashes: 0 });
  });
});

describe('saved chase', () => {
  it('round-trips and loads older encounters without one', () => {
    let data = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    let enc = createEncounter('e', 'T', 1);
    data = saveEncounter(data, 'c', enc, 2);
    expect(sanitizeDmData(JSON.parse(JSON.stringify(data))).campaigns[0].encounters[0].chase).toBeUndefined();
    let chase = addParticipant(createChase('wilderness'), p('a', { conMod: null, distance: 30, passivePerception: 12 }));
    chase = rollComplication(takeDash(chase, 'a'), () => 0);
    enc = { ...enc, chase };
    data = saveEncounter(data, 'c', enc, 3);
    expect(sanitizeDmData(JSON.parse(JSON.stringify(data))).campaigns[0].encounters[0].chase).toEqual(chase);
  });
  it('drops junk participants', () => {
    const data = createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
    const saved = saveEncounter(data, 'c', { ...createEncounter('e', 'T', 1), chase: createChase() }, 2);
    const raw = JSON.parse(JSON.stringify(saved));
    raw.campaigns[0].encounters[0].chase.participants = [{ id: '' }, 4, { id: 'a', name: 'A', role: 'quarry', conMod: 'x', dashes: -3 }];
    expect(sanitizeDmData(raw).campaigns[0].encounters[0].chase?.participants).toEqual([
      { id: 'a', name: 'A', role: 'quarry', conMod: null, dashes: 0 },
    ]);
  });
});

describe('situational rules data', () => {
  it('has Mounted, Underwater and Cover, each with a source and text', () => {
    expect(SITUATIONAL_RULES.map((r) => r.id)).toEqual(['mounted', 'underwater', 'cover']);
    for (const r of SITUATIONAL_RULES) {
      expect(r.source.length).toBeGreaterThan(0);
      expect(r.parts.length).toBeGreaterThan(0);
      for (const part of r.parts) expect(part.text.trim().length).toBeGreaterThan(0);
    }
  });
  it('prints the Cover table as in the PHB', () => {
    const cover = SITUATIONAL_RULES.find((r) => r.id === 'cover')!;
    expect(cover.table?.rows.map((r) => r[0])).toEqual(['Half', 'Three-Quarters', 'Total']);
    expect(cover.table?.rows[0][1]).toContain('+2');
    expect(cover.table?.rows[1][1]).toContain('+5');
  });
});
