# Campaign pack format (version 1)

A campaign pack is one JSON file that adds places, NPCs, encounters, quests, factions, sessions, notes, custom monsters and random tables to a campaign in the DM tools. Claude or any other tool can write it. The machine-readable schema is `src/data/dm-pack.schema.json` (JSON Schema draft 2020-12). The app reads the file, shows a report, and imports nothing until you confirm.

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
| `version` | whole number | yes | Always `1`. |
| `title` | text, up to 100 | no | Name of the pack. |
| `campaign` | text, up to 100 | no | Campaign name (informational). |
| `description` | text, up to 2000 | no | What the pack contains. |
| `generator` | text, up to 200 | no | Who or what wrote the pack, for example `Claude`. |
| `places`, `npcs`, `encounters`, `quests`, `factions`, `sessions`, `notes`, `monsters`, `tables` | list | no | The entities, described below. |

## Ids and links

- Every entity has an `id` that matches `^[a-z0-9][a-z0-9_-]{0,63}$`: lowercase letters, digits, `-` and `_`, at most 64 characters, starting with a letter or digit.
- All entities share one id namespace. An id may be used once in the whole pack. The second use is skipped and reported.
- Keep ids stable. When a later pack reuses an id, the app can tell the entity is already in the campaign and ask what to do.
- Typed reference fields (`parentId`, `placeId`, `giverNpcId`, `leaderNpcId`, `monsterId`) hold the id of another entity. An id that is not in the pack is kept as plain text and reported as a warning.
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

`kind` values: `kingdom`, `region`, `city`, `town`, `village`, `hamlet`, `pointOfInterest`, `dungeon`, `building`, `other`.

### npcs

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `role` | text, up to 120 | no | For example `Innkeeper` or `Guard captain`. The app uses it to suggest an existing stat block when you give none. |
| `placeId` | id of a place | no | |
| `description` | text, up to 50000 | no | |
| `statBlockRef` | stat block reference | no | A Library creature. |
| `statBlock` | inline stat block | no | A custom stat block. |

Give `statBlockRef` or `statBlock`, or neither. If both are present, only `statBlock` is used. With neither, the app suggests an existing Monster Manual 2024 NPC stat block from the role. It never invents numbers.

### encounters

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `placeId` | id of a place | no | |
| `notes` | text, up to 4000 | no | |
| `combatants` | list of combatants, up to 60 | no | |

An encounter holds at most 60 creatures in total (the sum of the combatant `count` values). An encounter over that is skipped.

### quests

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `status` | `open`, `done` or `dropped` | no | Default `open`. |
| `giverNpcId` | id of an NPC | no | |
| `placeId` | id of a place | no | |
| `description` | text, up to 50000 | no | |

### factions

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | id | yes | |
| `name` | text, up to 100 | yes | |
| `leaderNpcId` | id of an NPC | no | |
| `description` | text, up to 50000 | no | |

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

Row fields: `text` (required, up to 200), `weight` (list tables, whole number 1 to 100, default 1), `from` and `to` (die tables, whole numbers 1 to 1000). Fields that do not belong to the table's mode are ignored.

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

## What the app does with a pack

- A campaign holds at most 500 journal entries (places, NPCs, quests, factions, sessions and notes together) and 40 random tables. An entry that does not fit is reported as an error and skipped; the rest of the pack is still imported.
- An entry that matches one the DM already has (same kind and the same name ignoring case and punctuation, or the same pack id from an earlier import of the same campaign) is a duplicate. The DM chooses skip, overwrite or keep both for each one, or skip all or overwrite all. Overwrite keeps the existing entry, so links to it keep working.
- The app exports a campaign in this same format. An entry that came from a pack keeps its pack id. Any other entry gets an id made from its kind and title, for example `npc-marta-voss`, made unique and never random, so the same campaign always exports to the same ids. A `[[Title]]` in a description is written as `[[id:...]]` when the title names exactly one exported entry.
- Combatants in an exported encounter are grouped by Library creature and name. A creature typed in by hand is exported with an inline stat block.

## Examples

### A village with NPCs and a quest

```json
{
  "format": "dnd-campaign-pack",
  "version": 1,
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
  "version": 1,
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

### A small kingdom with a faction

```json
{
  "format": "dnd-campaign-pack",
  "version": 1,
  "title": "The Marches",
  "places": [
    { "id": "marches", "name": "The Marches", "kind": "kingdom", "description": "A kingdom of river towns." },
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

### A random table

```json
{
  "format": "dnd-campaign-pack",
  "version": 1,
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
