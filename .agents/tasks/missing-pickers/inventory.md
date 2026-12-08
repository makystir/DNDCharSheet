# Missing pickers: inventory

Base HEAD 8fe768b. Inventory only; nothing was built. Sources: `Docs\PlayersHandbook.md` (line numbers `L`), PHB PDF text layer and page images (printed page = PDF page + 1) where the OCR was damaged, app code read in this step, and the earlier audits (`proficiency-duplicates\report.md`, `assistant-audit\*`).

Status words: **Missing** (no picker, or a free-text box that checks nothing), **Wizard-only** (picker only in the creation wizard), **Exists** (picker on the sheet or Level Up).
Slices: a later-feat spell picks; b Mystic Arcanum and Magical Secrets; c Weapon Master; d1 other pickers in Level Up or Character > Class and Features; d2 other pickers on the Spells page; d3 Personal Details or origin.
"Decision" = a rule or scope question the owner should answer before building.

## 1. The four known items, checked

| # | Item | Result |
|---|---|---|
| 1 | Later-feat spell picks | Confirmed Missing. See rows A1-A4. `FeatAllocationDialog` collects ability, skills, tools and Expertise only (header comment: "Spell, damage-type and weapon choices ... stay in the feat description"). |
| 2 | Mystic Arcanum | **Not missing.** A picker exists: Spells > Summary, "Mystic Arcanum" card (`SpellsPage.tsx` ~L912-960), one Warlock-spell dropdown per arcanum level, expended tick, anchor `mystic-arcanum`, owed item in Level Up (`spell-picks-pending.ts`). Real gaps remain, rows B1-B3. |
| 3 | Magical Secrets | **Not missing.** PHB 2024 (L2828-2830, printed ~p.57): new prepared spells, and replacements, may come from the Bard, Cleric, Druid and Wizard lists; cantrips stay Bard-only. The app matches (`spellListClassIds`, `classSpellListClassIds`, cantrips use `cantripListClassIds`). Nothing to build. |
| 4 | Weapon Master | Confirmed Missing. The feat exists (`data/feats.ts` L875-890, PHB L9056-9062) and lists `weapon-mastery-kind` in `choices`, but nothing reads it. See row C1. |

## 2. Inventory

