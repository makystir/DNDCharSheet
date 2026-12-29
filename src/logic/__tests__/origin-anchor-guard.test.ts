import { describe, it, expect } from 'vitest';
import { ORIGIN_ANCHORS } from '../completeness';
import { ANCHOR_TO_BLOCK } from '../origin-summary';
import { TARGETS } from './completeness-anchor-targets';

/**
 * Guard for the compact Origin choices card: a deep link (Assistant "Change in Origin choices", "Finish setting
 * up", fix-* anchors) opens the owed block only when its anchor is in ANCHOR_TO_BLOCK. An anchor that points at
 * the card but has no entry would silently open nothing, so every such anchor must be mapped.
 */
describe('Origin choices anchors map to a block', () => {
  // Every anchor the completeness model can aim at the card: the identity anchors the Origin items use
  // (ORIGIN_ANCHORS) plus every anchor whose target is OriginBlock.tsx in the shared anchor-target table.
  const fromTargets = TARGETS.filter((t) => t.file === 'pages/character/OriginBlock.tsx').flatMap((t) =>
    t.match.source.replace(/^\^\(?/, '').replace(/\)?\$$/, '').split('|'),
  );
  const anchors = [...new Set([...Object.values(ORIGIN_ANCHORS), ...fromTargets])];

  it('finds the anchors to check', () => {
    expect(anchors.length).toBeGreaterThanOrEqual(6);
  });

  it.each(anchors)('anchor "%s" is mapped in ANCHOR_TO_BLOCK', (anchor) => {
    expect(
      ANCHOR_TO_BLOCK[anchor],
      `Origin choices anchor "${anchor}" has no entry in ANCHOR_TO_BLOCK (src/logic/origin-summary.ts): a deep link to it would open no block`,
    ).toBeDefined();
  });

  it('has no mapped anchor that nothing targets', () => {
    const stale = Object.keys(ANCHOR_TO_BLOCK).filter((a) => !anchors.includes(a));
    expect(stale, `ANCHOR_TO_BLOCK entries no completeness anchor targets: ${stale.join(', ')}`).toEqual([]);
  });
});
