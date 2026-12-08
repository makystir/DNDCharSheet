# Exhausted pick lists: report

## Bug
Ranger in the wizard: Farmer background (Animal Handling, Nature), Human Skillful (Stealth) and Versatile Skilled
(Athletics, Insight, Investigation) already held 6 of the 8 Ranger skills. The Skills step greyed them out, only
Perception and Survival could be picked, the class needs 3, so Finish stayed blocked. The same setup is the first test in
`CreationWizard.exhausted-picks.test.tsx`.

## PHB 2024 finding: silent
Searched the PDF text layer (`C:\Users\Kevin\Downloads\Players Handbook.pdf`, printed page = PDF page + 1):
- Chapter 1 "Proficiency" (printed p.13) and "Skill Proficiencies" / "Determining Skills" (p.13-14): only "The Bonus
  Doesn't Stack" (the Proficiency Bonus is never added twice). No rule for gaining the same proficiency twice.
- Chapter 2 "Note Proficiencies" (p.36) and chapter 4 Backgrounds "Parts of a Background" (p.177): no rule.
- Multiclassing proficiencies: no rule. Rules Glossary "Expertise" (p.367): "You can't have Expertise in the same
  skill proficiency more than once"; Expertise needs proficiency.
- Only feature-specific fallbacks exist: Gloom Stalker Iron Mind (p.126, a save you already have becomes Int or Cha),
  Chef (p.202, "if you don't already have it"), Keen Mind and Observant (p.205, proficiency or Expertise if you already
  have it). None is a general rule.
- The 2014 PHB had the general rule (choose a different proficiency of the same kind). No errata or Sage Advice is in
  the project.

So option 1 is a house rule: **Replacement proficiency when a list is exhausted**, `houseRules.replacementProficiency`,
ON unless `false` (absent = on, so old saves get it). Toggle: Settings > This character > House Rules.

## Design
`src/logic/proficiency-granted.ts`:
- `pickOptions(character, kind, ownList, needed, excluding, fullList?)` returns `{ options, replacementOptions,
  effectiveNeed, replacementsAllowed, note, granted }`. Own-list entries the character lacks come first. Only when they
  are fewer than `needed` and the rule is on, `replacementOptions` lists the free entries of the full list of the kind
  (all skills, all Standard Languages; tools pass every Artisan's Tools and Musical Instrument; spells get none, so a
  spell or cantrip pick never leaves its list). `effectiveNeed = min(needed, free own + free replacements)`, so the owed
  count never exceeds what can be picked; when lowered, `note` says so.
- `validPickCount` (counts own picks plus replacements up to the shortfall, duplicates once) and `acceptPick` (a
  replacement only after every free own entry is picked and while replacements remain; duplicates always refused).
- `replacementLabel` gives "Replacement: Arcana (your Ranger list has no unused skill left)".
- Storage is unchanged: replacement picks live where the pick always lived (`classes[i].skillChoices`,
  `classChoices[key]`, feat `choices.tools`), so they show as normal proficiencies. The skill tooltip label becomes
  "Ranger (class, replacement)" / "Primal Knowledge (class, replacement)" for an out-of-list pick.

## Pickers covered
| Picker | Behaviour |
|---|---|
| Class skills, initial (wizard SkillsStep, `pendingSetupChoices` -> completeness / creationOpenItems) | free class skills + replacement rows; owed = effectiveNeed |
| Multiclass skill (`multiclassPickStatus`, `setMulticlassSkill`, Level Up picker) | same, replacement rows in Choices Pending |
| Bard instruments, Monk tool, Bard multiclass instrument, Student of War tool (`choicePool`, `choiceStatus`, `setClassChoice`, wizard ClassFeaturesStep and Level Up ChoiceGroupPicker) | replacement tools from the full tool list; owed lowered when none |
| Primal Knowledge, Student of War skill, Lore Bonus Proficiencies, Otherworldly Glamour (same `choicePool`) | replacement skills |
| Crafter, Musician (`originToolPool`, `originFeatProgress`, OriginFeatChoices, background/species open items, completeness) | "Replacements (any other tool)" option group; owed lowered when none |
| Feature languages (Rogue Thieves' Cant pick, Ranger Deft Explorer) (`languagePicksStatus`) | own list is the full Standard Languages list, so owed is lowered with a note |
| Expertise (class and Deft Explorer, feats) (`expertiseStatus`) | lowered to proficient skills available, with a note (Expertise needs proficiency); not lowered while initial class skills are still owed |
| Skilled (any 3 skills or tools), creation languages (2 of 9), background tool (first in the order of authority), Weapon Mastery kinds, Skill Expert / feat pickers in FeatAllocationDialog, Retraining skill swap | already offer the full list of the kind (or are optional, like Retraining): nothing to replace with and no realistic exhaustion; unchanged |
| Spells / cantrips | never open to another list (`pickOptions` returns no replacements for 'spell'); the existing spell steps are non-blocking at Finish, so no change was needed |

## Tests
- `src/logic/__tests__/pick-options.test.ts`: the shared function for skills, tools, languages, spells; acceptPick and
  validPickCount; class skills (initial, multiclass); Bard/Monk tools; feature languages; Expertise; completeness never
  owes more than pickable; rule off lowers with a note; old saves (no flag) unchanged.
- `src/components/creation/__tests__/CreationWizard.exhausted-picks.test.tsx`: the user's Ranger case end to end (2
  class options plus replacements, replacement locked until both are picked, 3 of 3, Finish enabled, built character
  has Perception, Survival, Arcana); SkillsStep with the rule off (2 of 2 plus note, no replacements); Entertainer Bard
  with Musician and Versatile Skilled instruments (exactly 3 free instruments, 10 distinct instruments built); exhausted
  Bard picking Artisan's Tools as replacements in the Level Up picker; feature language note; Expertise note; unchanged
  Fighter.
- Updated: `class-choice-counts.test.ts` (an out-of-list Primal Knowledge pick is now refused by `setClassChoice` while
  the list has free skills, and still classified invalid when stored); `CreationWizard.test.tsx` "enforces the class
  skill cap" clicked Acrobatics, which the species helper had already given through Human Skillful, and the old
  counter counted that duplicate. It now clicks Animal Handling.
