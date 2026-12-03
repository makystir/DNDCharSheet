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

Players tracking the properties they own. The DM side tracks Bastions behind the **Bastions** optional rule (Dungeon Master's Guide 2024, chapter 8). A player-side version would let a player keep a Bastion on their own character: its special facilities, Bastion turns taken, orders given and the events rolled. It should mirror the DM Bastion data model where that makes sense, so a Bastion can be handed between the DM's record and the player's sheet (for example through a share code, since there is no server). It must stay opt-in and follow the same book sections as the DM side.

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

- **Undo for a deleted character.** The delete confirmation now says what is lost, but there is no Undo toast. Deleting removes the portrait files at once, so a safe undo needs deferred deletion (keep the record and portraits for a few seconds, then purge).
- **Sub-tab `aria-controls` and panel wrappers** on the Character, Spells and Companions pages. The tab bars are keyboard-operable now, but the tab content is not wrapped in `role="tabpanel"` elements the tabs could point to.
- **Reorder pencil on the sub-tab bars.** It is shown permanently by an earlier decision (discoverability). The UX report suggests hiding it behind a long-press or a setting; that reverses the earlier choice, so it needs the user's decision.
- **Tie the backup reminder to "not installed".** The reminder thresholds live in the Assistant engine; no new threshold was invented. Only worth doing if a number is agreed.
- **Number steppers for small counters** (Hit Dice spent, quantities). Part of the single-counter pattern in the consistency work (P30).