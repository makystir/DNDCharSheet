# Campaign pack format (version 1.1)

A campaign pack is one JSON file that adds places, NPCs, encounters, quests, factions, sessions, notes, custom monsters and random tables to a campaign in the DM tools. Claude or any other tool can write it. The machine-readable schema is `src/data/dm-pack.schema.json` (JSON Schema draft 2020-12). The app reads the file, shows a report, and imports nothing until you confirm.

## What is new in version 1.1

Version 1.1 only adds optional fields, so a version 1 pack is still valid and imports exactly as before. The app writes `1.1` when it exports.

- More kinds of place: `continent`, `realm`, `inn`, `shop`, `temple`, `observatory`, `burialGround`, `camp`, `area` and `bodyOfWater`. `kingdom` is the old name of `realm`: it is still accepted and becomes `realm`.
- Places can have `tags`, `aliases`, `mobile` with `availability`, and a `roomTemplate`.
- NPCs can have `aliases` and `memberships`: a list of the places the NPC belongs to, each with a role and an optional "when". Use `memberships` instead of `placeId` when an NPC belongs to several places.
- A place shows a "People here" list and an NPC shows a "Places" list. Both are generated from the memberships; nothing is stored twice.
- Menus and rumour tables: a place can carry a `menu` (sections of priced items, each priced by hand or by a reference to the shop catalog) and a list of `tableIds`, and a table can name its place with `placeId`. The place note shows the menu like the Generators menus (with Copy menu) and the linked tables with a Roll button.

- Visibility and player text: places, NPCs, quests, factions, notes and encounters can have `visibility` (`dm`, the default, or `players`), and places, NPCs, quests and factions can have `playerText`, a description that is safe to show the players. The note shows a Player version section with a Copy player version button. See Visibility and player text below.
- Story threads: a new `threads` list. A thread is anything you follow over time (a secret, an ember, a countdown, a rumour) with ordered states and one current state. Places, NPCs, encounters, quests, factions and routes link to threads with `threadLinks`, each link with a note and an effect. The Journal has a Story threads panel to change a thread's state (logged and undoable) and to see everything that links to it. Model campaign-wide clocks and secrets as threads: an "ember" is a thread of kind `ember` with states such as Lit, Failing, Dead, and a "secret" is a thread of kind `secret` with states such as Hidden, Hinted, Found. The app has no built-in kinds.
- Routes: a new `routes` list of roads between two places (name, travel time, terrain, notes), shown on both places as a simple list, not a map.
- Faction presence: a faction can have `presence`, a list of places where it is present (headquarters, chapter house, agent, mole, territory or other), each with a note and optionally the NPC who is the agent. Places show "Factions here".
- Several places and timing: encounters and quests can have `placeIds` (further places, after `placeId`, which stays the first place) and `timing` (free text such as `night 2`).

Everything in a pack is your own homebrew. The app checks the shape, sizes and safety of a pack. It does not check the content against the rulebooks.

## Rules for the file

