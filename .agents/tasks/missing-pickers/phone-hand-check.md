# Phone hand-check: new pickers

Nothing was run in a browser by the agents. Check each on a phone (portrait, Larger text once). For every picker: rows are at least 44px tall, a spell or option another source already grants is disabled with that source named, and the Assistant / Level Up badge count drops when the pick is made.

## Slice a: feat spell picks (3e6eefd)
- [ ] Level Up > take Magic Initiate in a feat slot: the dialog asks for list, 2 cantrips, 1 level 1 spell, ability. Pick the same list twice across two copies: refused.
- [ ] Fey-Touched: pick a level 1 Divination or Enchantment spell; Misty Step shows on Spells. Shadow-Touched: Illusion or Necromancy spell; Invisibility shows.
- [ ] Ritual Caster: pick Ritual-tag level 1 spells equal to Proficiency Bonus. Spells > Feat spell picks card (anchor feat-spell-picks) lets you edit them.
- [ ] Telekinetic shows Mage Hand and Telepathic shows Detect Thoughts on the Spells page.
- [ ] Pick a spell your class already grants: row disabled, source named.

## Slice b: Mystic Arcanum (8f53f2d)
- [ ] Spells > Summary > Mystic Arcanum card: Warlock spells of the right level, Expended tick works.
- [ ] Fighter 5 / Warlock 11 shows the level 6 arcanum and the owed badge clears after the pick.
- [ ] A spell another source grants is disabled.

## Slice c: Weapon Master (012a039)
- [ ] Level Up feat dialog asks for a weapon kind. Character > Build > Weapon Master card shows it.
- [ ] A kind your class Weapon Mastery list already has is disabled.
- [ ] Change is locked until a Long Rest has finished, then allowed.

## Slice d1: Level Up and Class and Features
- [ ] Elemental Adept (8ae6215): damage type dropdown; second copy cannot repeat the type.
- [ ] Boon of Energy Resistance, Fiendish Resilience (7f5d9e6): two damage types / one non-Force type; shown in Overview Resistances and Take Damage hint; Boon locked until a Long Rest.
- [ ] Agonizing Blast, Eldritch Spear, Repelling Blast (72e5195): cantrip dropdown of known Warlock cantrips; each copy a different cantrip.
- [ ] Lessons of the First Ones (2287e1e): Origin feat picker; its own picks (skills, tools, spells) are asked; a held feat is refused.

## Slice d2: Spells page
- [ ] High Elf (2a8dd72): Species spells card swaps Prestidigitation for a Wizard cantrip; locked until a Long Rest.
- [ ] Wizard Savant (f55adb4): at level 3 two school spells owed on Spells > Prepared; one more at 5, 7, 9...; shown as Savant spells, preparable.
- [ ] College of Lore Magical Discoveries (fa0f874): two spells from Cleric, Druid or Wizard lists at Bard 6; replace only after gaining a Bard level.

## Slice d3: Personal Details
- [ ] Fey Wanderer Feywild Gift (7f339f7): dropdown or free text; shows in Overview traits; optional, never blocks.
- [ ] Clockwork Soul Manifestation of Order (106792b): same.
- [ ] Both survive export, import and a share link.
