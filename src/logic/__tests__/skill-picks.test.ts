import { describe, it, expect } from 'vitest';
import { dropDuplicateSkillPicks, skillsAlreadyGranted, type SkillPickDraft } from '../skill-picks';

// PHB 2024 "Proficiency Bonus": never added twice, so a duplicate skill pick is wasted.
// Acolyte grants Insight + Religion; Sage grants Arcana + History.
const draft = (over: Partial<SkillPickDraft> = {}): SkillPickDraft => ({
  backgroundId: 'acolyte',
  speciesId: 'human',
  speciesChoices: {},
  classSkills: [],
  ...over,
});

describe('skillsAlreadyGranted', () => {
  it('lists the background skills with the background named', () => {
    expect(skillsAlreadyGranted(draft())).toEqual({
      insight: 'your Acolyte background',
      religion: 'your Acolyte background',
    });
  });

  it('adds the Human Skillful and Elf Keen Senses skill', () => {
    expect(skillsAlreadyGranted(draft({ speciesChoices: { skillfulSkill: 'stealth' } })).stealth).toBe('Human: Skillful');
    expect(
      skillsAlreadyGranted(draft({ speciesId: 'elf', speciesChoices: { keenSensesSkill: 'survival' } })).survival,
    ).toBe('Elf: Keen Senses');
  });

  it('ignores a species choice whose field the species does not have', () => {
    expect(skillsAlreadyGranted(draft({ speciesId: 'dwarf', speciesChoices: { skillfulSkill: 'stealth' } })).stealth).toBeUndefined();
  });

  it('names a skill granted twice by both sources', () => {
    const out = skillsAlreadyGranted(draft({ speciesChoices: { skillfulSkill: 'insight' } }));
    expect(out.insight).toBe('your Acolyte background and Human: Skillful');
  });

  it('counts class picks unless that kind of pick is the one being edited', () => {
    const d = draft({ classSkills: ['athletics'], speciesChoices: { skillfulSkill: 'stealth' } });
    expect(skillsAlreadyGranted(d).athletics).toBe('your class skill picks');
    expect(skillsAlreadyGranted(d, 'class').athletics).toBeUndefined();
    expect(skillsAlreadyGranted(d, 'species').stealth).toBeUndefined();
    expect(skillsAlreadyGranted(d, 'species').athletics).toBe('your class skill picks');
  });

  it('is empty with no background or species', () => {
    expect(skillsAlreadyGranted(draft({ backgroundId: '', speciesId: '' }))).toEqual({});
  });
});

describe('dropDuplicateSkillPicks', () => {
  it('keeps picks that do not overlap', () => {
    const r = dropDuplicateSkillPicks(draft({ classSkills: ['athletics', 'history'] }));
    expect(r.classSkills).toEqual(['athletics', 'history']);
    expect(r.removed).toEqual([]);
  });

  it('removes class picks a new background grants and names the source', () => {
    const r = dropDuplicateSkillPicks(draft({ backgroundId: 'sage', classSkills: ['history', 'athletics'] }));
    expect(r.classSkills).toEqual(['athletics']);
    expect(r.removed).toEqual([{ skill: 'history', from: 'class', grantedBy: 'your Sage background' }]);
  });

  it('removes the species skill when the background grants it, and class picks yield to the species skill', () => {
    const r = dropDuplicateSkillPicks(
      draft({ speciesChoices: { skillfulSkill: 'insight' }, classSkills: ['insight', 'athletics'] }),
    );
    expect(r.speciesChoices).toEqual({});
    expect(r.removed.map((x) => `${x.from}:${x.skill}`)).toEqual(['species:insight', 'class:insight']);
    expect(r.classSkills).toEqual(['athletics']);
  });

  it('drops a class pick that matches a kept species skill', () => {
    const r = dropDuplicateSkillPicks(draft({ speciesChoices: { skillfulSkill: 'stealth' }, classSkills: ['stealth'] }));
    expect(r.speciesChoices).toEqual({ skillfulSkill: 'stealth' });
    expect(r.classSkills).toEqual([]);
  });

  it('collapses a repeated class pick without reporting it as removed', () => {
    const r = dropDuplicateSkillPicks(draft({ classSkills: ['athletics', 'athletics'] }));
    expect(r.classSkills).toEqual(['athletics']);
    expect(r.removed).toEqual([]);
  });
});

describe('skillsAlreadyGranted: every source together', () => {
  it('reads background, species, origin feat (Skilled / Versatile) and class picks', () => {
    const granted = skillsAlreadyGranted(
      draft({
        speciesChoices: { skillfulSkill: 'stealth' },
        originSkills: ['arcana', 'nature', 'history'],
        classSkills: ['athletics'],
      }),
    );
    expect(granted).toEqual({
      insight: 'your Acolyte background',
      religion: 'your Acolyte background',
      stealth: 'Human: Skillful',
      arcana: 'your Skilled feat picks',
      nature: 'your Skilled feat picks',
      history: 'your Skilled feat picks',
      athletics: 'your class skill picks',
    });
  });
  it('drops a class pick that a Skilled pick now grants', () => {
    const r = dropDuplicateSkillPicks(draft({ originSkills: ['athletics'], classSkills: ['athletics', 'survival'] }));
    expect(r.classSkills).toEqual(['survival']);
    expect(r.removed).toEqual([{ skill: 'athletics', from: 'class', grantedBy: 'your Skilled feat picks' }]);
  });
});