/**
 * Pure extraction logic for src/data/spell-damage.ts (no Node imports, so the
 * data tests can import it).
 *
 * RULES COMPLIANCE: every value is read from the verbatim PHB 2024 spell
 * `effect` prose in src/data/spells.ts (PHB 2024 "Spell Descriptions"). Only
 * what the text states explicitly is extracted: damage dice, damage type,
 * the per-slot-level upcast dice and the cantrip tier levels. Effects, saves,
 * healing and riders are out of scope. A spell whose damage text does not match
 * one of the strict patterns below goes to the unparsed list with a reason; it
 * is never guessed.
 */
import { DAMAGE_TYPES } from '../src/data/damage-types.ts';

export interface SpellDamageHit {
  dice: string;
  type: string;
  label?: string;
}

export interface SpellDamageEntry {
  hits: SpellDamageHit[];
  upcast?: { perSlotLevel: string; fromLevel: number; type?: string };
  cantripScaling?: { atLevels: number[]; dicePerStep: string };
  cite: string;
}

export interface SpellDamageUnparsed {
  spellId: string;
  reason: string;
}

export interface SpellInput {
  id: string;
  name: string;
  level: number;
  effect: string;
}

export interface ExtractionResult {
  damage: Record<string, SpellDamageEntry>;
  unparsed: SpellDamageUnparsed[];
}

const TYPES = DAMAGE_TYPES.join('|');
const DICE = String.raw`\d+d\d+(?:\s*\+\s*\d+)?`;
const TYPED_HIT = new RegExp(String.raw`(${DICE})\s+(${TYPES})\s+damage`, 'g');
const UNTYPED_HIT = new RegExp(String.raw`(${DICE})\s+damage`, 'g');
// The scan has OCR slips in this heading ("Siot"), so any one word after "Spell" is accepted.
const UPCAST_HEAD = String.raw`Using a Higher-Level Spell \S+\.`;
const UPCAST_HEAD_START = new RegExp(`^${UPCAST_HEAD}`);
const UPCAST_HEAD_ANY = new RegExp(UPCAST_HEAD, 'g');
const CANTRIP_PREFIX = 'Cantrip Upgrade.';

/**
 * The scanned book text has a few OCR slips in dice ("ld10", "id8" for "1d10",
 * "1d8"). Fix only a lone l/i/I directly before `d<digits>`.
 */
function normalise(text: string): string {
  return text.replace(/(?<![A-Za-z0-9])[lIi](?=d\d)/g, '1').replace(/\s+/g, ' ').trim();
}

const UPCAST_PLAIN = new RegExp(
  String.raw`^${UPCAST_HEAD} The (?:extra |base )?(?:(${TYPES}) )?damage increases by (\d+d\d+) for (?:each|every) spe\S* sl\S* l\S+ above (\d+)\.$`,
);
const UPCAST_ALL = new RegExp(
  String.raw`^${UPCAST_HEAD} All the damage increases by (\d+d\d+) for (?:each|every) spe\S* sl\S* l\S+ above (\d+)\.$`,
);
const CANTRIP_TIERS = new RegExp(
  String.raw`^${CANTRIP_PREFIX.replace(/[.]/g, '\\.')} The damage increases by (\d+d\d+) when you reach levels (\d+) \((\d+d\d+)\), (\d+) \((\d+d\d+)\), and (\d+) \((\d+d\d+)\)\.$`,
);

// Higher-slot or cantrip text that adds projectiles (Magic Missile, Scorching Ray, Eldritch Blast).
const PROJECTILE_COUNT = /\b(?:one (?:more|additional)|creates (?:\w+ )?)\s*(?:dart|ray|beam)s?\b|\b(?:two|three|four) beams\b/i;
const CONDITIONAL_SELF_DAMAGE = /\bexpels you and deals\b/i;
// Prismatic Spray: each target is struck by ONE ray chosen by a d8 roll (PHB 2024 p.306, Prismatic Rays table), so the table's damage lines are alternatives, not a sum.
const RANDOM_RAY_TABLE = /\bconsulting the Prismatic Rays table\b/i;
function diceCount(dice: string): number {
  return Number(dice.split('d')[0]);
}