Only choices the book requires a player to make and that are stored state. Per-use choices (Rage of the Wilds animal, Divine Fury type, Starry Form constellation, Steps of the Fey effect, Wild Magic Surge effect, Maneuver use, Elemental Epitome's per-turn resistance L4771, Divine Intervention spell) are made at the table and need no stored pick; they are listed in section 3.

### Missing or Wizard-only

| ID | Choice | Book basis | Level | Where made today | Status | Proposed home | Slice | Decision? |
|---|---|---|---|---|---|---|---|---|
| A1 | Magic Initiate in a feat slot: spell list (Cleric, Druid or Wizard, different list per copy), 2 cantrips, 1 level 1 spell, spellcasting ability (Int, Wis or Cha) | PHB L8506-8518 (printed ~p.201), Repeatable L8518 | feat slot (4+) | Origin feat (background or Versatile): wizard and Personal Details card. Feat slot: none. `FeatSelection.choices.spells` and `granted-spells.ts` already read the picks. | Missing | Level Up, feat dialog (`FeatAllocationDialog`) | a | No |
| A2 | Fey Touched: one level 1 Divination or Enchantment spell (Misty Step fixed); ability = the ability increased | PHB L8698 | feat slot | none | Missing | Level Up, feat dialog | a | Decision: `featSources` only builds sources for Magic Initiate, so Misty Step, the chosen spell, the free casts and the ability are not shown on the Spells page. Build the source with the picker? (Recommended yes.) |
| A3 | Shadow-Touched: one level 1 Illusion or Necromancy spell (Invisibility fixed); ability = the ability increased | PHB L8922 | feat slot | none | Missing | Level Up, feat dialog | a | Same as A2 |
| A4 | Ritual Caster: a number of level 1 Ritual spells equal to Proficiency Bonus; one more each time the bonus rises (levels 5, 9, 13, 17); ability = the ability increased; Quick Ritual | PHB L8892, rest of the sentence read on PDF p.206 text layer (printed p.207): "spellcasting ability is the ability increased by this feat. Whenever your Proficiency Bonus increases thereafter, you can add an additional level 1 spell with the Ritual tag" | feat slot, then 5, 9, 13, 17 | none | Missing | Level Up, feat dialog, plus an owed item when the bonus rises | a | Decision: the later growth is a new owed pick with no slot; counts in the badge and Assistant? Quick Ritual casting is already deferred (FUTURE O06). |
| A5 | Telekinetic (Mage Hand fixed) and Telepathic (Detect Thoughts fixed): no pick, ability = ability increased | PHB L9024, L9040 | feat slot | no pick | No picker needed, but the fixed spells are not shown as granted spells | Spells page granted card | a | Decision: include these fixed grants with slice a? They need no UI input. |
| B1 | Mystic Arcanum: duplicate check | PHB L6886-6894 (printed ~p.154); duplicates report "Left open" requires `proficienciesAlreadyGranted(character,'spell',...)` | Warlock 11, 13, 15, 17 | Spells > Summary card. The dropdown lists all Warlock spells of that level and checks no other source (the shared helper has no arcanum source either). | Exists, gap | Spells page | b | No |
| B2 | Mystic Arcanum for a Warlock who is not the primary class | same | Warlock 11+ | `mysticArcanumLevels` uses `casterKind(character)` (primary class) and `MYSTIC_ARCANUM_LEVELS[character.level]` (total level), and the card's options come from the primary class list. A Fighter 5 / Warlock 11 never sees the card, while `pendingSpellPicks` (uses the Warlock entry level) still reports the arcanum as owed, so the badge cannot be cleared. | Missing for multiclass | Spells page | b | No |
| B3 | Mystic Arcanum replace on level gain | L6894 | each Warlock level | The dropdown can be changed any time (no level gate) | Exists | | | No |
| C1 | Weapon Master: one kind of Simple or Martial weapon with proficiency; may change after a Long Rest | PHB L9056-9062 | feat slot (4+) | none. `characterMasteryCap` sums class counts only; `data/weapon-mastery.ts` says feats are not modelled; a Wizard or Monk shows every mastery locked. | Missing | Level Up feat dialog or Combat chooser | c | Decision: add 1 to the shared cap (as multiclass does, flagged ambiguity) or keep a separate "feat" slot with its own list; and unlock the property for classes that have no Weapon Mastery. |
| D1a | Elemental Adept: damage type (Acid, Cold, Fire, Lightning, Thunder), a different one per copy | PHB L8686-8688 | feat slot | none (`choices: damage-type` not collected; the feat is Repeatable) | Missing | Level Up feat dialog | d1 | No. Must be built after slice a (same dialog file). |
| D1b | Boon of Energy Resistance: two damage types, changeable after each Long Rest | PHB L9158 | 19 | none (`choices: resistance-type` not collected) | Missing | Level Up feat dialog, then Character > Class and Features to change after a rest | d1 | Decision: write them into the free-text `resistances` field, or store them and show a note only? |
| D1c | Fiendish Resilience (Fiend Warlock): one damage type except Force, chosen after every Short or Long Rest | PHB L7301 (printed p.162, PDF text layer) | Warlock 10, Fiend | none (data text only, `classes.ts` L1522) | Missing | Character > Class and Features | d1 | Decision: same as D1b. |
| D1d | Eldritch Invocation parameter for Agonizing Blast, Eldritch Spear, Repelling Blast (a known Warlock cantrip; a different cantrip per copy) | PHB L6912-6914, L6952, L7060 | Warlock 2+ | Level Up: a free-text input `RepeatInvocation` ("Cantrip for another ...", `ClassChoicesPending.tsx` L62-90). It lists no cantrips, checks nothing against the known cantrips, and the first copy has no parameter box. | Missing (free text only) | Level Up, cantrip dropdown from known Warlock cantrips that meet the invocation's condition (damage, range 10+ ft, attack roll) | d1 | Decision: the app has no "deals damage" flag on spells (code comment in `invocationEligibility`); the dropdown can list known cantrips and leave the damage test to the player. |
| D1e | Lessons of the First Ones: one Origin feat per copy (different each time), with that feat's own picks | PHB L6998-7002 (printed p.156, PDF text layer) | Warlock 2+ | Level Up: the same free-text box; no feat is stored and no skill, tool or spell is granted | Missing | Level Up, origin feat dialog | d1 | Decision: where to store a feat that fills no slot (new list on the character) and whether it counts under "taken once unless Repeatable". Must use `featSelectionConflicts`. |
| D2a | Savant (Abjurer, Diviner, Evoker, Illusionist): 2 spells of the school (level 2 or lower) added to the spellbook free at level 3, plus one spell of the school each time a new spell slot level is reached (Wizard 5, 7, 9, 11, 13, 15, 17) | Abjuration L7658-7662 (printed p.172, PDF), Divination L7692-7696 (printed p.173, PDF); Evocation L7732 and Illusion L7760 per `classes.ts` source cites, same wording not re-read | Wizard 3 and up | none. `classes.ts` lists `choices: abjuration-savant-spells` etc. but no code reads them; `wizardSpellbookSize(level) = 6 + 2(level-1)` ignores the free spells. | Missing | Spells page, spellbook section | d2 | Decision: free spells raise the spellbook size limit by the Savant count. Confirm. |
| D2b | College of Lore, Magical Discoveries: 2 spells from the Cleric, Druid or Wizard lists (cantrip or a level with slots); can swap on gaining a Bard level | PHB L3065-3067 (printed p.66, PDF) | Bard 6, Lore | none. `classes.ts` L2308 has `grantedSpells: [{ spells: [] }]`. | Missing | Spells page (granted spells card) | d2 | Decision: the app's text says "always prepared", the book only says "You learn two spells". Does it count against the prepared cap? The book does not say always prepared; flag, do not invent. |
| D2c | High Elf: replace Prestidigitation with a Wizard cantrip after a Long Rest | PHB p.190 (cited in wizard code) | any, after a Long Rest | Creation wizard only (`CreationWizard.tsx` L1590-1612). `swappableCantrip` is set on the granted source but no component reads it. FUTURE (FEAT-05 line) lists it. | Wizard-only | Spells page, granted spells card | d2 | No |
| D3a | Fey Wanderer: Feywild Gift (d6 table or free choice, cosmetic) | PHB L5728 (printed p.124, PDF) | Ranger 3 | none. `classes.ts` L897 calls it cosmetic. | Missing, no rules effect | Personal Details | d3 | Decision: build as a small dropdown, or leave to Notes? Recommend skip. |
| D3b | Clockwork Soul: Manifestation of Order (table or free choice, cosmetic) | PHB L6607 | Sorcerer 3, Clockwork | none (`classes.ts` L1268, cosmetic) | Missing, no rules effect | Personal Details | d3 | Same as D3a |

### Exists (verified in code), so nothing to build

| Choice | Book | Level | Where made today |
|---|---|---|---|
| Class skills | Core traits | 1 | Wizard; sheet: Overview setup card |
| Weapon Mastery kinds (Barbarian, Fighter, Paladin, Ranger, Rogue) and growth | L2477, L4124, L4904, L5406, L5902 | 1, 4, 10, 16 | Wizard; Combat Weapon Mastery chooser; item `weapon-mastery` in badge |
| Divine Order, Primal Order | L3230, L3666 | 1 | Wizard; Level Up (`ClassChoicesPending`) |
| Fighting Style (Fighter, Paladin, Ranger, Champion second slot), Blessed Warrior, Druidic Warrior | L4325, L4910, L5420 | 1, 2, 7 | Wizard; Level Up Fighting Style card |
| Bard instruments (3, or 1 multiclass), Monk tool | L2693, L4489 | 1 | Wizard; Level Up |
| Cantrips, prepared spells, spellbook growth, Eldritch Knight and Arcane Trickster casting | class tables | per level | Wizard; Spells page; Level Up owed items (`pendingSetupChoices`) |
| Expertise (Rogue 1 and 6, Bard 2 and 9, Ranger 2 and 9, Wizard Scholar 2) | L5884, L2796, L5414, L7467 | as listed | Level Up (`ExpertisePending`) |
| Deft Explorer languages, Thieves' Cant language | L5416, L5898 | Ranger 2, Rogue 1 | Level Up (`LanguagePicksPending`) |
| Subclass choice | each class | 3 | Level Up |
| Primal Knowledge skill | L2495 | Barbarian 3 | Level Up |
| Aspect of the Wilds | L2593 | Barbarian 6 | Level Up |
| Blessed Strikes, Elemental Fury | L3262, L3724 | 7 | Level Up |
| Circle of the Land land type | L3860 | Druid 3 | Level Up |
| Maneuvers (3, 5, 7, 9), Student of War skill and tool | L4235-4251 | Fighter 3 and up | Level Up |
| Hunter's Prey, Defensive Tactics, Primal Companion, Otherworldly Glamour skill | L5825, L5833, L5583, L5745 | Ranger 3, 7 | Level Up; Companions page |
| Lore Bonus Proficiencies (3 skills) | L3057 | Bard 3 | Level Up |
| Metamagic (2, 4, 6), Elemental Affinity | L6343, L6679 | Sorcerer 2, 10, 17, 6 | Level Up |
| Eldritch Invocations count and prerequisites, Pact of the Tome picks | L6811-6817, L7052 | Warlock | Level Up; Spells page Pact of the Tome card |
| Mystic Arcanum (single class) | L6888 | Warlock 11-17 | Spells > Summary (gaps in B1, B2) |
| Magical Secrets list widening | L2830 | Bard 10 | Spells page |
| Spell Mastery, Signature Spells | L7481, L7491 | Wizard 18, 20 | Level Up (spell group picker) |
| ASI or feat, Epic Boon (19), feat skills, tools, Expertise, ability allocation | feats chapter | 4, 8, 12, 16, 19 | Level Up feat dialog |
| Multiclass skill, tool and instrument picks | L2104-2106 | on multiclassing | Level Up |
| Species choices: size, Draconic ancestry, Elven and Gnomish lineage, Giant ancestry, Fiendish legacy, spellcasting ability, Keen Senses skill, Skillful skill | species chapter | 1 | Wizard; Personal Details (`PersonalDetailsSection`) |
| Creation languages, Human Versatile feat and picks, background tool, background Origin feat picks (Crafter, Musician, Skilled, Magic Initiate) and Spell Change | ch.4, L8518 | 1 | Wizard; Personal Details Origin choices card |
| Background ability increases (+2/+1 or +1/+1/+1) | ch.4 | 1 | Wizard. Folded into the base scores, which are plain editable fields; no separate picker is meaningful. |
| Starting equipment A or B | class and background tables | 1 | Wizard. After creation the inventory is edited freely; no picker owed. |
| Wizard cantrip swap after a Long Rest, any "replace one spell on gaining a level" | L7400 and class text | per level | Spells page editors (no budget tracked) |

## 3. Checked and no stored pick

Per-use or per-turn choices: Wild Heart Rage of the Wilds and Power of the Wilds (per Rage), Zealot Divine Fury type, Starry Form constellation, Steps of the Fey effect, Wild Magic Surge effect, Warrior of the Elements Elemental Epitome resistance (changes each turn, L4771), Battle Master save DC ability, Divine Intervention and Wish, Pact of the Blade weapon and Pact of the Chain familiar form (table events; FUTURE WARL-08/09), Druid Wild Shape known forms (no count in the book). 2024 PHB has no Rune Knight; Psi Warrior, Monk subclasses, Paladin Aura and Oath spells have no stored pick. Species Aasimar (Celestial Revelation), Tiefling and Elf later-level spells are fixed grants. No 2024 feat, species or background grants a language.

## 4. Rows by slice

- **a**: A1, A2, A3, A4, A5
- **b**: B1, B2
- **c**: C1
- **d1**: D1a, D1b, D1c, D1d, D1e
- **d2**: D2a, D2b, D2c
- **d3**: D3a, D3b

## 5. Rows needing a rule decision

A2/A3 (build Fey Touched and Shadow-Touched granted-spell sources), A4 (Ritual Caster growth as an owed pick), A5 (fixed Mage Hand and Detect Thoughts), C1 (Weapon Master cap and eligibility), D1b/D1c (damage types: write to `resistances` or note only), D1d (cantrip condition checks), D1e (where to store a feat that fills no slot), D2a (Savant free spells raise the spellbook limit), D2b ("learn" versus always prepared), D3a/D3b (cosmetic: build or skip).

## 6. Evidence limits

PHB Evocation and Illusion Savant text was not re-read on the PDF; the app's data cites L7732 and L7760. Feat printed page numbers other than Ritual Caster (p.206-207), Lessons (p.156), Fiendish Resilience (p.162), Magical Discoveries (p.66), Abjurer and Diviner Savant (p.172-173) and Feywild Gifts (p.124) are given as `Docs\PlayersHandbook.md` line numbers. Nothing was run in a browser.


## User decision (orchestrator, after the inventory)

BUILD the two cosmetic pickers in slice d3 (Feywild Gift and Clockwork Manifestation of Order); do not skip them. They change no numbers: store the choice as written in the PHB 2024 (verify the tables and wording on the page image; cite book and section), show it on the sheet where the trait is described, make it optional (info-level in the completeness model: not required, does not block and does not count as owed), and include it in exports and share links.

## Slice c decision (orchestrator): Weapon Master

Option A. A separate feat entry: one kind id stored on the feat selection (`choices.weaponMastery`), picked in the Level Up feat dialog, shown as its own card on Character > Build, no change to the class cap, works for any class, a kind the class list already has is disabled with the source named. Changing the kind is the printed rule (PHB 2024 L9056-9062, after a Long Rest), NOT a retraining house rule: a change is allowed once `lastLongRestAt` is later than the rest recorded with the pick (`choices.weaponMasteryRestAt`). Retraining does not affect it.
## Slice d1 decisions (orchestrator, user took the recommendations)
- D1a Elemental Adept: built as written (different damage type per copy, no change rule in the book).
- D1b/D1c: store the picks (Boon: `choices.resistanceTypes` + `resistanceRestAt`; Fiendish Resilience: `Character.fiendishResilience`), show them read-only in the Overview Resistances list and the Take Damage hint, never write them into the free-text `resistances` field. Boon change gated by a finished Long Rest (PHB L9158). Fiendish Resilience may change after a Short or Long Rest (L7299-7301); the app records no Short Rest time, so it is not locked (flagged ambiguity).
- D1d: dropdown of the known Warlock cantrips; the "deals damage / range / attack roll" condition is left to the player; each copy of an invocation names a different cantrip (PHB L6914, L6952, L7060: "Each time you do so, choose a different eligible cantrip").
- D1e: Lessons of the First Ones records a real Origin feat in a new optional list `advancement.invocationFeats`, read by `characterFeats`; each copy a different Origin feat (PHB L7002), checked with featSelectionConflicts and characterDuplicateFlags; a feat already held is refused unless Repeatable.
## Final step reminder (orchestrator)

Slice d1 saw CreationWizard.equipment time out under load (54 s in a 34-file run) and pass alone. Per the fix-errors steering the final verification step must find the root cause of that slowness and fix it (no timeout raise), then run the full suite cleanly.

## Slice d2 decisions (orchestrator, user confirmed)
- D2c High Elf cantrip swap: built, optional, never owed; locked until a Long Rest has finished since the last change (species.highElfCantripRestAt).
- D2a Savant: the free school spells do NOT count toward the 6 + 2 per Wizard level spellbook allowance. Stored apart in spellcasting.savantSpells, shown on Spells > Prepared as Savant spells, preparable like spellbook spells, owed until chosen (count = highest Wizard slot level: 2 at level 3, one more at 5, 7, 9, 11, 13, 15, 17). Verified on the PDF text layer (Abjuration p.172, Divination p.173, Evocation p.174, Illusion p.175): same wording in all four. Flagged: the book does not say whether the 2nd-level slots gained at Wizard 3 also grant a third spell; the printed 'Choose two' is used.
- D2b Lore Magical Discoveries: PHB 2024 printed p.66-67 (PDF 65-66) reads 'You always have the chosen spells prepared, and whenever you gain a Bard level, you can replace one of the spells with another spell that meets these requirements.' So option 2: two picks from the Cleric, Druid or Wizard lists (a cantrip or a spell of a level the Bard has slots for), always prepared, outside the prepared cap, replaceable on gaining a Bard level.

## FINAL STATUS (final verification step)

Every inventory row is built; none skipped. Commit hashes are from `git log --oneline`.

| ID | Final status | Commit |
|---|---|---|
| A1 Magic Initiate (feat slot) | Built: Level Up feat dialog, Spells > Feat spell picks card | 3e6eefd |
| A2 Fey-Touched | Built with granted-spell source (Misty Step, free cast) | 3e6eefd |
| A3 Shadow-Touched | Built with granted-spell source (Invisibility) | 3e6eefd |
| A4 Ritual Caster | Built, owes one more pick when Proficiency Bonus rises; Quick Ritual casting still deferred (FUTURE O06) | 3e6eefd |
| A5 Telekinetic, Telepathic | Fixed spells shown as granted | 3e6eefd |
| B1 Mystic Arcanum duplicates | Built (MysticArcanumCard, proficiency-granted source) | 8f53f2d |
| B2 Mystic Arcanum multiclass | Built (keyed to Warlock class level) | 8f53f2d |
| B3 Mystic Arcanum replace | Already existed | none |
| C1 Weapon Master | Built (separate feat entry, Long Rest change) | 012a039 |
| D1a Elemental Adept | Built | 8ae6215 |
| D1b Boon of Energy Resistance | Built (stored, read-only in Resistances) | 7f5d9e6 |
| D1c Fiendish Resilience | Built; no Short Rest lock (app records no Short Rest time) | 7f5d9e6 |
| D1d Invocation cantrip picks | Built (known Warlock cantrips, different per copy) | 72e5195 |
| D1e Lessons of the First Ones | Built (advancement.invocationFeats) | 2287e1e |
| D2a Savant free spells | Built (spellcasting.savantSpells, outside the spellbook allowance) | f55adb4 |
| D2b Magical Discoveries | Built (always prepared, outside caps); golden rows and anchors | fa0f874, 7edcb98 |
| D2c High Elf cantrip swap | Built (Spells page, Long Rest lock) | 2a8dd72 |
| D3a Feywild Gift | Built (optional, info-level) | 7f339f7 |
| D3b Manifestation of Order | Built (optional, info-level) | 106792b |

Section 3 items (per-use choices) remain intentionally without stored picks. Open flags are in FUTURE-FUNCTIONALITY.md under "Missing pickers".
