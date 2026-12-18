// @vitest-environment jsdom
/** Play state mutators. The Play page memory is the DM's own bookkeeping, not a game rule. */
import { afterEach, describe, expect, it } from 'vitest';
import type { DmData, DmPlayRef } from '../../types/dm';
import { createCampaign, emptyDmData } from '../dm-campaign';
import {
  PLAY_HIDE_DM_ONLY_KEY,
  PLAY_LIMITS,
  clearLog,
  clearRecents,
  clearScene,
  logAsLines,
  logEvent,
  movePin,
  openCard,
  pin,
  playOf,
  readHideDmOnly,
  sceneBack,
  setLogOn,
  setScene,
  unpin,
  writeHideDmOnly,
} from '../dm-play';
const NOW = 1_700_000_000_000;
const base = (): DmData => createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: NOW });
const play = (d: DmData) => playOf(d.campaigns[0]);
const note = (id: string): DmPlayRef => ({ type: 'note', id });
describe('scene', () => {
  it('pushes the old scene on history and ignores the same place', () => {
    let d = setScene(base(), 'c1', 'a', NOW);
    expect(play(d)).toEqual({ sceneId: 'a' });
    const same = setScene(d, 'c1', 'a', NOW + 1);
    expect(same).toBe(d);
    d = setScene(d, 'c1', 'b', NOW);
    expect(play(d)).toEqual({ sceneId: 'b', history: ['a'] });
  });
  it('caps history at 50, dropping the oldest', () => {
    let d = base();
    for (let i = 0; i < 70; i++) d = setScene(d, 'c1', `p${i}`, NOW);
    expect(play(d).history).toHaveLength(PLAY_LIMITS.history);
    expect(play(d).history?.[0]).toBe('p19');
    expect(play(d).sceneId).toBe('p69');
  });
  it('goes Back and does nothing without history', () => {
    let d = setScene(setScene(base(), 'c1', 'a', NOW), 'c1', 'b', NOW);
    d = sceneBack(d, 'c1', NOW);
    expect(play(d)).toEqual({ sceneId: 'a' });
    expect(sceneBack(d, 'c1', NOW)).toBe(d);
  });
  it('clear scene keeps pins and recents', () => {
    let d = setScene(setScene(base(), 'c1', 'a', NOW), 'c1', 'b', NOW);
    d = pin(openCard(d, 'c1', note('x'), NOW), 'c1', note('y'), NOW);
    d = clearScene(d, 'c1', NOW);
    expect(play(d)).toEqual({ pins: [note('y')], recents: [note('x')] });
  });
  it('removes play and ext when the state becomes empty, and ignores unknown campaigns', () => {
    const d = clearScene(setScene(base(), 'c1', 'a', NOW), 'c1', NOW);
    expect(d.campaigns[0].ext).toBeUndefined();
    expect(setScene(base(), 'nope', 'a', NOW).campaigns[0].ext).toBeUndefined();
  });
  it('does not change its input', () => {
    const d = base();
    const frozen = JSON.stringify(d);
    setScene(d, 'c1', 'a', NOW);
    expect(JSON.stringify(d)).toBe(frozen);
  });
});
describe('recents and pins', () => {
  it('moves a reopened card to the front without repeats and caps at 30', () => {
    let d = base();
    for (let i = 0; i < 40; i++) d = openCard(d, 'c1', note(`n${i}`), NOW);
    expect(play(d).recents).toHaveLength(PLAY_LIMITS.recents);
    expect(play(d).recents?.[0]).toEqual(note('n39'));
    d = openCard(d, 'c1', note('n20'), NOW);
    expect(play(d).recents?.[0]).toEqual(note('n20'));
    expect(play(d).recents?.filter((r) => r.id === 'n20')).toHaveLength(1);
    expect(play(d).recents).toHaveLength(PLAY_LIMITS.recents);
  });
  it('tells a note from a table with the same id', () => {
    const d = openCard(openCard(base(), 'c1', note('x'), NOW), 'c1', { type: 'table', id: 'x' }, NOW);
    expect(play(d).recents).toHaveLength(2);
  });
  it('clears recents only', () => {
    let d = pin(openCard(base(), 'c1', note('x'), NOW), 'c1', note('p'), NOW);
    d = clearRecents(d, 'c1', NOW);
    expect(play(d)).toEqual({ pins: [note('p')] });
  });
  it('pins without repeats, caps at 30 and unpins', () => {
    let d = base();
    for (let i = 0; i < 35; i++) d = pin(d, 'c1', note(`n${i}`), NOW);
    expect(play(d).pins).toHaveLength(PLAY_LIMITS.pins);
    const again = pin(d, 'c1', note('n0'), NOW);
    expect(again).toBe(d);
    d = unpin(d, 'c1', note('n0'), NOW);
    expect(play(d).pins).toHaveLength(PLAY_LIMITS.pins - 1);
    expect(unpin(d, 'c1', note('n0'), NOW)).toBe(d);
  });
  it('moves pins within bounds only', () => {
    let d = pin(pin(pin(base(), 'c1', note('a'), NOW), 'c1', note('b'), NOW), 'c1', note('c'), NOW);
    expect(movePin(d, 'c1', 0, -1, NOW)).toBe(d);
    expect(movePin(d, 'c1', 2, 1, NOW)).toBe(d);
    expect(movePin(d, 'c1', 5, -1, NOW)).toBe(d);
    expect(movePin(d, 'c1', 1, 0, NOW)).toBe(d);
    d = movePin(d, 'c1', 2, -2, NOW);
    expect(play(d).pins?.map((p) => p.id)).toEqual(['c', 'a', 'b']);
    d = movePin(d, 'c1', 0, 1, NOW);
    expect(play(d).pins?.map((p) => p.id)).toEqual(['a', 'c', 'b']);
  });
});
describe('log', () => {
  it('records nothing while the log is off', () => {
    const d = logEvent(base(), 'c1', 'roll', 'Rumours: 3', NOW);
    expect(d.campaigns[0].ext).toBeUndefined();
    const opened = openCard(base(), 'c1', note('x'), NOW);
    expect(play(opened).log).toBeUndefined();
  });
  it('records scene, card and roll lines when on, and openCard logs a card line', () => {
    let d = setLogOn(base(), 'c1', true, NOW);
    d = logEvent(d, 'c1', 'scene', 'Scene: The Inn', NOW);
    d = openCard(d, 'c1', note('x'), NOW, 'Marta');
    d = logEvent(d, 'c1', 'roll', 'Rumours: row 2', NOW);
    expect(play(d).logOn).toBe(true);
    expect(play(d).log?.map((l) => l.kind)).toEqual(['scene', 'card', 'roll']);
    expect(play(d).log?.[1].text).toBe('Opened Marta');
  });
  it('caps the log at 300 and clamps text', () => {
    let d = setLogOn(base(), 'c1', true, NOW);
    for (let i = 0; i < 320; i++) d = logEvent(d, 'c1', 'card', `line ${i}`, NOW);
    expect(play(d).log).toHaveLength(PLAY_LIMITS.log);
    expect(play(d).log?.[0].text).toBe('line 20');
    d = logEvent(d, 'c1', 'card', 'y'.repeat(500), NOW);
    expect(play(d).log?.[PLAY_LIMITS.log - 1].text).toHaveLength(PLAY_LIMITS.logText);
  });
  it('turning the log off keeps the lines and stops recording; clear empties it', () => {
    let d = logEvent(setLogOn(base(), 'c1', true, NOW), 'c1', 'card', 'one', NOW);
    d = setLogOn(d, 'c1', false, NOW);
    expect(play(d).logOn).toBeUndefined();
    d = logEvent(d, 'c1', 'card', 'two', NOW);
    expect(play(d).log).toHaveLength(1);
    d = clearLog(d, 'c1', NOW);
    expect(d.campaigns[0].ext).toBeUndefined();
  });
  it('formats lines as HH:MM text', () => {
    const at = new Date(2024, 0, 2, 9, 5).getTime();
    expect(logAsLines([{ at, kind: 'card', text: 'Opened Marta' }])).toEqual(['09:05 Opened Marta']);
    expect(logAsLines(undefined)).toEqual([]);
  });
});
describe('hide DM-only switch', () => {
  afterEach(() => localStorage.removeItem(PLAY_HIDE_DM_ONLY_KEY));
  it('defaults to off and persists per device', () => {
    expect(readHideDmOnly()).toBe(false);
    writeHideDmOnly(true);
    expect(readHideDmOnly()).toBe(true);
    writeHideDmOnly(false);
    expect(readHideDmOnly()).toBe(false);
  });
});
