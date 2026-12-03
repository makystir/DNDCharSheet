import { describe, it, expect } from 'vitest';
import { BLANK_CHARACTER, CURRENT_VERSION } from '../../types/character';
import type { Character } from '../../types/character';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { addBastion, bastionsOf, recordBastionTurn, MAX_BASTION_LOG, MAX_BASTION_FACILITIES } from '../dm-bastion';
import { facilityFromCatalog, basicFacility } from '../dm-bastion-facilities';
import {
  addPlayerFacility,
  bastionOf,
  bastionsEnabled,
  recordPlayerBastionTurn,
  removePlayerFacility,
  restorePlayerFacility,
  setPlayerFacilityNote,
  updatePlayerBastion,
} from '../player-bastion';
import { sanitizePlayerBastion } from '../bastion-sanitize';
import { validateSharedPayload } from '../share-validate';

function char(overrides: Partial<Character> = {}): Character {
  return { ...structuredClone(BLANK_CHARACTER), _v: CURRENT_VERSION, id: 'x', name: 'Aric', level: 7, ...overrides };
}

describe('player Bastion (O29)', () => {
  it('is off by default and a save without the field has no Bastion', () => {
    expect(bastionsEnabled(char())).toBe(false);
    expect(char().bastion).toBeUndefined();
    expect(bastionOf(char()).facilities).toEqual([]);
    expect(bastionsEnabled(char({ houseRules: { bastions: true } }))).toBe(true);
  });

  it('edits name, defenders and hirelings with the DM side caps', () => {
    const c = updatePlayerBastion(char(), { name: 'Keep', defenders: 5000, hirelings: 'Cook' });
    expect(c.bastion).toMatchObject({ name: 'Keep', defenders: 999, hirelings: 'Cook' });
    expect(updatePlayerBastion(c, { defenders: -3 }).bastion?.defenders).toBe(0);
  });

  it('adds facilities from the DMG catalog, notes them, removes and restores them', () => {
    const f = facilityFromCatalog('armory', 'f1');
    expect(f).toBeDefined();
    let c = addPlayerFacility(char(), f!);
    c = addPlayerFacility(c, f!);
    expect(c.bastion?.facilities).toHaveLength(1);
    c = addPlayerFacility(c, basicFacility('Bedroom', 'cramped', 'f2'));
    c = setPlayerFacilityNote(c, 'f1', 'Stocked');
    expect(c.bastion?.facilities[0].note).toBe('Stocked');
    const removed = c.bastion!.facilities[0];
    c = removePlayerFacility(c, 'f1');
    expect(c.bastion?.facilities.map((x) => x.id)).toEqual(['f2']);
    c = restorePlayerFacility(c, removed, 0);
    expect(c.bastion?.facilities.map((x) => x.id)).toEqual(['f1', 'f2']);
  });

  it('caps facilities like the DM side', () => {
    let c = char();
    for (let i = 0; i < MAX_BASTION_FACILITIES + 5; i++) c = addPlayerFacility(c, basicFacility('Bedroom', 'cramped', `f${i}`));
    expect(c.bastion?.facilities).toHaveLength(MAX_BASTION_FACILITIES);
  });

  it('counts a turn, applies Defenders lost and gained, and caps the log', () => {
    let c = updatePlayerBastion(char(), { defenders: 3 });
    c = recordPlayerBastionTurn(c, { id: 't1', now: 10, maintain: true, orders: [], defendersLost: 1, defendersGained: 2 });
    expect(c.bastion?.turns).toBe(1);
    expect(c.bastion?.defenders).toBe(4);
    expect(c.bastion?.log[0]).toMatchObject({ id: 't1', day: null, maintain: true, defendersLost: 1 });
    for (let i = 0; i < MAX_BASTION_LOG + 10; i++) c = recordPlayerBastionTurn(c, { id: `n${i}`, now: i, maintain: true, orders: [] });
    expect(c.bastion?.log).toHaveLength(MAX_BASTION_LOG);
    expect(c.bastion?.turns).toBe(MAX_BASTION_LOG + 11);
  });

  it('matches the DM side: the same turn changes Defenders identically', () => {
    const input = { id: 't', now: 5, maintain: true, orders: [], defendersLost: 2, defendersGained: 1 };
    const player = recordPlayerBastionTurn(updatePlayerBastion(char(), { defenders: 4 }), input);
    let data = createCampaign(emptyDmData(), { id: 'c1', name: 'Camp', now: 1 });
    data = addBastion(data, 'c1', { id: 'b1', name: 'B', ownerName: 'A', now: 1 });
    const dm = bastionsOf(
      recordBastionTurn(
        { ...data, campaigns: data.campaigns.map((c) => ({ ...c, ext: { ...c.ext, bastions: bastionsOf(c).map((b) => ({ ...b, defenders: 4 })) } })) },
        'c1',
        'b1',
        input,
      ).campaigns[0],
    )[0];
    expect(player.bastion?.defenders).toBe(dm.defenders);
  });

  it('sanitizes untrusted input', () => {
    expect(sanitizePlayerBastion(undefined)).toBeUndefined();
    expect(sanitizePlayerBastion('x')).toBeUndefined();
    expect(sanitizePlayerBastion([])).toBeUndefined();
    const s = sanitizePlayerBastion({
      name: 5,
      defenders: 'many',
      hirelings: { a: 1 },
      facilities: [{ id: 'a', name: 'Garden', kind: 'weird' }, { id: 'a', name: 'dup' }, { name: 'no id' }, 7],
      turns: -4,
      log: [{ id: 'l1', maintain: true }, { nope: true }],
    });
    expect(s).toMatchObject({ name: 'Bastion', defenders: 0, hirelings: '', turns: 0 });
    expect(s?.facilities).toHaveLength(1);
    expect(s?.facilities[0]).toMatchObject({ id: 'a', kind: 'special' });
    expect(s?.log).toHaveLength(1);
  });

  it('loads old share codes unchanged and sanitizes a hostile Bastion', () => {
    const old = validateSharedPayload(JSON.stringify(char()));
    expect(old.ok).toBe(true);
    if (old.ok) expect(old.character).not.toHaveProperty('bastion');
    const bad = validateSharedPayload(JSON.stringify({ ...char(), bastion: 'oops' }));
    expect(bad.ok).toBe(true);
    if (bad.ok) expect(bad.character).not.toHaveProperty('bastion');
    const good = validateSharedPayload(JSON.stringify({ ...char(), bastion: { name: 'Keep', defenders: 2, facilities: [], turns: 3, log: [] } }));
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.character.bastion).toMatchObject({ name: 'Keep', defenders: 2, turns: 3 });
  });
});