- UTF-8 JSON, one object. No comments and no trailing commas.
- Plain text only. HTML tags are removed. Markdown is not rendered: `**bold**`, headings and tables show up as typed. The journal shows line breaks, `[[links]]` and checklist lines (`- [ ] task`).
- The app also accepts a pasted ```` ```json ```` block or a reply with a sentence before and after the JSON, and it ignores a leading byte order mark.
- Limits: the file may hold at most 2097152 characters (2 MB) and at most 1000 entities (all entity types together). Text longer than a field's limit is cut and reported as a warning.
- Unknown fields are ignored and reported as warnings. The names `__proto__`, `constructor` and `prototype` are never read.
- An invalid entity is skipped and reported with its path (for example `npcs[3].name`). The other entities in the pack are still imported.
- If you are unsure of a Monster Manual creature name, use a custom stat block or leave the stat block out.

## Top-level fields

| Field | Type | Required | Notes |
|---|---|---|---|
| `format` | text | yes | Always `dnd-campaign-pack`. |
| `version` | number | yes | `1.1` (the app also reads `1`). |
| `title` | text, up to 100 | no | Name of the pack. |
| `campaign` | text, up to 100 | no | Campaign name (informational). |
| `description` | text, up to 2000 | no | What the pack contains. |
| `generator` | text, up to 200 | no | Who or what wrote the pack, for example `Claude`. |
| `places`, `npcs`, `encounters`, `quests`, `factions`, `sessions`, `notes`, `monsters`, `tables`, `threads`, `routes` | list | no | The entities, described below. `threads` and `routes` are new in 1.1. |

## Ids and links

- Every entity has an `id` that matches `^[a-z0-9][a-z0-9_-]{0,63}$`: lowercase letters, digits, `-` and `_`, at most 64 characters, starting with a letter or digit.
- All entities share one id namespace. An id may be used once in the whole pack. The second use is skipped and reported.
- Keep ids stable. When a later pack reuses an id, the app can tell the entity is already in the campaign and ask what to do.
- Typed reference fields (`parentId`, `placeId`, `placeIds`, `giverNpcId`, `leaderNpcId`, `monsterId`, `tableIds`, `threadId`, `fromId`, `toId`, `npcId`) hold the id of another entity. An id that is not in the pack is kept as plain text and reported as a warning.
- In any `description`, write `[[id:some-id]]` to link to another entity in the pack. The app replaces it with `[[Title]]`, the journal link. A plain `[[Title]]` is kept as written. An `[[id:...]]` with no matching entity becomes plain text and is reported.

## Entities

Titles (`name` of places, NPCs, quests, factions, sessions, notes, tables) are single lines and may not contain `[` or `]`.

### places

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `kind` | one of the kinds below | no | Default `other`. |
| `parentId` | id of a place | no | The place that contains this one. |
| `description` | text, up to 50000 | no | Links with `[[id:...]]`. |
| `tags` | list of text, up to 12 items of up to 40 characters | no | 1.1. Short labels, lower-cased by the app, for example `smith`, `ford` or `thin place`. The Journal can filter and search by tag. |
| `aliases` | list of text, up to 10 items of up to 60 characters | no | 1.1. Old or other names. Searchable, shown on the note and used to spot duplicates. |
| `mobile` | true or false | no | 1.1. The place moves or comes and goes (a camp, a ship, a travelling court). |
| `availability` | text, up to 120 | no | 1.1. When or where a mobile place can be found, for example `appears from day 2`. |
| `roomTemplate` | object | no | 1.1. Notes for a keyed part of a place, mostly for kind `area`: `readAloud`, `dmReality`, `interactables` and `threats`, each text up to 2000. |
| `menu` | object | no | 1.1. Prices of an inn, a shop or any other place. See Menus below. |
| `tableIds` | list of ids of tables, up to 10 | no | 1.1. Random tables (for example rumours) listed on this place. See Rumour tables below. |
| `visibility` | `dm` or `players` | no | 1.1. Default `dm`. See Visibility and player text below. |
| `playerText` | text, up to 4000 | no | 1.1. What the players may be told about the place. Links with `[[id:...]]`. |
| `threadLinks` | list of thread links, up to 10 | no | 1.1. Story threads the place touches. See Thread links below. Never part of the player version. |

`kind` values: `continent`, `realm`, `region`, `city`, `town`, `village`, `hamlet`, `pointOfInterest`, `dungeon`, `building`, `inn`, `shop`, `temple`, `observatory`, `burialGround`, `camp`, `area`, `bodyOfWater`, `other`. A version 1 pack that says `kingdom` is accepted and means `realm`; the app shows Realm and exports `realm`.

- `inn` is a tavern, inn or alehouse. `shop` sells goods or services: put the trade in a tag such as `smith` or `herbalist`.
- A crossing, a wilderness site and an Underdark entrance are not kinds. Use `pointOfInterest` or `dungeon` with a tag such as `crossing`, `ford`, `bridge`, `ferry`, `wilderness` or `underdark entrance`. A thin place (where the planes meet) is a tag too, `thin place`.
- `area` is a keyed part of a place: a room, yard or vault. Give it the `parentId` of the place that holds it.
- Tags are normalised: lower-cased, single-spaced, without `[`, `]`, `<` or `>`, and repeats are dropped.

#### Menus (1.1)

Any place can carry a `menu`, usually an `inn` (food, drink, rooms) or a `shop` (goods and services). The place note shows it in the same layout as the menus on the Generators page, with a Copy menu button that copies it as plain text.

| Field | Type | Required | Notes |
|---|---|---|---|
| `title` | text, up to 80 | no | Heading. `Menu` when absent. |
| `tier` | `cheap`, `normal` or `expensive` | no | Which of the catalog's three printed prices a `catalogRef` shows. `normal` when absent. |
| `sections` | list of sections, up to 12 | yes | At most 150 items in all sections together; the rest are ignored and reported. |

A section is `{ "name", "items" }`: `name` is text up to 60 (optional), `items` is a list of up to 40 items (required). A section with no items is left out.

An item has these fields:

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | text, up to 80 | yes | For example `Ale (mug)` or `Room for the night`. |
| `kind` | `good`, `service`, `room`, `meal` or `other` | no | Default `other`. Shown as a label with a tooltip. |
| `priceText` | text, up to 40 | no | The price as printed. See the price format below. |
| `catalogRef` | object | no | A reference to an item of the shop catalog. See below. |
| `description` | text, up to 300 | no | A short note about the line. |
| `limitedStock` | true or false | no | Only a few are for sale. |

- **Price format.** `priceText` is one or more amounts, each a number followed by a coin (`pp`, `gp`, `sp` or `cp`), such as `5 gp`, `0.5 gp`, `1,000 gp` or `3 sp 2 cp`. It may end with what it is for, such as `5 cp per night` or `2 gp / day`, or be the single word `free`. Anything else (`about 5 gold`, `5 coins`) is reported and the price is left out; the item stays.
- **Your own prices are homebrew.** The app never checks a `priceText` against the rulebooks, and it does not convert or add prices.
- **Catalog references.** `catalogRef` is `{ "id", "shop", "name" }` and needs `id` or `name`. `id` is the exact id of an item of the Shop Catalog (the Prices page). `name` is the printed item name; `shop` (a catalog shop id such as `meals-and-inn-prices`, or its printed name) narrows a name that exists in several shops. Each text is up to 100 characters. A reference that matches nothing is reported and ignored (the item stays). A name without `shop` that is in several shops uses the first one and is reported; add `shop` or use `id` to be exact.
- **Which price shows.** An item with a `catalogRef` shows the catalog's printed price for the menu's `tier`. If the item also has `priceText`, that price shows and the catalog price is shown beside it as "Catalog: ...". An item with neither shows "No price listed".
- **Attribution.** The shop catalog (D&D Shop Catalog V-1.8) is third-party fan content, not official D&D rules, and its prices differ from the Player's Handbook. Whenever a menu uses a catalog price the note shows the catalog's attribution under the menu, and Copy menu ends with it.
- Item names and section names are searchable in the Journal and the command palette.

#### Rumour tables (1.1)

A random table (see `tables`) can belong to a place, for example the rumours heard at an inn. Link them in either direction, or both:

- the table has `placeId`: the id of the place it belongs to;
- the place has `tableIds`: a list of up to 10 table ids.

The place note lists every linked table once under "Tables here", with a Roll button that uses the same roller as My tables. An id that is not in the pack is reported and left out. Exporting a campaign writes each link the way it is stored, so an export imports back to the same links.

### npcs

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `role` | text, up to 120 | no | For example `Innkeeper` or `Guard captain`. The app uses it to suggest an existing stat block when you give none. |
| `placeId` | id of a place | no | One place where the NPC is found. See memberships below. |
| `memberships` | list of memberships, up to 20 | no | 1.1. The places the NPC belongs to. |
| `aliases` | list of text, up to 10 items of up to 60 characters | no | 1.1. Old or other names. |
| `description` | text, up to 50000 | no | |
| `statBlockRef` | stat block reference | no | A Library creature. |
| `statBlock` | inline stat block | no | A custom stat block. |
| `visibility` | `dm` or `players` | no | 1.1. Default `dm`. |
| `playerText` | text, up to 4000 | no | 1.1. What the players may be told about the NPC. |
| `threadLinks` | list of thread links, up to 10 | no | 1.1. Story threads the NPC touches. See Thread links below. |

Give `statBlockRef` or `statBlock`, or neither. If both are present, only `statBlock` is used. With neither, the app suggests an existing Monster Manual 2024 NPC stat block from the role. It never invents numbers.

#### Memberships (1.1)

Each membership is `{ "placeId", "role", "roleLabel", "when" }`:

| Field | Type | Required | Notes |
|---|---|---|---|
| `placeId` | id of a place | yes | |
| `role` | one of `owner`, `staff`, `lodger`, `regular`, `tender`, `family`, `buriedHere`, `member`, `other` | no | Default `other`. |
| `roleLabel` | text, up to 60 | no | Says more than the role, for example `Head cook`. |
| `when` | text, up to 120 | no | Free text, for example `from day 3` or `during the fall`. |

- An NPC can have many memberships, including several at the same place with different roles or times.
- `placeId` still works and means "found at this place". If an NPC has both, the memberships win: `placeId` counts as one more membership with role `other` (labelled with the NPC's `role`) only when no membership names the same place. A version 1 pack therefore shows its NPCs under "People here" without any change.
- Use `memberships` instead of `placeId` when an NPC belongs to several places, or when the role or the time matters.
- A membership whose place is not in the pack is reported and left out.
- The "People here" list of a place and the "Places" list of an NPC are generated from the NPC's memberships when the note is shown. Renaming or deleting a place needs no upkeep, and nothing is stored twice.

### encounters

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `placeId` | id of a place | no | The first place where it can happen. |
| `placeIds` | list of ids of places, up to 10 | no | 1.1. Further places where it can happen, after `placeId`. See Several places and timing below. |
| `timing` | text, up to 120 | no | 1.1. When it happens, free text such as `night 2`. |
| `threadLinks` | list of thread links, up to 10 | no | 1.1. Story threads the encounter touches. |
| `notes` | text, up to 4000 | no | |
| `combatants` | list of combatants, up to 60 | no | |
| `visibility` | `dm` or `players` | no | 1.1. Default `dm`. A label for you to filter on. |

An encounter holds at most 60 creatures in total (the sum of the combatant `count` values). An encounter over that is skipped.

### quests

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `status` | `open`, `done` or `dropped` | no | Default `open`. |
| `giverNpcId` | id of an NPC | no | |
| `placeId` | id of a place | no | The first place the quest is about. |
| `placeIds` | list of ids of places, up to 10 | no | 1.1. Further places, after `placeId`. See Several places and timing below. |
| `timing` | text, up to 120 | no | 1.1. When it happens, free text such as `night 2`. |
| `description` | text, up to 50000 | no | |
| `visibility` | `dm` or `players` | no | 1.1. Default `dm`. |
| `playerText` | text, up to 4000 | no | 1.1. What the players may be told about the quest. |
| `threadLinks` | list of thread links, up to 10 | no | 1.1. Story threads the quest touches. |

### factions

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `leaderNpcId` | id of an NPC | no | |
| `description` | text, up to 50000 | no | |
| `visibility` | `dm` or `players` | no | 1.1. Default `dm`. |
| `playerText` | text, up to 4000 | no | 1.1. What the players may be told about the faction. |
| `presence` | list of presence entries, up to 20 | no | 1.1. Where the faction is present. See Faction presence below. |
| `threadLinks` | list of thread links, up to 10 | no | 1.1. Story threads the faction touches. |

Faction entries appear in the journal when the campaign has the Renown rule on, or already has a faction entry.

### sessions

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `sessionNumber` | whole number 1 to 9999 | no | |
| `description` | text, up to 50000 | no | |

### notes

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `description` | text, up to 50000 | no | |
| `visibility` | `dm` or `players` | no | 1.1. Default `dm`. Notes have no `playerText`: a note marked `players` is copied as it stands. |

### monsters (custom monsters)

A custom monster is an `id` plus the stat block fields below, with `name`, `ac` and `hpMax` required. Imported monsters are editable in the Library. Encounters point at them with `monsterId`.

### tables (random tables)

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 60 | yes | |
| `mode` | `list` or `die` | yes | `list` picks a row by weight. `die` rolls a die and picks the row whose range holds the result. |
| `sides` | whole number 2 to 1000 | die tables | Every roll from 1 to `sides` must be covered by exactly one row. |
| `rows` | list of rows, up to 60 | yes | |
| `placeId` | id of a place | no | 1.1. The place the table belongs to. See Rumour tables above. |

Row fields: `text` (required, up to 200), `weight` (list tables, whole number 1 to 100, default 1), `from` and `to` (die tables, whole numbers 1 to 1000). Fields that do not belong to the table's mode are ignored.

### threads (story threads)

A thread is a secret, an ember, a countdown, a rumour or anything else you follow over time. It has ordered states and one current state.

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `kind` | text, up to 40 | no | A free label such as `secret`, `ember`, `clock`, `countdown`, `rumour` or `mystery`. Default `thread`. The app treats every kind the same. |
| `description` | text, up to 4000 | no | What the thread is. Links with `[[id:...]]`. |
| `states` | list of text, 2 to 12 items of up to 40 characters | no | Ordered state names, for example `["Lit", "Failing", "Dead"]`. Default `["Open", "Resolved"]`. |
| `currentState` | text, up to 40 | no | One of `states` (matched ignoring case). Default: the first state. |
| `dmOnly` | true or false | no | Default true: the thread is your secret. Threads are never part of the player version either way. |

In the Journal, the Story threads panel lists every thread. Press a state to change the current state: each change is logged with the time (the last 50 are kept) and Undo last change puts the previous state back. Below the states, the panel lists every place, NPC, quest, faction, encounter and route that links to the thread, with the effect text of each link. Each of those entries shows its linked threads and their current state. A state that is not one of the thread's states is reported and the first state is used.

Model campaign-wide clocks and secrets as threads, and do not build them from notes. An ember is a thread of kind `ember` with states such as Lit, Failing, Dead. A secret is a thread of kind `secret` with states such as Hidden, Hinted, Found. A countdown is a thread with a state per tick.

#### Thread links (1.1)

`threadLinks` is a list of `{ "threadId", "note", "effect" }` on a place, NPC, encounter, quest, faction or route:

| Field | Type | Required | Notes |
|---|---|---|---|
| `threadId` | id of a thread | yes | |
| `note` | text, up to 300 | no | How the entry touches the thread. |
| `effect` | text, up to 300 | no | Free text for what happens as the thread changes, for example `the chapel window cracks when this reaches Dead`. |

An entry holds at most 10 links, one per thread. The app does not act on `effect`: it shows it next to the link so you remember.

### routes

A route is a road between two places. The app shows it on both places as a simple list. It is not a map.

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `fromId` | id of a place | yes | One end of the road. |
| `toId` | id of a place | yes | The other end. It must differ from `fromId`. |
| `name` | text, up to 80 | no | The road name, for example `The Salt Road`. |
| `travelTime` | text, up to 80 | no | Free text such as `1 day on foot`. A bare number is written as text. |
| `travelDays` | whole number 0 to 365 | no | Optional days of travel, for your own arithmetic. |
| `terrain` | text, up to 120 | no | Free text, for example `marsh and causeway`. |
| `notes` | text, up to 2000 | no | Plain text notes. Links with `[[id:...]]`. |
| `threadLinks` | list of thread links, up to 10 | no | Story threads the road touches. |

A route whose `fromId` or `toId` is not a place of the pack, or was not imported, is reported and skipped. Routes are matched to existing ones by the pack id of an earlier import, or by joining the same two places under the same name.

#### Faction presence (1.1)

`presence` on a faction is a list of `{ "placeId", "kind", "note", "npcId" }`:

| Field | Type | Required | Notes |
|---|---|---|---|
| `placeId` | id of a place | yes | |
| `kind` | `headquarters`, `chapterHouse`, `agent`, `mole`, `territory` or `other` | no | Default `other`. `headquarters` is the main seat, `chapterHouse` a local branch, `agent` someone who openly works for the faction, `mole` someone who does so in secret, `territory` ground it claims without a building. |
| `note` | text, up to 300 | no | |
| `npcId` | id of an NPC | no | The NPC who is the agent, mole or head there. The place and the NPC link to each other in the Journal. |

The faction note shows its places and each place shows "Factions here". Nothing is stored twice: the place list is generated from the factions. An entry whose place was not imported is reported and left out.

#### Several places and timing (1.1)

An encounter or quest that spans several places keeps `placeId` as its first place and lists the others in `placeIds` (up to 10). Both are shown on the note and in the encounter list. `timing` is free text up to 120 characters such as `night 2` or `after the harvest festival`. The app does not read it as a date: dated memberships and real day numbers tied to the campaign clock are not part of this version.

## Visibility and player text (1.1)
Every entry is DM only unless you say otherwise. Two optional fields change that:
- `visibility`: `dm` (the default when the field is absent) or `players`. The Journal marks each entry "DM only" or "Players" in its list and can filter by it.
- `playerText`: text for the players, up to 4000 characters. Places, NPCs, quests and factions have it. Write it for anything the players may see, and put DM secrets only in `description` with `visibility` `dm`.
The note shows the DM text, and below it a Player version section when the entry has `playerText` or is marked `players`. Its Copy player version button copies clean text:
- the name and the kind, for example `The Rusty Anchor (Inn)`;
- the `playerText`, or when there is none the `description`, but only when `visibility` is `players`;
- for a place marked `players`, its menu.
Nothing else is copied: no DM description (when there is player text), room template, aliases, tags, memberships, quest giver or status. A `[[link]]` in the copy to an entry that is DM only is written as `???`, so its name does not leak. The app only copies text. There is no server and no shareable page: you paste the copy where the players read it.
Sessions have neither field. When the app exports a campaign it writes `visibility` only for entries marked `players` and `playerText` wherever it exists, so a DM-only pack looks exactly as before.
## Stat blocks

### Reference a Library creature (`statBlockRef`)

```json
{ "name": "Goblin Warrior" }
```

or `{ "key": "monster-manual:Wolf" }`. Give `name` or `key` (each up to 120 characters). The name must match the printed Monster Manual 2024 name. A name the Library does not know is reported with the closest match.

### Inline stat block (`statBlock`)

All fields are optional except `ac` and `hpMax` (and `name` for `monsters`). Numbers outside their range are clamped and reported.

| Field | Type and limit |
|---|---|
| `name` | text, up to 80 |
| `size` | text, up to 20 (Tiny, Small, Medium, Large, Huge, Gargantuan) |
| `creatureType` | text, up to 40 |
| `alignment` | text, up to 40 |
| `cr` | text up to 8, for example `"1/4"` or `"5"` |
| `ac` | whole number 0 to 40 |
| `hpMax` | whole number 1 to 9999 |
| `hpDice` | text, up to 30, for example `"4d8 + 8"` |
| `speed` | text, up to 120 |
| `abilities` | object with `str`, `dex`, `con`, `int`, `wis`, `cha`, each a whole number 1 to 30 |
| `saveProficiencies` | list of `str`, `dex`, `con`, `int`, `wis`, `cha` |
| `proficiencyBonus` | whole number 0 to 9 |
| `initiativeMod` | whole number -10 to 30 |
| `skills`, `senses`, `languages`, `resistances`, `vulnerabilities`, `immunities`, `conditionImmunities` | text, up to 200 each |
| `traits`, `actions`, `bonusActions`, `reactions`, `legendaryActions` | list of up to 40 entries `{ "name": text up to 80, "description": text up to 2000 }` |
| `legendaryUses` | whole number 0 to 10 |

### Combatant

A combatant is one group of creatures in an encounter. Give exactly one of `ref`, `monsterId` or `statBlock`.

| Field | Type | Notes |
|---|---|---|
| `ref` | stat block reference | A Library creature. |
| `monsterId` | id of a custom monster in the pack | |
| `statBlock` | inline stat block | |
| `count` | whole number 1 to 60 | Default 1. |
| `name` | text, up to 80 | Display name for the group. |

## Limits at a glance

| Limit | Value |
|---|---|
| File size in characters | 2097152 |
| Entities per pack | 1000 |
| Id length | 64 |
| Title | 100 |
| Description body | 50000 |
| Pack description | 2000 |
| Generator | 200 |
| NPC role | 120 |
| Session number | 9999 |
| Encounter notes | 4000 |
| Library name or key | 120 |
| Combatant groups per encounter | 60 |
| Creatures per encounter | 60 |
| Combatant name | 80 |
| Tags per place, and tag length (1.1) | 12 and 40 |
| Aliases per place or NPC, and alias length (1.1) | 10 and 60 |
| Availability of a mobile place (1.1) | 120 |
| Each room template text (1.1) | 2000 |
| Memberships per NPC (1.1) | 20 |
| Membership role label, and its `when` text (1.1) | 60 and 120 |
| Menu sections, items per section, items in all (1.1) | 12, 40 and 150 |
| Menu title, section name, item name (1.1) | 80, 60 and 80 |
| Menu price text and item description (1.1) | 40 and 300 |
| Catalog reference id, shop or name (1.1) | 100 |
| Tables listed on one place with `tableIds` (1.1) | 10 |
| `playerText` of a place, NPC, quest or faction (1.1) | 4000 |
| Thread kind, and each state name (1.1) | 40 |
| Thread description (1.1) | 4000 |
| States per thread (1.1) | 12 |
| Thread links per entry, link note and link effect (1.1) | 10, 300 and 300 |
| Route name, travel time, terrain (1.1) | 80, 80 and 120 |
| Route notes (1.1) | 2000 |
| Route travel days (1.1) | 365 |
| Presence entries per faction, and a presence note (1.1) | 20 and 300 |
| Further places of a quest or encounter, and its timing (1.1) | 10 and 120 |
| Story threads and routes per campaign (1.1) | 100 and 200 |

## What the app does with a pack

- A campaign holds at most 500 journal entries (places, NPCs, quests, factions, sessions and notes together), 40 random tables, 100 story threads and 200 routes. An entry that does not fit is reported as an error and skipped; the rest of the pack is still imported.
- An entry that matches one the DM already has (same kind and the same name ignoring case and punctuation, or the same pack id from an earlier import of the same campaign) is a duplicate. From 1.1 a place or NPC also matches an existing one through an alias: the pack entry's name or alias equals the existing entry's title or alias (compared the same way). The DM chooses skip, overwrite or keep both for each one, or skip all or overwrite all. Overwrite keeps the existing entry, so links to it keep working.
- The app exports a campaign in this same format. An entry that came from a pack keeps its pack id. Any other entry gets an id made from its kind and title, for example `npc-marta-voss`, made unique and never random, so the same campaign always exports to the same ids. A `[[Title]]` in a description is written as `[[id:...]]` when the title names exactly one exported entry.
- A thread is a duplicate when its pack id was imported before or its name matches an existing thread. Overwrite replaces the thread's text and states and keeps the history of its state changes. Threads, routes, presence and thread links are never part of the player version (Copy player version), whatever `dmOnly` says.
- The export writes `dmOnly` only when it is false, and writes a quest's or encounter's `placeId` as its first place and `placeIds` as the rest. A route or link whose place or thread was deleted is left out.
- Combatants in an exported encounter are grouped by Library creature and name. A creature typed in by hand is exported with an inline stat block.

## Examples

### A village with NPCs and a quest

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "Saltmarsh arrival",
  "generator": "Claude",
  "places": [
    {
      "id": "saltmarsh",
      "name": "Saltmarsh",
      "kind": "village",
      "description": "A fishing village on the coast. The party arrives at the [[id:rusty-anchor]]."
    },
    {
      "id": "rusty-anchor",
      "name": "The Rusty Anchor",
      "kind": "building",
      "parentId": "saltmarsh",
      "description": "The only inn. Smugglers drink in the back room."
    }
  ],
  "npcs": [
    {
      "id": "marta-voss",
      "name": "Marta Voss",
      "role": "Innkeeper",
      "placeId": "rusty-anchor",
      "description": "Warm, nosy and well informed. She wants someone to find her missing brother."
    },
    {
      "id": "captain-brell",
      "name": "Captain Brell",
      "role": "Guard captain",
      "placeId": "saltmarsh",
      "statBlockRef": { "name": "Guard" }
    }
  ],
  "quests": [
    {
      "id": "missing-brother",
      "name": "The missing brother",
      "status": "open",
      "giverNpcId": "marta-voss",
      "placeId": "saltmarsh",
      "description": "Tomas Voss left on a fishing boat nine days ago.\n- [ ] Ask the dockhands\n- [ ] Search the old lighthouse\nSee [[id:marta-voss]]."
    }
  ]
}
```

