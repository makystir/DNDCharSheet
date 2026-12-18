/**
 * Play page memory (`ext.play`): the sanitizer and the pack export. The Play state is the DM's own bookkeeping, not a
 * game rule, so no rulebook applies.
 */
import { describe, expect, it } from 'vitest';
import type { DmData } from '../../types/dm';
import { createCampaign, emptyDmData } from '../dm-campaign';
import { exportCampaignPack } from '../dm-pack-export';
import { PLAY_LIMITS, playOf, setScene } from '../dm-play';
import { parseDmData, sanitizeDmData, sanitizeExt, sanitizePlay } from '../dm-sanitize';
const NOW = 1_700_000_000_000;
const withCampaign = (): DmData => createCampaign(emptyDmData(), { id: 'c1', name: 'Test', now: NOW });
describe('sanitizePlay', () => {
  it('leaves an old save without play unchanged', () => {
    expect(sanitizeExt(undefined)).toBeUndefined();
    expect(sanitizeExt({})).toBeUndefined();
    expect(sanitizeExt({ play: 'junk' })).toBeUndefined();
    expect(sanitizeExt({ play: {} })).toBeUndefined();
    expect(sanitizeExt({ clock: undefined, threads: [] })).toBeUndefined();
    const data = sanitizeDmData(JSON.parse(JSON.stringify(withCampaign())));
    expect(data.campaigns[0].ext).toBeUndefined();
  });
  it('keeps a lone play state as a non-empty ext', () => {
    expect(sanitizeExt({ play: { sceneId: 'inn' } })).toEqual({ play: { sceneId: 'inn' } });
  });
  it('drops malformed and duplicate refs and unknown types', () => {
    const play = sanitizePlay({
      pins: [{ type: 'note', id: 'a' }, { type: 'note', id: 'a' }, { type: 'bogus', id: 'b' }, { type: 'table' }, null, 'x', { type: 'thread', id: '' }, { type: 'encounter', id: 'e' }],
      recents: [{ type: 'table', id: 't' }, 5],
    });
    expect(play?.pins).toEqual([{ type: 'note', id: 'a' }, { type: 'encounter', id: 'e' }]);
    expect(play?.recents).toEqual([{ type: 'table', id: 't' }]);
  });
  it('applies the caps', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ type: 'note', id: `n${i}` }));
    const play = sanitizePlay({
      history: Array.from({ length: 80 }, (_, i) => `h${i}`),
      pins: many(60),
      recents: many(60),
      log: Array.from({ length: 400 }, (_, i) => ({ at: i, kind: 'card', text: `line ${i}` })),
    });
    expect(play?.history).toHaveLength(PLAY_LIMITS.history);
    expect(play?.history?.[PLAY_LIMITS.history - 1]).toBe('h79');
    expect(play?.pins).toHaveLength(PLAY_LIMITS.pins);
    expect(play?.recents).toHaveLength(PLAY_LIMITS.recents);
    expect(play?.log).toHaveLength(PLAY_LIMITS.log);
    expect(play?.log?.[PLAY_LIMITS.log - 1].text).toBe('line 399');
  });
  it('clamps log text and drops bad log entries', () => {
    const play = sanitizePlay({ log: [{ at: 1, kind: 'scene', text: 'x'.repeat(500) }, { at: 2, kind: 'nope', text: 'a' }, { at: 3, kind: 'roll', text: '   ' }, 'junk'] });
    expect(play?.log).toHaveLength(1);
    expect(play?.log?.[0].text).toHaveLength(PLAY_LIMITS.logText);
  });
  it('keeps logOn only when it is exactly true', () => {
    expect(sanitizePlay({ sceneId: 'a', logOn: true })?.logOn).toBe(true);
    expect(sanitizePlay({ sceneId: 'a', logOn: 'true' })?.logOn).toBeUndefined();
    expect(sanitizePlay({ sceneId: 'a', logOn: 1 })?.logOn).toBeUndefined();
    expect(sanitizePlay({ logOn: false })).toBeUndefined();
  });
  it('does not prune dangling ids', () => {
    expect(sanitizePlay({ sceneId: 'gone', pins: [{ type: 'note', id: 'gone' }] })).toEqual({ sceneId: 'gone', pins: [{ type: 'note', id: 'gone' }] });
  });
});
describe('Play state round trip and pack export', () => {
  it('survives the store sanitizer and a JSON round trip', () => {
    const data = setScene(setScene(withCampaign(), 'c1', 'a', NOW), 'c1', 'b', NOW);
    const parsed = parseDmData(JSON.stringify(data));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(playOf(parsed.data.campaigns[0])).toEqual({ sceneId: 'b', history: ['a'] });
  });
  it('is not part of a campaign pack export', () => {
    const data = setScene(withCampaign(), 'c1', 'a', NOW);
    const out = exportCampaignPack(data, 'c1', { now: NOW });
    expect(out).toBeDefined();
    expect(out?.json ?? '').not.toContain('"play"');
    expect(out?.json ?? '').not.toContain('sceneId');
  });
});