export function extractSpellDamage(spells: readonly SpellInput[]): ExtractionResult {
  const damage: Record<string, SpellDamageEntry> = {};
  const unparsed: SpellDamageUnparsed[] = [];
  const sorted = [...spells].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  for (const spell of sorted) {
    // Tables and stat blocks that follow a markdown heading line in the scanned text belong to
    // other rules (or other spells), so only the prose before the first heading is read.
    const prose = spell.effect.split(/^#{1,6} /m)[0];
    const paragraphs = prose.split(/\n\s*\n/).map(normalise).filter(Boolean);
    // A cantrip has no spell slot level, so a slot-level paragraph in a cantrip's text is the next spell's
    // text leaking in from the scan (Ray of Frost); it is dropped.
    const upcastParas =
      spell.level === 0 ? [] : paragraphs.filter((p) => UPCAST_HEAD_START.test(p));
    const cantripParas = paragraphs.filter((p) => p.startsWith(CANTRIP_PREFIX));
    const mainText = paragraphs
      .filter((p) => !UPCAST_HEAD_START.test(p) && !p.startsWith(CANTRIP_PREFIX))
      .join(' ');

    // A paragraph can hold several "Using a Higher-Level Spell Slot." sentences.
    const upcastSentenceCount = upcastParas.reduce(
      (n, p) => n + (p.match(UPCAST_HEAD_ANY)?.length ?? 0),
      0,
    );

    const typed = [...mainText.matchAll(TYPED_HIT)];
    const untyped = [...mainText.matchAll(UNTYPED_HIT)];
    const upcastMentionsDamage = upcastParas.some((p) => /damage/i.test(p));
    const cantripMentionsDamage = cantripParas.some((p) => /damage/i.test(p));

    const fail = (reason: string) => unparsed.push({ spellId: spell.id, reason });

    if (untyped.length > 0) {
      fail('damage dice are stated without a fixed damage type (type chosen or not named)');
      continue;
    }
    const hits: SpellDamageHit[] = [];
    for (const m of typed) {
      const dice = m[1].replace(/\s+/g, '');
      const type = m[2];
      if (!hits.some((h) => h.dice === dice && h.type === type)) hits.push({ dice, type });
    }
    if (hits.length === 0) {
      if (upcastMentionsDamage || cantripMentionsDamage) {
        fail('scaling text mentions damage but no "NdM <Type> damage" is stated');
      }
      continue;
    }

    // Several darts, rays or beams each deal the stated dice, and a higher slot or cantrip tier adds
    // projectiles instead of dice, so one roll would be a wrong total. Not modelled; shown as text only.
    if ([...upcastParas, ...cantripParas].some((p) => PROJECTILE_COUNT.test(p))) {
      fail('each dart, ray or beam deals the stated dice and the projectile count scales; not modelled');
      continue;
    }
    // The stated damage is dealt to the caster only when the stone is damaged, not by casting the spell.
    if (CONDITIONAL_SELF_DAMAGE.test(mainText)) {
      fail('the stated damage is conditional (dealt to the caster if the stone is destroyed), not from casting');
      continue;
    }
    // The ray (and so the damage type) is picked per target by a d8 roll; the table rows are alternatives.
    if (RANDOM_RAY_TABLE.test(mainText)) {
      fail('each target is hit by one ray chosen by a d8 roll (Prismatic Rays table); not modelled');
      continue;
    }
    const entry: SpellDamageEntry = {
      hits,
      cite: `PHB 2024 "Spell Descriptions": ${spell.name}`,
    };

    if (upcastSentenceCount > 1) {
      fail('more than one higher-level sentence');
      continue;
    }
    if (upcastParas.length === 1 && upcastMentionsDamage) {
      const p = upcastParas[0];
      const all = UPCAST_ALL.exec(p);
      const plain = UPCAST_PLAIN.exec(p);
      if (all) {
        entry.upcast = { perSlotLevel: all[1], fromLevel: Number(all[2]) + 1 };
      } else if (plain) {
        const [, type, dice, above] = plain;
        if (hits.length > 1 && !(type && hits.filter((h) => h.type === type).length === 1)) {
          fail('upcast dice apply to one of several damage hits; which one is not stated plainly');
          continue;
        }
        if (type && !hits.some((h) => h.type === type)) {
          fail('upcast names a damage type that is not among the stated hits');
          continue;
        }
        entry.upcast = { perSlotLevel: dice, fromLevel: Number(above) + 1 };
          if (hits.length > 1) entry.upcast.type = type;
      } else {
        fail('higher-level damage text is not a plain "increases by NdM for each slot level above N"');
        continue;
      }
    } else if (upcastParas.length > 1) {
      fail('more than one higher-level paragraph');
      continue;
    }

    if (cantripParas.length === 1 && cantripMentionsDamage) {
      const m = CANTRIP_TIERS.exec(cantripParas[0]);
      if (!m) {
        fail('cantrip upgrade text is not the plain "increases by NdM when you reach levels 5, 11, 17" form');
        continue;
      }
      const levels = [Number(m[2]), Number(m[4]), Number(m[6])];
      const step = m[1];
      const stepCount = diceCount(step);
      const tiers = [m[3], m[5], m[7]];
      const first = hits[0].dice;
      const baseCount = diceCount(first);
      const consistent =
        hits.length === 1 &&
        tiers.every(
          (t, i) => t === `${baseCount + stepCount * (i + 1)}d${step.split('d')[1]}`,
        );
      if (!consistent) {
        fail('cantrip tier dice do not equal base plus the stated step');
        continue;
      }
      entry.cantripScaling = { atLevels: levels, dicePerStep: step };
    } else if (cantripParas.length > 1) {
      fail('more than one cantrip upgrade paragraph');
      continue;
    }

    damage[spell.id] = entry;
  }
  return { damage, unparsed };
}

const q = (s: string): string => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Render the checked-in module text deterministically (LF line endings). */
export function renderSpellDamageModule(result: ExtractionResult): string {
  const lines: string[] = [];
  lines.push(`/**
 * Spell damage data: dice, damage type, upcast dice per slot level and cantrip
 * tiers, exactly as the PHB 2024 spell text states them. No effects, saves,
 * healing or riders.
 *
 * GENERATED FILE, DO NOT HAND-EDIT. Produced by scripts/extract-spell-damage.ts
 * from the verbatim \`effect\` prose in src/data/spells.ts. Run
 * \`npm run gen:spell-damage\`; \`npm run gen:spell-damage:check\` fails if this
 * file drifts. Spells whose damage text is not unambiguous are listed in
 * SPELL_DAMAGE_UNPARSED with a reason and are never guessed.
 *
 * Source: PHB 2024 "Spell Descriptions" (Docs/PlayersHandbook.md).
 */
import type { DamageType } from './damage-types';

export interface SpellDamageHit {
  dice: string;
  type: DamageType;
  label?: string;
}

export interface SpellDamageData {
  hits: SpellDamageHit[];
  /** Extra dice per spell slot level above the spell's level (fromLevel is the first slot level that gains it). */
  /** With several damage hits, type names the one hit the extra dice are added to. */
  upcast?: { perSlotLevel: string; fromLevel: number; type?: DamageType };
  /** Cantrip tiers: dicePerStep is added at each of atLevels (character levels). */
  cantripScaling?: { atLevels: number[]; dicePerStep: string };
  cite: string;
}

export interface SpellDamageUnparsedEntry {
  spellId: string;
  reason: string;
}

export const SPELL_DAMAGE: Record<string, SpellDamageData> = {`);
  for (const id of Object.keys(result.damage)) {
    const e = result.damage[id];
    const hits = e.hits.map((h) => `{ dice: ${q(h.dice)}, type: ${q(h.type)} }`).join(', ');
    const parts = [`hits: [${hits}]`];
    if (e.upcast) {
        const typePart = e.upcast.type ? `, type: ${q(e.upcast.type)}` : '';
      parts.push(
        `upcast: { perSlotLevel: ${q(e.upcast.perSlotLevel)}, fromLevel: ${e.upcast.fromLevel}${typePart} }`,
      );
    }
    if (e.cantripScaling) {
      parts.push(
        `cantripScaling: { atLevels: [${e.cantripScaling.atLevels.join(', ')}], dicePerStep: ${q(e.cantripScaling.dicePerStep)} }`,
      );
    }
    parts.push(`cite: ${q(e.cite)}`);
    lines.push(`  ${q(id)}: {\n    ${parts.join(',\n    ')},\n  },`);
  }
  lines.push('};', '', 'export const SPELL_DAMAGE_UNPARSED: SpellDamageUnparsedEntry[] = [');
  for (const u of result.unparsed) {
    lines.push(`  { spellId: ${q(u.spellId)}, reason: ${q(u.reason)} },`);
  }
  lines.push('];', '');
  return lines.join('\n');
}