### An encounter with Monster Manual creatures and a custom monster

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "Goblin ambush",
  "monsters": [
    {
      "id": "goblin-boss-snik",
      "name": "Snik the Boss",
      "size": "Small",
      "creatureType": "Fey",
      "alignment": "Chaotic Evil",
      "cr": "1",
      "ac": 15,
      "hpMax": 21,
      "hpDice": "6d6",
      "speed": "30 ft.",
      "abilities": { "str": 10, "dex": 14, "con": 10, "int": 10, "wis": 8, "cha": 10 },
      "actions": [
        { "name": "Scimitar", "description": "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." }
      ]
    }
  ],
  "encounters": [
    {
      "id": "road-ambush",
      "name": "Ambush on the north road",
      "notes": "The goblins attack from the ditch. Snik stays at the back.",
      "combatants": [
        { "ref": { "name": "Goblin Warrior" }, "count": 4 },
        { "ref": { "name": "Wolf" }, "count": 2, "name": "Goblin wolves" },
        { "monsterId": "goblin-boss-snik", "count": 1 }
      ]
    }
  ]
}
```

### A small realm with a faction

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The Marches",
  "places": [
    { "id": "marches", "name": "The Marches", "kind": "realm", "description": "A kingdom of river towns." },
    { "id": "northreach", "name": "Northreach", "kind": "region", "parentId": "marches" },
    { "id": "ironford", "name": "Ironford", "kind": "city", "parentId": "northreach" }
  ],
  "npcs": [
    { "id": "lady-ashdown", "name": "Lady Ashdown", "role": "Guildmaster", "placeId": "ironford" }
  ],
  "factions": [
    {
      "id": "ironford-guild",
      "name": "Ironford Smiths' Guild",
      "leaderNpcId": "lady-ashdown",
      "description": "Controls the iron trade of [[id:ironford]]."
    }
  ]
}
```

