# Future functionality

Features that have been considered for the Dungeon Master side of the app and are deliberately not built yet. The app stays server-free, so nothing here assumes an account or a backend.

## DM print

Paper copies for the table. The character sheet already has a print layout; the DM workspace does not. The first version would reuse that print mount pattern. Items, in the order they would be built:

- Stat block (one creature, from the Library or an encounter).
- Encounter sheet: initiative order, Armor Class, Hit Point boxes and a notes column.
- NPC card (name, look, the stat block summary and the journal secrets, for the DM's own use).
- Shop menu (the generated menu with the catalog prices on screen).
- Session note (the journal entry for one session).
- Hoard result (the treasure roll, with coin and item lines).

Source: opportunity O04 in `.agents/tasks/dm-gap-analysis/report.md`. The user decided that DM functionality does not need printing for now, so it is listed here instead of being built.

## Player-side Bastions

The player-side Bastion is built (the **Bastions** house rule in Settings adds a Properties card to Inventory). Still open: handing a Bastion between the DM's record and the player's sheet. The player's Bastion already travels inside the character's share code and backup, but the DM's Bastion record (id, owner, campaign clock day) is a different shape, so a DM-to-player or player-to-DM transfer needs its own small code and import step, and the facility catalog ids are the part to reuse. Stay opt-in and follow the same book sections as the DM side.

## Merge Play and Encounter
The DM Play and Encounter pages are separate pages that both run a live session. The DM navigation now groups them under **Run**, the Play scene has an **Open Encounter** button when an encounter exists for the place, and the Encounter page has **Back to Play**. A real merge (one page with the scene and the fight side by side, or the Encounter as a Play card) would remove the split. It needs a decision on how the initiative tracker fits beside the scene on a laptop, and a route alias so #dm/encounter and #dm/play still resolve. Source: the app organisation audit (.agents/tasks/app-organization/), owner decision 4.

## Level Up under Character
Level Up is still its own top-level player page (key 6). The app organisation program kept it there because laptop and tablet sidebars have room, and restructured the page instead (Level & Experience first, the To do list, Hit Points and Feats, and a folded **More**). If the hand-check shows the player navigation is still crowded, Level Up could become a section or sub-tab of the Character page. That move needs the key 6, the #advancement route and every Assistant and palette anchor (choices-pending, class-choices, feats and the rest) to keep resolving, and the nav badge would have to move to the Character item. Source: the app organisation audit, owner decision 2.

## Simple and Full experience level
A per-device setting (Simple or Full) was weighed as Option C in the audit (options.md section 9.3). Simple would hide less-used pages and folds by default, Full would leave everything open. It was not built: the program used progressive disclosure (folds, Quick tools, the Companions item that appears once there is a companion) for everyone, so no capability sits behind a switch. If new players still report that the sheet is overwhelming, a stored experience value (simple or full, Full for existing users) could set the default folds and the nav items shown. Hidden pages would stay routable and in the command palette, and a Show everything link would stay visible.

## Guide split
USER-GUIDE.md is one long file; its Dungeon Master section is as long as several player sections together. A split into a Player guide and a DM guide (and a short Getting started page) would let each reader find their part faster and make it simpler to link from the in-app Help. It needs the in-app Help links, the section numbers other documents cite (for example 'section 10') and the guide-related tests to follow the new files. Not done in the organisation program, which updated the single guide in place.

## Smaller items the program defers

- **Per-campaign storage keys.** DM data is one stored document. Splitting it so that a clock tick does not rewrite the whole journal would reduce write size. The storage meter and the snapshots cover the quota risk for now.
- **Palette search of recent price items.** The Prices page has its own search; the third-party catalog is large, so it is not added to the command palette.
- **Lair action timing.** The supplied books do not state when lair actions occur, so the app can only offer a reminder panel with a per-round "used" tick, not turn order handling.
- **Live player views** (a player-facing initiative order or handout page that updates as the DM plays) are not possible without a server. The static table display and the `HAND-` codes (opportunity O20) are built; a second screen that follows the DM's changes is not.
- **Group patron perks, contacts and roles** (Tasha's Cauldron of Everything, chapter 2). The Reference tab shows each patron's introduction and Quests table only. The perk and contact tables are scattered across columns in the scanned text, and the repository has no page image of Tasha's to confirm them.
- **Magic Item Rarities 1d100 table** (Dungeon Master's Guide 2024, p.218). It was read from the page but is not used, because the Treasure page already lets the DM choose the rarity.
- **Counting consecutive Bastion turns without orders** (the Neglect rule) and **resolving a crew mutiny**. Both are shown as text or as a pure check only.
- **Targets in Area of Effect table** of the mob helper (the scan of that table is damaged and it was not requested).
Opportunity O24 (save to a file through the File System Access API) is built as an optional extra for browsers that support it; it has not been tried in a real browser.
Later groups of the DM program append anything else they defer here.

## Player UX program: items deferred by Group 1

- **Undo for a deleted character.** Built (improvement program, C4): the record goes at once, an Undo toast brings it back, and the portraits are purged after about 10 seconds.
- **Sub-tab `aria-controls` and panel wrappers** on the Character, Spells and Companions pages. The tab bars are keyboard-operable now, but the tab content is not wrapped in `role="tabpanel"` elements the tabs could point to.
- **Reorder pencil on the sub-tab bars.** It is shown permanently by an earlier decision (discoverability). The UX report suggests hiding it behind a long-press or a setting; that reverses the earlier choice, so it needs the user's decision.
- **Tie the backup reminder to "not installed".** The reminder thresholds live in the Assistant engine; no new threshold was invented. Only worth doing if a number is agreed.
- **Number steppers for small counters** (Hit Dice spent, quantities). Part of the single-counter pattern in the consistency work (P30).
## Player UX program: items deferred by Group 2
- **Remember the last damage type in the HP sheet.** The vitals-bar HP sheet applies untyped damage with no Resistance, Vulnerability or Critical Hit (those stay on the Combat page's Damage options). Typed damage in the sheet needs a type picker and was left out to keep the sheet to one field and three buttons.
- **Merge the Combat HP card's Heal and Temp HP inputs into one amount field.** The new HP sheet is the one-field form (P11). The Combat card keeps its separate inputs because its tests, damage preview and Damage options are built around them; collapsing it is a follow-up once the sheet has been used at the table.
- **Pickable "Roll a check" list in the Actions sheet.** Built in Group 3 (see below).
- **Roll log entries for Hit Die rolls.** Built later (see the player improvements program below).
## Player UX program: items deferred by Group 3
- **Done in Group 3: the pickable "Roll a check" list** listed under Group 2 above. The Actions sheet now lists every ability check, saving throw and skill with a one-tap Roll button.
- **Advantage or Disadvantage suggested for ability checks and skills.** Built: logic/check-conditions.ts suggests Disadvantage for Poisoned and Frightened, and shows Blinded and Deafened as notes. The Normal, Adv and Dis buttons stay for anything the table decides by hand.
- **Reroll buttons for death saves and Concentration checks.** These two apply their result to the character the moment they roll (pips, ending Concentration), so a reroll would need to undo that result first. They offer Normal, Adv and Dis buttons before the roll instead, and the Undo toast covers a mis-tap.
- **Recently cast spells.** Group 3 pins spells (the star) but does not keep a "recently cast" list. Pinning covers the same need for the turn-after-turn spells; a recents list could be added on the same pattern as the recent conditions if pins turn out not to be enough.
- **Ritual casting.** Built: As ritual (PHB 2024 "Rituals", any class, prepared Ritual spells; Wizard Ritual Adept from the spellbook) and Quick ritual (Ritual Caster feat). No open work.
- **Sidekick death saves** (Companions page) still use the roll dialog.

## Player UX program: items deferred by Group 4
- **One combined item search in the Loot card.** The card has a **Search gear** button that opens the Other Gear catalog. Weapons and armor are still searched from their own cards, because each has its own picker and its own equip rules. A single picker over all three catalogs is a larger change.
- **Plus and minus steppers on each coin.** The Loot card uses a coin type, an amount and Gain or Spend, plus one-tap Recent buttons. A one-coin step per denomination was left out to keep the card short on a phone.
- **Use on every piece of gear.** Use appears only on consumables: catalog gear marked Consumable, and a Potion or Scroll from a DM code. Ordinary gear that is spent (rations, torches, oil) still goes down by editing its quantity. Use applies no item effect, except that a Potion of Healing rolls its printed healing and offers Apply to Hit Points (improvement program, A5); other healing is entered by hand.
- **Undo toast for an applied award code.** An XP or level award is undone from the Advancement page (level undo), not from the shell Undo toast.
- **Share button on the character management sheet.** Share is in the Actions sheet and in Settings. The management sheet lists every saved character and Share works on the active one, so it was not added there.
- **A share link that is built before the tap.** The panel builds the link when you tap, keeps it for the same character, and asks for a second tap if Safari refuses the first. Building it ahead of time (while the panel is open) would make a single tap work on every browser, at the cost of compressing the character each time it changes. Revisit if the hand-check shows iPhone players hit the second tap often.
## Player UX program: items deferred by Group 5
- **Undo history list (last 10 changes).** The undo stack stores whole-character snapshots only, and `describeUndoableChange` returns text for just a few kinds of change (hit points, slots, resources, conditions, rests, coins, added items). A list would mostly read "Change". It needs a description recorded with every edit before it is worth a screen; the Undo toast, the Undo item in the shell and Ctrl or Cmd+Z cover the need meanwhile.
- **Attunement on every item.** The Attunement card lists items whose text says "Requires attunement" (all DM-code items; a custom item the player words that way). Catalog gear is not magic, so none is listed. A "Requires attunement" tick on the custom item form would replace writing the words in notes.
- **Attunement automation.** The app counts and reminds. It does not run the Short Rest that attuning takes, end attunement when an item is lost or someone else attunes, or check class prerequisites ("Requires attunement by a Paladin"): those are table events and stay with the player.
- **Notes: pinned notes, tags and a notes page.** The Notes section is one list on the Character Overview with search. Tags, pinned notes, per-session grouping, sharing one note, or a full-page journal like the DM's were left out until the simple list has been used.
- **Notes in the share link as a size-limited excerpt.** The link carries every note or none (the player's choice). Sending only the newest few notes, or compressing harder, was not attempted.
- **One counter control everywhere.** Quantities now use the Stepper (minus, number, plus). Spend and Regain on limited-use features and the Remaining box next to them are left as they are: Spend and Regain are actions, and the typed Remaining box is the correction path. Merging them needs a decision on whether the typed box should go.
- **Swipe-only bottom navigation.** A swipe along the scrolling phone navigation no longer opens the tab it started on (movement over 10 px counts as a swipe). Whether 10 px suits every phone needs a hand-check.
- **Scroll-to-top on phones.** Hidden on phones to keep only the bottom navigation and the vitals bar on screen. Tapping the active navigation item to scroll to the top was considered and not built.
- **Combat HP card.** Its separate Heal and Temp HP inputs stay (see Group 2); the HP sheet is the one-field form.
- **Reorder pencil on the tab bars (P19).** Still shown always, by an earlier decision; moving it behind a long-press reverses that decision and is left to the user.
- **Undo toast for deleting a character (P20).** Built (C4), see Group 1 above.

## Player UX program: items deferred in the final step
- **DOM order of the Combat columns on phones (P12).** Only the visual order changes (Attacks, Spells, Resources, then Status); the DOM keeps Status first so keyboard and screen-reader order are unchanged on computers.
- **Hit Die rolls in the roll log (P25).** Built later (see the player improvements program below).
- **Open the full phone hand-check list** in .agents/tasks/player-ux-evaluation/resolution.md once a device is available; any failure there becomes a new item here.
- **Starting level in the creation wizard:** a "Starting level" step with the PHB "Starting at Higher Levels" equipment and gold. Deferred because the wizard sets level 1 in several places and a higher-level path would duplicate the Level Up engine; use Level Up > Bring me to level for now.
- **More damage riders:** Divine Smite as a rider on a weapon hit (it is a spell with a slot cost, so today it is cast and rolled from the spell), Frenzy (the die size is not readable in the checked-in PHB text), Warlock Lifedrinker and Sear Undead (need invocation or Turn Undead state). The chosen option for Blessed Strikes, Elemental Fury and Hunter's Prey is not stored, so those riders show with a "only if you chose" note and the player ticks them.

## Player improvements program: deferred items (final log)
Full status for every id is in .agents/tasks/player-gap-analysis/resolution.md.
- **Travel pace in player Quick rules (O07).** Built (improvement program P4a): Fast, Normal and Slow with the printed feet per minute, miles per hour and miles per day.
- **Inline dice chip on HpRollDialog and Combat tap-time rows (O02).** They follow the setting but have no chip of their own.
- **Feature active chips beyond the Combat Resources card (O04).** Also on Class & Features rows and the Turn options card; per-turn Rage extension; features with no printed duration or that need untracked Focus Points.
- **Save ends on tracked effects (O36).** Conditions only for now.
- **Palette quick-rule entries (O14).** There is no separate quick-rule index.
- **Ritual Caster feat spells and Quick Ritual (O06).** Built: the picks, the always-prepared spells and the Quick ritual button (once per Long Rest).
- **Spell damage for the unparsed spells and healing spells (O32).** Superseded: 19 of them now roll (see the follow-up section at the end). The 10 that stay text only are listed there.
- **Table card in the DM Party paste and update flow (O17).** The card link is refused there; a full link is needed.
- **Extract the Loot card Spend UI (O15).** The Buy dialog reuses its logic but not the component.
- **Text size at Larger (O24).** Non-font px layouts were not browser-checked; fixed-width layouts may be tight.
- **Hit Die rolls in the roll log** (listed under the final step of the earlier UX program) is now done: level-up, Short Rest and weapon and spell damage rolls are logged.
## Wizard audit fixes: deferred items (final log)
Full status for every id is in .agents/tasks/wizard-audit/resolution.md.
- **Pact of the Tome picks after creation (WARL-07).** The three cantrips and two Ritual spells are chosen only in the wizard. A Warlock who takes Pact of the Tome at level up has no picker, and the Book of Shadows swap after a new book is conjured is not modelled.
- **Magic Initiate on the sheet (FEAT-05).** The Spell Change option when gaining a level (PHB p.201) and editing the picks after creation have no UI; the sheet shows the picks read-only. The High Elf cantrip swap after a Long Rest is offered only in the wizard.
- **Find Familiar through Pact of the Chain (WARL-08).** Casting it as a Magic action without a slot has no free-cast tracker, and the special familiar forms are not listed.
- **Pact of the Blade bond (WARL-09).** The bonding action, its 1-minute and 5-foot rules and the attunement checks are not modelled; only the Charisma attack and damage are.
- **Sorcery Incarnate (SORC-13).** Activating Innate Sorcery for 2 Sorcery Points with no uses left is only described in the effect note.
- **Blessed Warrior and Druidic Warrior recommendations (PALA-15, RANG-15).** Blessed Warrior and Druidic Warrior are now modelled on the Level Up Fighting Style card, whose cantrip picker tags Guidance and Sacred Flame (p.110) or Guidance and Starry Wisp (p.120) as Recommended. Still open: the Recommended tag on the Spells page pickers, the Eldritch Knight and Arcane Trickster table (data only until a level 3 picker exists), and replacing one of the two cantrips on gaining a Paladin or Ranger level (the picker lets you change them at any time instead).
- **Arcane Recovery slot math (WIZA-15).** Choosing slots to recover stays a manual step.
- **Ritual Caster feat (DRUI-16, PALA-14, RANG-14).** Built: always-prepared Ritual spells and Quick ritual.
- **Dwarf Poison and Goliath Powerful Build save advantage (SPEC-05).** There is no advantage engine to apply them.
- **Species and feat spells outside the Spells page (SPEC-03).** The Combat spellcasting quick card, Overview spellcasting, Overview Now and the print layout still read class spells only.
- **Starting level (FLOW-33), alignment prompt (FLOW-30) and appearance tables (FLOW-31).** FLOW-30 and FLOW-31 were skipped by the user. Starting level is deferred app-wide.
- **Other citation comments.** The ~p. comments for Sorcerer, Wizard and Warlock in spellcasting.ts and spell-progression.ts were not re-verified.
## Assistant audit fixes: deferred items
- **Concentration on a spell that is no longer prepared (AS-16).** Not implemented: the Concentration rules (PHB 2024 L20767-20775) list only another Concentration effect, damage and Incapacitated or Dead as ways to lose it, and say nothing about preparing spells, so no book sentence supports a warning. Revisit if a Sage Advice entry covers it.
- **Background tool picked on the sheet adds no package item.** The wizard adds the Artisan's Tools, Musical Instrument or Gaming Set item to inventory when it records the pick. The Personal Details editor records the proficiency only, so a player adds the item by hand. Closing the gap needs a decision on whether a later pick should add gear the starting equipment package may already have given.
- **Matrix rows with no pick count in the book.** Faithful Steed, Invocation cantrip prerequisites and per-Rage choices are not reported as owed items, because the book gives no fixed number of picks to count. Druid Wild Shape known forms are likewise not a stored list. Revisit if a rule or errata fixes a count.
- **Breakdown on the Level Up nav badge.** The count breakdown (To do, How counted) is on the Level Up page. The nav pill itself has no tooltip, because the pill sits inside a tab button whose tap navigates.
## Missing pickers: deferred and flagged items
All inventory rows are built (.agents/tasks/missing-pickers/inventory.md). What remains is rule ambiguity or out of scope:
- **Fiendish Resilience change lock.** The book lets the pick change after a Short or Long Rest (PHB L7299-7301). The app records no Short Rest time, so the pick is never locked. Needs a Short Rest timestamp.
- **Savant third spell at Wizard 3.** The book does not say whether the level 2 slots gained at Wizard 3 also grant a third free spell; the printed "Choose two" is used.
- **Multiclass Weapon Master cap.** Weapon Master is a separate feat entry and does not touch the class mastery cap, so a class without Weapon Mastery gets no extra slot. The book is silent on how the two interact.
- **Quick Ritual casting (Ritual Caster, O06).** Built (improvement program P4b).
- **Per-use choices with no stored pick.** Rage of the Wilds animal, Divine Fury type, Starry Form constellation, Steps of the Fey effect, Wild Magic Surge effect, Elemental Epitome resistance and Divine Intervention spell are made at the table. No count or list in the book needs storing.
- **Stale lines above.** The "Magic Initiate on the sheet (FEAT-05)" and High Elf swap wording in the Wizard audit section is superseded: both pickers now exist on the sheet.


## Test suite: deferred O8, shared jsdom between component files

Source: .agents/tasks/test-suite-evaluation/report.md. Component files each pay about 1.6 s to create a jsdom
environment (239 files). Running them with `isolate: false` cut a full run from 87.8 s to 49.3 s in the
evaluation but failed 104 files, because DOM, localStorage and module caches (`creatureCache`,
`cachedItems`, `quick-rules` cache, `shopCache`, listener sets) leak between files ("Found multiple
elements with the role button"). Next step: with the global cleanup from group 1 in place, run
`--no-isolate` per folder (start with `src/components/shared`), fix leaks, then opt folders in with a
separate jsdom project; also try `pool: 'vmThreads'`. Risk: high (order-dependent failures); verify with
`--sequence.shuffle` at least twice per folder.

## DM campaign pack: deferred items

- Markdown rendering of journal bodies. Packs are plain text; `**bold**`, headings and tables show as typed.
- A places tree in the Journal. The Play page now has a place tree (Browse, Places), but the Journal list is still flat.
- Pack merge of Renown records. A pack can create factions but not party or per-member Renown scores.
- Importing party members from a pack. Packs hold no player characters or party cards.
- Combat state in exports. An exported encounter is a setup (creatures and counts); hit points, conditions, initiative and the log are not exported.
- Pack export of encounter placeholders keeps only the placeholder name, not its "Replace it" note.
- Session and note entries cannot point at a place in the pack format, so `placeId` on them is not exported.
- Shareable player view. Format 1.1 has `visibility` and `playerText`, and a note has a Copy player version button that copies clean text, but there is no server and no shareable page: the DM pastes the copy where the players read it. A live read-only page the players can open (a link or a QR code), updated as the DM changes visibility, is not built.
- Player version of other entries. Sessions have no `visibility` or `playerText`, notes and encounters have `visibility` but no `playerText`. An encounter's visibility is marked in the Encounter list, but there is no editor or filter for it. Copy player version covers places, NPCs, quests, factions and notes only.
- Per-field visibility. An entry is DM only or for the players as a whole. A place's menu follows the place's visibility, and a room template (`readAloud`, `dmReality`) is never part of the copy, so read-aloud text cannot be shared on its own.
- The player copy has no formatting choices (no Markdown, no handout layout) and does not list the people at a public place.
- Dated memberships. An NPC membership's `when` is free text; it is not tied to real day numbers or the campaign clock, so People here cannot filter by the current day.
- A `plane` place kind. Use the `thin place` tag on a point of interest or dungeon for now.
- Player character home places and carried objects as typed links. Packs hold no party cards, so a PC's home or an object a PC carries cannot be linked to a place or NPC.
- A place whose `mobile` flag changes where it is over time. `availability` is free text; the app does not move a mobile place between parents.
- Memberships to places of other packs after the place is deleted. A membership to a deleted place is hidden, not removed, so Undo brings it back; it is dropped on export and when a campaign is copied.
- An in-app menu editor. A place menu can only be set by importing a pack or by saving a generated tavern or shop; the Journal editor edits the note text, not the menu lines.
- Menu prices are shown as written. The app does not add up an order, convert coins or compare a hand-written price with the catalog, and the menu has no stock counts.
- A menu line cannot name a Library item (a spell, weapon or magic item) as its catalog reference. Only items of the third-party shop catalog can be referenced.
- Rumour tables have no conditions (heard only on day 3, only by regulars). A table belongs to one place through `placeId`, although a place can list several tables, and a table cannot be rolled with a player-safe result.
- Story threads act on nothing. `effect` is text shown next to a link: reaching a state changes no entry, and a thread does not tick by itself. A thread is not tied to the campaign clock, so a countdown cannot advance by day or by hour.
- Threads and presence have no in-app editor for links made in a pack beyond the Story threads panel. Faction presence, a quest's or encounter's further places (`placeIds`) and `timing`, and a route can only be set by importing a pack; the Journal editor edits the note text only. A route cannot be created in the app.
- Routes are a list on both places, not a map. There is no path between two places that are not directly joined, no total travel time, and no filter for routes in the Journal list or the command palette.
- `dmOnly: false` on a thread is stored and exported but does nothing yet: threads are never part of the player copy. It is reserved for the shareable player view.
- Thread history keeps the last 50 changes and only records the old and new state with the time; it records no reason and no real campaign day.
- Several places for notes other than quests and encounters (sessions, NPCs use `memberships`). A session or note cannot name places.

## DM Play page: shipped and deferred

Shipped: the Play page (key P) with search, scene panel, card stack, place tree browse, pins, recents, hide DM-only, an optional session log, and the Ctrl+Shift+K lookup window on every DM page. Browse tabs use Alt+1 to Alt+6 because plain digits are the DM page keys.

- A map or graph view of places and routes. The Play page shows routes as a list with travel time.
- Dice rolls that change the scene. A table roll is shown and logged but moves nothing.
- Drag and drop ordering of pins. Pins move up and down with buttons.
- A shareable or second-screen player view of the current scene. Hide DM-only only hides text on the DM's own screen.
- Log lines are free text with the time. They carry no real campaign day and cannot be edited one by one.
- Editing from the Play page. Cards are read and run views; places, NPCs and notes are edited in the Journal.
## Assistant nudge audit: deferred items
- **XP behind the level (G-14).** A level above the XP threshold in XP mode gets no note. The user decided it is not wanted.
- **Attuned item whose prerequisite is no longer met (G-21).** `attunement.ts` holds no prerequisite data (PHB 2024 attunement rules), so nothing can be checked. Needs per-item prerequisite data.
- **Sidekicks and hirelings.** Not nudged by the Assistant (user decision). Their unfinished choices stay unreported.
- **Multiclass prerequisites on imports (G-15).** Reported as a note only, and not at all when the illegal multiclass house rule is on. It never blocks or removes a class.
- **Citation page map.** Printed PHB pages come from a one-time map built from the PDF text layer (`src/data/phb-pages.ts`). 26 of 356 section names could not be matched by text because of OCR damage and were checked by eye. DMG and Tasha's citations show book and section only, without a page.
- **Old short card links in the DM Party.** The player-side Short card option was removed (the DM now uses the full sheet link). An old short card link still opens in the read-only viewer, but pasting one into Add member shows a clear message instead of adding a member, as it always did (a card holds a few numbers, not a character). It could be turned into a member entered by hand (the card has AC, HP max, speed, passives, spell save DC, languages and darkvision). Not built: those links are no longer made, and the card has no current hit points or conditions.
## After simplicity pass 2
Pass 2 changed words, folds and repeated decisions (35 improvements, see `.agents/tasks/simplicity-pass-2/resolution.md`). Three structural options were left for later, plus a few small items.
- **Stage 2 navigation (task-based, a persistent mode switch).** Not built. Pass 2 removed most text and repeated decisions without changing the page structure. Do it only if the hand-check on laptop, tablet and phone (`hand-check.md`) still finds the seven player pages hard to scan.
- **Simple and Full presentation setting.** Not built. Compare the after numbers in `metrics.md` with the before numbers first. If Combat, Spells or Class and Features still have many controls, add a per-device Simple view that only folds more by default. It must never remove a capability.
- **Coach marks (per-page "what is this" bubbles).** Skipped on purpose. The Start here Help page, the existing orientation cards and the **Show the welcome tips again** switch cover the need.
- **Deferred small items.** Move the remaining 79 CSS modules to the shared Button when a file is touched. The ProgressionAdvisor note "No suggestions right now." still uses its own wording. Quick build leaves prepared spells empty; the existing reminder asks for them after the wizard.
- **Play and Encounter merge on the DM side.** Still open (see above); it was not part of this pass.

## Attack entries: what the audit left for later
Source: `.agents/tasks/attack-entries-audit/` (report, ambiguities, resolution log). The Combat page now covers granted spells, Eldritch Blast and spell modifiers, extra damage ticks, Psychic Blades, Extra Attack, feature rolls and Wild Shape Beasts. These pieces are not built:
- **Eldritch Smite (Warlock).** Its damage depends on the Pact Magic slot level you spend (1d8 plus 1d8 per slot level), and the extra damage ticks cannot ask for a slot level yet.
- **Wild Shape Beasts not carried.** 73 Beasts are in the list, every Beast-type stat block up to Challenge Rating 6 that fits one damage roll. Left out: Beasts whose hit deals two damage types in one hit (Spider, Scorpion, Flying Snake, Giant Spider, Giant Scorpion, Giant Toad, Giant Wasp, Giant Wolf Spider, Giant Venomous Snake, Venomous Snake), which need a two-part roll; Giant Ape and Tyrannosaurus Rex (above Challenge Rating 6); the Seahorse (no attack); the Celestial and Monstrosity stat blocks (Giant Eagle, Giant Elk, Giant Owl, Giant Vulture), which are not the Beast type; and Swarms. The list does not limit you to 4, 6 or 8 known forms.
- **Celestial Revelation extra damage on spells.** The Aasimar extra damage is offered on weapon attacks only.
- **Situational Beast and weapon damage** (the charge damage, Prone, Grappled, Restrained, the Blood Hawk's die) is a note on the row, not rolled.
- **Species Bonus Actions and Magic actions** (Healing Hands, Draconic Flight, Large Form, Adrenaline Rush) are in Resources and Traits but not in the On your turn list. Say if you want them listed there too.
- **Features without a roll or DC readout:** Storm's Thunder (a damage roll for the Reaction), Rend Mind, Death Strike, Quivering Palm, Dreadful Step, Hurl Through Hell, Branches of the Tree, Holy Nimbus damage and Frightful Aura; the free Hand of Harm uses at Monk level 11; Relentless (Battle Master level 15); Commander's Strike; Agile Strikes; the Grappler Advantage; Crusher, Piercer, Slasher, Polearm Master and Dual Wielder reminders; Boon of Irresistible Offense; Reckless Attack and Innate Sorcery Advantage hints; Metamagic use helpers.
- **Chromatic Orb leaps.** The roller does not spot matching dice. It shows a reminder note.
- **Pact of the Blade conjured weapon.** A conjured weapon must still be an inventory item.
- **2014 Aasimar traits** (Radiant Soul, Radiant Consumption) are not in the 2024 Player's Handbook and are not built.

## Follow-up program (after the rules pass): what is left
Source: `.agents/tasks/followup-program/resolution-log.md`. Done there: Summon stat blocks, magic item effects, 19 spell damage rolls, Level Up Spell change note, Adventuring Gear, hand count warning, Climb and Swim Speeds. Still open:
- **Spells that stay text only (9).** Prismatic Spray (d8 ray table), Bigby's Hand (two alternative effects), Hunger of Hadar (Cold or Acid choice control), Armor of Agathys (fixed damage), True Strike, Alter Self, Enlarge/Reduce, Meld into Stone (not damage from casting).
- **Magic items not modelled.** Boots of Speed (timed toggle), Cloak of Displacement, Periapts, Ring and Armor of Resistance, Armor of Invulnerability (a chosen Resistance, not a number), Ioun Stone of Mastery (+1 Proficiency Bonus), Potion of Giant Strength, Manuals and Tomes, Arrow-Catching Shield, Cloak of the Manta Ray, Wraps of Unarmed Power, Bracers of Archery, Dwarven Thrower and other attunement-by-species items, the quarterstaff bonus of Staff of Power and Staff of the Magi.
- **Magic item gaps.** Stone of Good Luck does not add to Initiative or raw ability checks. Item ability scores do not count for feat or multiclass prerequisites or the cap of 20 (the books do not say). Multiclass casters use the primary class's spell attack and save DC for Summon blocks.
- **Speeds.** Temporary Climb, Swim and Fly Speeds (Monk Stride of the Elements, Spider Climb), and magic item speeds (Slippers of Spider Climbing, Mariner's Armor, Ring of Elemental Command). The wizard Review step and the DM Party card do not list movement types.
- **Summon block display.** The Summon stat block shows in the Spells page only, not in the sidebar or command palette spell details. Phantom Steed, Animate Objects and the Conjure spells use Monster Manual blocks and have none.
- **Spell Change timing.** Magic Initiate picks can be changed at any time, not only on gaining a level (owner decision earlier).
- **Conjure Celestial healing** (4d12 plus modifier) is not rolled.

## In-session play program: deferred, skipped and open items
Source: `.agents/tasks/in-session-audit/report.md` and `.agents/tasks/in-session-program/` (resolution-log.md, final-report.md, hand-check.md). Shipped: I-1 (pinned row, compact Saves, slim Allies, folded single-pool Resources), I-2, I-3, I-4, I-5, I-6 (a and b), I-8, I-9, I-10, I-11, I-12 (icon rail and Add a condition button), I-15 items marked do or consider-cheap. Not built:
- **Swap weapons and shield on Combat (I-7, D-6).** Skipped on purpose by the owner. Inventory still owns equipping, so drawing a bow means leaving Combat.
- **Tappable resource chips in the strip (I-13, D-7).** Skipped on purpose. The chips stay display only.
- **Mode before the roll (I-14).** Skipped on purpose. Advantage and Disadvantage are still chosen with the reroll chips after the first roll. Revisit if the hand check (E-3) shows confusion.
- **Heroic Inspiration grant in Quick tools (I-15).** Skipped (rare).
- **A "Cast from Summary or Combat" pointer on Spells > Prepared and Add spells (I-15).** Not built.
- **DM icon rail.** The DM shell has its own navigation (Prep, Run, Look up, Manage, campaign chip) and keeps its 220 px sidebar at every width, so a DM on a portrait tablet still has about 600 px of content. A DM rail needs its own design for the group headings and the campaign chip.
- **Bottom bar for tablets.** Rejected for now: phone mode starts at 767 px and about 60 places depend on it. Revisit only if the icon rail without labels fails the tablet hand check.
- **Labels under the rail icons.** Would need 72 px or more and would drop the 820 px page below the two-column width.
- **Wizard column balance.** At 1366 and 1024 wide the Wizard's Attacks card now falls in the left column below Status (main Attack at about y 1750 to 1870) and the column gap is 36 to 37%, above the accepted 27 to 32%. Pinning a weapon puts Attack at y 401. Options if it matters: start Attacks in the second column (about 48% gap for the Wizard) or accept it, since a Wizard's main action is Cast (now at y 796).
- **Folding a Paladin's Lay On Hands.** A points pool is never folded to the one-line Resources card, so a character whose only counter is a pool still shows the full card.
- **Pinned row when nothing is pinned.** Today a one-line hint with Dismiss (saved on the device, applies to every character). Alternative: hide the row entirely.
- **Track concentration on spell rows.** Now shown only when no slot can cast the spell or while tracking. A scroll or item cast with slots left is tracked from the Spells page. Alternative: show it on every Concentration row again.
- **End fight clears the ammunition count.** The confirmation says so when ammunition was fired. Alternative: only rests clear it.
- **Install banner while a character is open.** Hidden there; Settings still has the Install App section.
- **Rule note for the lowest-slot Cast.** The lowest-slot Cast default follows PHB 2024 "Spell Slots" and "Using a Higher-Level Spell Slot" (a slot of the spell's level is the base cast; higher is a choice). The PHB does not rank a Spellcasting slot against a Pact Magic slot of the same level; the app keeps Spellcasting first.
- **Audit E-1 to E-13.** Items that need a person at a table (turn chip use, instant death wording, legibility at arm's length, tooltips on touch, one-handed reach, offline on iPad, summons) are in `hand-check.md`.
## Backlog clean-up (improvement program, C5)
The lines above were checked against the code: the built items were rewritten in place (undo for a deleted character, check advice for conditions, Hit Die rolls in the roll log, the Roll a check list, Potion of Healing use, travel pace, ritual casting). Mounts and crafting are built too (P4a).


## Improvement program (P1 to P6): deferred, not built and open items
Source: `.agents/tasks/improvement-program/` (resolution-log.md, hand-check.md). Built: A1 to A7, A9, B1, B2, B6, B7, C1 to C7, PNG icons. Not built:
- **Player file sync (A8).** Deferred by the owner: build it only after the DM version of file auto-save has been tried in a real browser (File System Access API, Chromium only).
- **State codes back to players (A10).** Deferred. A STATE- code would overwrite live sheet data (current HP, temporary HP, conditions), so it needs a DM builder from the Encounter, a player preview with before and after, a stale-code guard, Undo and conflict rules with the player's own edits and death saves. The owner chose one-way codes.
- **DM welcome card folded to one line after the first page (second half of C2).** Left for an owner decision; only the one-tap Create campaign button is built.
- **Heroic Inspiration reroll on damage dice and on typed-dice rolls (A1).** Only one-tap d20 rolls offer it.
- **Spell Scroll Cast and a roll-log line for potion healing (A5).** Not built.
- **Bane chip (A2).** The chips are +1d4 to +1d12 only.
- **Tool Expertise and the Advantage a matching skill gives (A6).** The app stores Expertise for skills only.
- **Stabling per day and Barding (B1).** Not catalogued: a service and an armor with no fixed row.
- **Old roll-history entries (C1).** Entries logged before the change keep their old crit flag.
- **Print rows for companions and notes (C3).** Not requested; not built.
- **Several players with the same name in a multi-link paste (A4).** They merge into one member, as the single link does.
- **Other sheet checks.** The Hoard CR 11-16 printed average (DMG p.121) and the Archmage XP (MM p.199) disagree with their formulas in the books; the app keeps the printed values (see resolution-log.md).
- **Not built by owner decision:** the DM print, a Play and Encounter page merge, a Simple or Full presentation, any Play or Edit mode.
