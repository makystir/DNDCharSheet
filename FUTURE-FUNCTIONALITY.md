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
- **File-based sync** through the File System Access API to a folder the user chooses (opportunity O24). Only some browsers support it, and conflicts between devices need a policy.
- **Live player views** (a player-facing initiative order or handout page that updates as the DM plays) are not possible without a server. Only static codes can be shared (opportunity O20).

Later groups of the DM program append anything else they defer here.