### An inn with people, tags and a keyed room (1.1)

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The Rusty Anchor",
  "places": [
    { "id": "saltmarsh", "name": "Saltmarsh", "kind": "village", "tags": ["fishing", "coast"] },
    {
      "id": "rusty-anchor",
      "name": "The Rusty Anchor",
      "kind": "inn",
      "parentId": "saltmarsh",
      "aliases": ["The Anchor", "Old Sink"],
      "tags": ["alehouse", "waystation"],
      "description": "The only inn. [[id:cellar]] is below."
    },
    {
      "id": "cellar",
      "name": "The cellar",
      "kind": "area",
      "parentId": "rusty-anchor",
      "roomTemplate": {
        "readAloud": "Barrels line the damp walls. A cold draught comes from behind the biggest one.",
        "dmReality": "A smugglers' tunnel runs to the sea caves.",
        "interactables": "The false barrel swings open if the iron ring is turned.",
        "threats": "Two smugglers sleep in the tunnel."
      }
    },
    {
      "id": "pedlars-wagon",
      "name": "The pedlar's wagon",
      "kind": "camp",
      "mobile": true,
      "availability": "appears from day 2, camped outside the village"
    }
  ],
  "npcs": [
    {
      "id": "marta-voss",
      "name": "Marta Voss",
      "role": "Innkeeper",
      "aliases": ["Old Marta"],
      "memberships": [
        { "placeId": "rusty-anchor", "role": "owner" },
        { "placeId": "cellar", "role": "tender", "roleLabel": "Keeps the key", "when": "from day 3" }
      ]
    }
  ]
}
```

### An inn with a keeper, a lodger, regulars, a menu and a rumour table (1.1)

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The Rusty Anchor, a full house",
  "places": [
    {
      "id": "rusty-anchor",
      "name": "The Rusty Anchor",
      "kind": "inn",
      "tags": ["alehouse", "waystation"],
      "description": "A low, smoky inn by the harbour.",
      "menu": {
        "title": "Tonight's menu",
        "tier": "normal",
        "sections": [
          {
            "name": "Food and drink",
            "items": [
              { "name": "Ale (mug)", "kind": "meal", "priceText": "4 cp" },
              { "name": "Fish stew", "kind": "meal", "priceText": "1 sp", "description": "Caught this morning.", "limitedStock": true },
              { "name": "Cheese omelet", "kind": "meal", "catalogRef": { "shop": "meals-and-inn-prices", "name": "Cheese Omelet" } }
            ]
          },
          {
            "name": "Rooms",
            "items": [
              { "name": "Bed in the common room", "kind": "room", "priceText": "5 cp per night" },
              { "name": "Private room", "kind": "room", "priceText": "2 sp per night" }
            ]
          }
        ]
      },
      "tableIds": ["tavern-rumours"]
    }
  ],
  "npcs": [
    {
      "id": "marta-voss",
      "name": "Marta Voss",
      "role": "Innkeeper",
      "memberships": [{ "placeId": "rusty-anchor", "role": "owner" }]
    },
    {
      "id": "jonas-pike",
      "name": "Jonas Pike",
      "role": "Pedlar",
      "memberships": [{ "placeId": "rusty-anchor", "role": "lodger", "when": "this week" }]
    },
    {
      "id": "old-nan",
      "name": "Old Nan",
      "role": "Net mender",
      "memberships": [{ "placeId": "rusty-anchor", "role": "regular", "roleLabel": "Always by the fire" }]
    },
    {
      "id": "dockhand-pell",
      "name": "Pell the dockhand",
      "role": "Dockhand",
      "memberships": [{ "placeId": "rusty-anchor", "role": "regular", "when": "after dark" }]
    }
  ],
  "tables": [
    {
      "id": "tavern-rumours",
      "name": "Tavern rumours",
      "mode": "list",
      "rows": [
        { "text": "The lighthouse is haunted.", "weight": 2 },
        { "text": "Smugglers use the old mine." },
        { "text": "The harbourmaster takes bribes." }
      ]
    }
  ]
}
```

