import { describe, it, expect } from 'vitest';
import { createCampaign, emptyDmData } from '../../../logic/dm-campaign';
import { setRule } from '../../../logic/dm-rules';
import { buildDmEntities } from '../dmIndex';
import { buildSearchIndex } from '../searchIndex';
import { DM_SHORTCUT_GROUPS } from '../../../config/shortcuts';
const data = () => createCampaign(emptyDmData(), { id: 'c', name: 'C', now: 1 });
describe('Bastions page in the palette and shortcuts', () => {
  const pageIds = (d: ReturnType<typeof data>) =>
    buildSearchIndex(undefined, true, buildDmEntities(d))
      .filter((e) => e.type === 'page')
      .map((e) => e.id);
  it('has no "Go to Bastions" entry while the rule is off', () => {
    expect(pageIds(data())).not.toContain('dm-page-bastion');
    expect(pageIds(data())).toContain('dm-page-reference');
  });
  it('adds the entry while the rule is on', () => {
    expect(pageIds(setRule(data(), 'c', 'bastions', true, 2))).toContain('dm-page-bastion');
  });
  it('lists the page key in the shortcuts overlay and marks it as rule-gated', () => {
    const row = DM_SHORTCUT_GROUPS[0].shortcuts.find((s) => s.keys === 'b');
    expect(row?.description).toContain('Go to Bastions');
    expect(row?.description).toContain('optional rule');
  });
});