### A shop with an owner, an apprentice and a menu (1.1)

The tool shop prices one item from the shop catalog by id, one by name and shop, and one by hand.

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "Brenna's Smithy",
  "places": [
    {
      "id": "brennas-smithy",
      "name": "Brenna's Smithy",
      "kind": "shop",
      "tags": ["smith"],
      "menu": {
        "tier": "cheap",
        "sections": [
          {
            "name": "Weapons",
            "items": [
              { "name": "Dagger", "kind": "good", "catalogRef": { "id": "blacksmith-armory-weapons-simple-melee-weapons-dagger" } },
              { "name": "Handaxe", "kind": "good", "catalogRef": { "shop": "blacksmith-armory", "name": "Handaxe" }, "limitedStock": true }
            ]
          },
          {
            "name": "Services",
            "items": [
              { "name": "Sharpen a blade", "kind": "service", "priceText": "2 cp" },
              { "name": "Custom commission", "kind": "service", "priceText": "free", "description": "Brenna names her price after she has seen the metal." }
            ]
          }
        ]
      }
    }
  ],
  "npcs": [
    {
      "id": "brenna",
      "name": "Brenna",
      "role": "Blacksmith",
      "memberships": [{ "placeId": "brennas-smithy", "role": "owner" }]
    },
    {
      "id": "tam",
      "name": "Tam",
      "role": "Apprentice smith",
      "memberships": [{ "placeId": "brennas-smithy", "role": "staff", "roleLabel": "Apprentice" }]
    }
  ]
}
```

### An inn with a public face and a secret (1.1)
The inn and its keeper are marked for the players and have `playerText`. The cult stays DM only, and its secret is in `description` only.
```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The Rusty Anchor, public and secret",
  "places": [
    {
      "id": "rusty-anchor",
      "name": "The Rusty Anchor",
      "kind": "inn",
      "visibility": "players",
      "playerText": "A low, smoky inn by the harbour. The ale is cheap and [[id:marta-voss]] keeps the door.",
      "description": "The cellar hides the cult's shrine. See [[id:pale-hand]]."
    }
  ],
  "npcs": [
    {
      "id": "marta-voss",
      "name": "Marta Voss",
      "role": "Innkeeper",
      "placeId": "rusty-anchor",
      "visibility": "players",
      "playerText": "A tired, friendly innkeeper.",
      "description": "Marta pays the Pale Hand to stay alive."
    }
  ],
  "factions": [
    {
      "id": "pale-hand",
      "name": "The Pale Hand",
      "description": "A cult that wants the harbour. Nobody outside it knows its name."
    }
  ]
}
```
### A temple linked to a story thread (1.1)
The ember is a thread of kind `ember`. The chapel and the lighthouse link to it, each with the effect that happens when it changes.
```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The chapel and the ember",
  "places": [
    {
      "id": "old-lighthouse",
      "name": "The old lighthouse",
      "kind": "pointOfInterest",
      "threadLinks": [{ "threadId": "lighthouse-ember", "effect": "the light goes out for good when this reaches Dead" }]
    },
    {
      "id": "gull-chapel",
      "name": "The Chapel of the Gull",
      "kind": "temple",
      "description": "A small stone chapel with one tall window facing the lighthouse.",
      "threadLinks": [
        { "threadId": "lighthouse-ember", "note": "The window faces the lighthouse.", "effect": "the chapel window cracks when this reaches Dead" }
      ]
    }
  ],
  "threads": [
    {
      "id": "lighthouse-ember",
      "name": "The lighthouse ember",
      "kind": "ember",
      "description": "The old light keeps the sea thing asleep.",
      "states": ["Lit", "Failing", "Dead"],
      "currentState": "Lit"
    }
  ]
}
```

### A secret with linked places, an NPC and a quest (1.1)
A secret is a thread of kind `secret`. Every entry that touches it links to it, so the Story threads panel lists them all.
```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "Who runs the smugglers",
  "places": [
    { "id": "rusty-anchor", "name": "The Rusty Anchor", "kind": "inn", "threadLinks": [{ "threadId": "smuggler-secret", "note": "The back room is their meeting place." }] },
    { "id": "sea-caves", "name": "The sea caves", "kind": "dungeon", "threadLinks": [{ "threadId": "smuggler-secret", "effect": "the cave mouth is guarded once this is Found" }] }
  ],
  "npcs": [
    { "id": "old-nan", "name": "Old Nan", "role": "Net mender", "threadLinks": [{ "threadId": "smuggler-secret", "note": "Saw the smugglers' boat." }] }
  ],
  "quests": [
    { "id": "missing-brother", "name": "The missing brother", "threadLinks": [{ "threadId": "smuggler-secret" }] }
  ],
  "threads": [
    {
      "id": "smuggler-secret",
      "name": "Who runs the smugglers",
      "kind": "secret",
      "states": ["Hidden", "Hinted", "Found"],
      "currentState": "Hidden"
    }
  ]
}
```

### A route between two places (1.1)
```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The Salt Road",
  "places": [
    { "id": "saltmarsh", "name": "Saltmarsh", "kind": "village" },
    { "id": "greywater", "name": "Greywater", "kind": "town" }
  ],
  "routes": [
    {
      "id": "salt-road",
      "fromId": "saltmarsh",
      "toId": "greywater",
      "name": "The Salt Road",
      "travelTime": "1 day on foot",
      "travelDays": 1,
      "terrain": "marsh and causeway",
      "notes": "Flooded at spring tides."
    }
  ]
}
```

### A faction present in two places (1.1)
```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The Harbour Watch",
  "places": [
    { "id": "saltmarsh", "name": "Saltmarsh", "kind": "village" },
    { "id": "rusty-anchor", "name": "The Rusty Anchor", "kind": "inn", "parentId": "saltmarsh" }
  ],
  "npcs": [
    { "id": "captain-brell", "name": "Captain Brell", "role": "Guard captain", "placeId": "saltmarsh" },
    { "id": "old-nan", "name": "Old Nan", "role": "Net mender", "placeId": "saltmarsh" }
  ],
  "factions": [
    {
      "id": "harbour-watch",
      "name": "Harbour Watch",
      "leaderNpcId": "captain-brell",
      "presence": [
        { "placeId": "saltmarsh", "kind": "headquarters", "npcId": "captain-brell", "note": "The watch house by the quay." },
        { "placeId": "rusty-anchor", "kind": "mole", "npcId": "old-nan", "note": "Listens in the back room." }
      ]
    }
  ]
}
```

### A mobile camp with an encounter at two places (1.1)
The camp comes and goes, so it is `mobile`. The encounter can happen at the camp or on the road, and happens on a night.
```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "The pedlar's camp",
  "places": [
    { "id": "north-road", "name": "The north road", "kind": "pointOfInterest" },
    {
      "id": "pedlars-camp",
      "name": "The pedlar's camp",
      "kind": "camp",
      "mobile": true,
      "availability": "appears from day 2, camped off the north road"
    }
  ],
  "encounters": [
    {
      "id": "camp-raid",
      "name": "Raiders at the camp",
      "placeId": "pedlars-camp",
      "placeIds": ["north-road"],
      "timing": "night 2",
      "combatants": [{ "ref": { "name": "Bandit" }, "count": 3 }]
    }
  ],
  "quests": [
    {
      "id": "guard-the-wagon",
      "name": "Guard the wagon",
      "placeId": "pedlars-camp",
      "placeIds": ["north-road"],
      "timing": "from day 2 until the camp leaves"
    }
  ]
}
```

### A random table

```json
{
  "format": "dnd-campaign-pack",
  "version": 1.1,
  "title": "Road encounters",
  "tables": [
    {
      "id": "road-events",
      "name": "Road events",
      "mode": "die",
      "sides": 6,
      "rows": [
        { "from": 1, "to": 2, "text": "Nothing happens." },
        { "from": 3, "to": 4, "text": "A merchant cart with a broken wheel." },
        { "from": 5, "to": 6, "text": "Bandits demand a toll." }
      ]
    },
    {
      "id": "tavern-rumours",
      "name": "Tavern rumours",
      "mode": "list",
      "rows": [
        { "text": "The lighthouse is haunted.", "weight": 2 },
        { "text": "Smugglers use the old mine." }
      ]
    }
  ]
}
```
