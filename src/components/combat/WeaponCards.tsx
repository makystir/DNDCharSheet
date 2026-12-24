import { useState } from 'react';
import { Lock, Swords, Target } from 'lucide-react';
import type { Character } from '../../types/character';
import type { MasteryProperty } from '../../data/weapons';
import { proficiencyBonus } from '../../logic/abilities';
import { formatSigned } from '../../logic/breakdown';
import { exhaustionLevelOf, withExhaustion } from '../../logic/conditions';
import { getCondition } from '../../data/conditions';
import {
  attackerConditionSuggestions,
  equippedWeapons,
  fireAmmo,
  matchingAmmunition,
  characterUnarmedStrike,
  weaponAttackProfile,
  type EquippedWeapon,
} from '../../logic/attacks';
import { fightingStyleNotes, savageAttackerState, toggleSavageAttackerUsed } from '../../logic/attack-effects';
import { getEquipment } from '../../data/equipment';
import { grazeDamage, itemMasteryStatus, toppleDc } from '../../logic/weapon-mastery';
import {
  resolveMasteryLockedTooltip,
  resolveWeaponMasteryTooltip,
  resolveWeaponPropertyChips,
} from '../../logic/tooltip-content';
import { useViewMode } from '../../hooks/useViewMode';
import { Card } from '../shared/Card';
import { SectionHeader } from '../shared/SectionHeader';
import { CalculatedValue } from '../shared/CalculatedValue';
import { ContentTooltip } from '../shared/ContentTooltip';
import { ViewModeToggle } from '../shared/ViewModeToggle';
import { PinButton } from '../shared/PinButton';
import { isPinned, pinnedFirst, togglePinnedWeapon } from '../../logic/pins';
import { hasPactOfTheBlade, setPactWeapon } from '../../logic/pact-tome';
import { hasSacredWeapon, setSacredWeapon } from '../../logic/sacred-weapon';
import { BREATH_WEAPON_RESOURCE_ID, breathWeaponProfile } from '../../logic/breath-weapon';
import { extraAttackSummary } from '../../logic/extra-attack';
import { psychicBladeProfiles } from '../../logic/psychic-blades';
import { spendResource, usesUnitLabel } from '../../logic/resources';
import { AttackRollControls } from './AttackRollControls';
import { WildShapeRows } from './WildShapeRows';
import { criticalRange, withCriticalNote } from '../../logic/attack-rolls';
import styles from './WeaponCards.module.css';

export interface WeaponCardsProps {
  character: Character;
  /** Needed to use ammunition when an Ammunition weapon's attack is rolled. */
  onChange?: (next: Character) => void;
  /** Told which ammunition stack lost a piece (feeds the Ammunition card's 'fired' count). */
  onAmmoFired?: (ammoItemId: string) => void;
}

function newEffectId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `effect-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const titleCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Damage as text: dice plus the signed flat part, e.g. "1d8+3". */
const damageText = (dice: string, flat: number) => `${dice}${formatSigned(flat)}`;

/**
 * Weapons panel for the Combat tab (Stage A5d). Ported from PWACharSheet's
 * WeaponCards: a Card with a ViewModeToggle (cards / compact list), and two-line
 * weapon cards. Line 1 is the full weapon name (never truncated); line 2 holds
 * the stats and the Attack button. Every number is a CalculatedValue whose
 * Breakdown comes from logic/attacks.ts and logic/weapon-mastery.ts. No rule is
 * computed here.
 *
 * Deviations from the PWA: the weapons are the character's EQUIPPED inventory
 * weapons (equipped.weaponItemIds), so there are no add/edit/delete buttons (the
 * Inventory page owns equipping), no rune manager, and no drag reorder. The
 * mobile long-press context menu is phased.
 *
 * Combat declutter: this is the one "Attacks" card. It defaults to the compact
 * list (one row per weapon) and ends with the Unarmed Strike row, which every
 * character can make (PHB 2024 "Unarmed Strike"), so there is no separate card.
 */
export function WeaponCards({ character, onChange, onAmmoFired }: WeaponCardsProps) {
  const { mode: viewMode, setMode: setViewMode } = useViewMode('viewmode-weapons', 'list');
  // Per-item "wielded two-handed" choice for Versatile weapons (UI state only).
  const [twoHanded, setTwoHanded] = useState<Record<string, boolean>>({});
  // Pinned weapons are listed first (UX report P18).
  const weapons = pinnedFirst(equippedWeapons(character), (e) => e.item.id, character.pinnedWeapons);
  const pb = proficiencyBonus(character.level);
  const styleNotes = fightingStyleNotes(character).filter((n) => !n.startsWith('Two-Weapon Fighting'));
  const savage = savageAttackerState(character);
  const extra = extraAttackSummary(character);
  const unresolved = (character.equipped?.weaponItemIds ?? []).length - weapons.length;
  // Advantage / Disadvantage your own conditions suggest (PHB 2024 "Conditions"):
  // a reminder only, the roll toggles stay manual.
  const conditionLines = attackerConditionSuggestions(character).map((s) => {
    const name = getCondition(s.conditionId)?.name ?? s.conditionId;
    const side = s.side === 'advantage' ? 'Advantage' : 'Disadvantage';
    return s.situational ? `${side} from ${name} (${s.situational.replace(/\.$/, '').toLowerCase()})` : `${side} from ${name}`;
  });

  const renderMastery = (entry: EquippedWeapon, abilityMod: number) => {
    const status = itemMasteryStatus(character, entry.item);
    const mastery: MasteryProperty = entry.weapon.mastery;
    const name = titleCase(mastery);
    if (!status.usable) {
      const tip = resolveMasteryLockedTooltip(status.reason ?? 'not-chosen');
      const chip = (
        <span className={styles.lockedChip}>
          <Lock size={12} aria-hidden="true" />
          {name} (locked)
        </span>
      );
      return tip ? (
        <ContentTooltip content={tip} className={styles.chipTrigger}>
          {chip}
        </ContentTooltip>
      ) : (
        chip
      );
    }
    const tip = resolveWeaponMasteryTooltip(mastery);
    const chip = <span className={styles.masteryChip}>{name} (mastery)</span>;
    return (
      <>
        {tip ? (
          <ContentTooltip content={tip} className={styles.chipTrigger}>
            {chip}
          </ContentTooltip>
        ) : (
          chip
        )}
        {mastery === 'graze' && (
          <span className={styles.stat}>
            <span className={styles.statLabel}>Graze</span>
            <CalculatedValue
              label={`${entry.weapon.name} Graze damage`}
              breakdown={grazeDamage(abilityMod)}
              className={styles.valueBtn}
            />
          </span>
        )}
        {mastery === 'topple' && (
          <span className={styles.stat}>
            <span className={styles.statLabel}>Topple DC</span>
            <CalculatedValue
              label={`${entry.weapon.name} Topple DC`}
              breakdown={toppleDc(abilityMod, pb)}
              className={styles.valueBtn}
            />
          </span>
        )}
      </>
    );
  };

  const renderCard = (entry: EquippedWeapon) => {
    const { item, weapon } = entry;
    const canTwoHand = weapon.properties.includes('versatile') && weapon.versatileDice !== undefined;
    const isTwoHanded = canTwoHand && twoHanded[item.id] === true;
    const profile = weaponAttackProfile(character, item, { twoHanded: isTwoHanded });
    if (!profile) return null;
    const { damage } = profile;
    // Static attack bonus is a D20 Test total: show the Exhaustion penalty (PHB 2024 L21024).
    const attackBreakdown = withCriticalNote(withExhaustion(profile.attack.breakdown, exhaustionLevelOf(character)), criticalRange(character));
    const chips = resolveWeaponPropertyChips(weapon);
    const pin = onChange && (
      <PinButton
        name={weapon.name}
        pinned={isPinned(character.pinnedWeapons, item.id)}
        onToggle={() => onChange(togglePinnedWeapon(character, item.id))}
      />
    );

    // Ammunition weapons use one piece per attack (PHB 2024 "Ammunition", L9304).
    const usesAmmo = weapon.properties.includes('ammunition');
    const ammoStacks = usesAmmo ? matchingAmmunition(character, weapon) : [];
    const ammoLeft = ammoStacks.reduce((sum, s) => sum + Math.max(0, s.quantity), 0);
    const ammoName =
      ammoStacks[0]?.name ??
      (ammoStacks[0]?.catalogId ? getEquipment(ammoStacks[0].catalogId)?.name : undefined) ??
      weapon.ammunitionType ??
      'ammunition';
    const ammoLine = usesAmmo && (
      <span className={styles.stat} data-testid={`weapon-ammo-${item.id}`}>
        <Target size={14} aria-hidden="true" />
        <span className={styles.statLabel}>Ammo</span>
        {ammoStacks.length === 0 ? `No ${weapon.ammunitionType ?? 'ammunition'} in inventory` : `${ammoLeft} ${ammoName}`}
      </span>
    );
    const attackButton = (
      <AttackRollControls
        character={character}
        name={weapon.name}
        attackModifiers={profile.attack.breakdown.components}
        damage={damage}
        riderContext={{ attack: 'weapon', heavy: weapon.properties.includes('heavy'), pactWeapon: character.equipped?.pactWeaponItemId === item.id, strength: profile.attack.ability === 'str' }}
        blockedReason={usesAmmo && ammoLeft === 0 ? `No ${weapon.ammunitionType ?? 'ammunition'} left. Add more on the Inventory page.` : null}
        onCharacterChange={onChange}
        onAttackRolled={(current) => {
          if (!usesAmmo) return;
          const fired = fireAmmo(current, weapon);
          if (fired.consumed) {
            onChange?.(fired.character);
            if (fired.ammoItemId) onAmmoFired?.(fired.ammoItemId);
          }
        }}
      />
    );

    const stats = (
      <>
        <span className={styles.stat}>
          <span className={styles.statLabel}>Attack</span>
          <CalculatedValue
            label={`${weapon.name} attack bonus`}
            breakdown={attackBreakdown}
            className={styles.valueBtn}
          >
            {formatSigned(attackBreakdown.total)}
          </CalculatedValue>
        </span>
        <span className={styles.stat}>
          <span className={styles.statLabel}>Damage</span>
          <CalculatedValue
            label={`${weapon.name} damage`}
            breakdown={damage.breakdown}
            className={styles.valueBtn}
          >
            {damageText(damage.dice, damage.flat)} {damage.damageType}
          </CalculatedValue>
        </span>
        {ammoLine}
        {canTwoHand && (
          <label className={styles.versatile}>
            <input
              type="checkbox"
              checked={isTwoHanded}
              aria-label={`${weapon.name} wielded two-handed`}
              onChange={(e) => setTwoHanded((prev) => ({ ...prev, [item.id]: e.target.checked }))}
            />
            Two-handed ({weapon.versatileDice})
          </label>
        )}
        {onChange && hasPactOfTheBlade(character) && weapon.range === 'melee' && (
          <label className={styles.versatile}>
            <input
              type="checkbox"
              checked={character.equipped?.pactWeaponItemId === item.id}
              aria-label={`Use ${weapon.name} as my Pact of the Blade weapon`}
              onChange={(e) => onChange(setPactWeapon(character, e.target.checked ? item.id : undefined))}
            />
            Pact weapon (Charisma)
          </label>
        )}
        {onChange && hasSacredWeapon(character) && weapon.range === 'melee' && (
          <label className={styles.versatile}>
            <input
              type="checkbox"
              checked={character.equipped?.sacredWeaponItemId === item.id}
              aria-label={`Use ${weapon.name} as my Sacred Weapon`}
              onChange={(e) => onChange(setSacredWeapon(character, e.target.checked ? item.id : undefined))}
            />
            Sacred Weapon (Charisma)
          </label>
        )}
      </>
    );

    // Weapon properties (Finesse, Light, Thrown...) with their rule tooltips.
    const chipList = chips.map((chip) =>
      chip.tooltip ? (
        <ContentTooltip key={chip.label} content={chip.tooltip} className={styles.chipTrigger}>
          <span className={styles.chip}>{chip.label}</span>
        </ContentTooltip>
      ) : (
        <span key={chip.label} className={styles.chip}>
          {chip.label}
        </span>
      ),
    );

    const proficiencyNote = !profile.proficiency.proficient && (
      <span className={styles.note}>Not proficient: {profile.proficiency.reason}</span>
    );

    if (viewMode === 'list') {
      return (
        <li key={item.id} className={styles.listRow} data-testid={`weapon-list-row-${item.id}`}>
          <span className={styles.name}>
            {weapon.name}
            {pin}
          </span>
          <div className={styles.statsLine}>
            {stats}
            {chipList}
            {renderMastery(entry, profile.attack.abilityMod)}
            {attackButton}
          </div>
          {proficiencyNote}
        </li>
      );
    }

    return (
      <li key={item.id} className={styles.weaponCard} data-testid={`weapon-card-${item.id}`}>
        {/* Line 1: the full weapon name, never truncated. */}
        <div className={styles.name}>
          {weapon.name}
          {pin}
        </div>
        {/* Line 2: stats and the Attack button. */}
        <div className={styles.statsLine}>
          {stats}
          {attackButton}
        </div>
        <div className={styles.chipLine}>
          {chipList}
          {renderMastery(entry, profile.attack.abilityMod)}
        </div>
        {proficiencyNote}
      </li>
    );
  };

  // Soulknife Psychic Blades (PHB 2024 Rogue, Soulknife, Level 3): two rows, shown only for a Soulknife.
  const rowClassName = viewMode === 'list' ? styles.listRow : styles.weaponCard;
  const bladeRows = psychicBladeProfiles(character).map((blade) => {
    const attackBreakdown = withCriticalNote(withExhaustion(blade.attack.breakdown, exhaustionLevelOf(character)), criticalRange(character));
    const vexTip = resolveWeaponMasteryTooltip('vex');
    const vexChip = <span className={styles.masteryChip}>Vex (mastery)</span>;
    return (
      <li key={blade.id} className={rowClassName} data-testid={`psychic-blade-row-${blade.id}`}>
        <span className={styles.name}>{blade.name}</span>
        <div className={styles.statsLine}>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Attack</span>
            <CalculatedValue label={`${blade.name} attack bonus`} breakdown={attackBreakdown} className={styles.valueBtn}>
              {formatSigned(attackBreakdown.total)}
            </CalculatedValue>
          </span>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Damage</span>
            <CalculatedValue label={`${blade.name} damage`} breakdown={blade.damage.breakdown} className={styles.valueBtn}>
              {damageText(blade.damage.dice, blade.damage.flat)} {blade.damage.damageType}
            </CalculatedValue>
          </span>
          <span className={styles.chip}>Finesse</span>
          <span className={styles.chip}>Thrown (60/120)</span>
          {vexTip ? (
            <ContentTooltip content={vexTip} className={styles.chipTrigger}>
              {vexChip}
            </ContentTooltip>
          ) : (
            vexChip
          )}
          <AttackRollControls
            character={character}
            name={blade.name}
            attackModifiers={blade.attack.breakdown.components}
            damage={blade.damage}
            riderContext={{ attack: 'weapon', strength: blade.attack.ability === 'str' }}
            onCharacterChange={onChange}
          />
        </div>
        <span className={styles.note}>{blade.timing}</span>
        {!blade.proficient && <span className={styles.note}>Not proficient: none of your classes trains you with Simple weapons.</span>}
      </li>
    );
  });

  // Unarmed Strike (PHB 2024 "Unarmed Strike"): attack, damage, grapple and shove DCs.
  const strike = characterUnarmedStrike(character);
  // Static attack bonus is a D20 Test total: show the Exhaustion penalty (PHB 2024 L21024).
  const strikeAttack = withCriticalNote(withExhaustion(strike.attack, exhaustionLevelOf(character)), criticalRange(character));
  const unarmedRow = (
    <li
      key="unarmed-strike"
      className={viewMode === 'list' ? styles.listRow : styles.weaponCard}
      data-testid="unarmed-strike-card"
    >
      <span className={styles.name}>Unarmed Strike</span>
      <div className={styles.statsLine}>
        <span className={styles.stat}>
          <span className={styles.statLabel}>Attack</span>
          <CalculatedValue label="Unarmed Strike attack bonus" breakdown={strikeAttack} className={styles.valueBtn}>
            {formatSigned(strikeAttack.total)}
          </CalculatedValue>
        </span>
        <span className={styles.stat}>
          <span className={styles.statLabel}>Damage</span>
          <CalculatedValue label="Unarmed Strike damage" breakdown={strike.damage} className={styles.valueBtn}>
            {strike.dice === undefined ? strike.damage.total : damageText(strike.dice, strike.damage.total)} bludgeoning
          </CalculatedValue>
        </span>
        <span className={styles.stat}>
          <span className={styles.statLabel}>Grapple DC</span>
          <CalculatedValue label="Grapple DC" breakdown={strike.grappleDc} className={styles.valueBtn} />
        </span>
        <span className={styles.stat}>
          <span className={styles.statLabel}>Shove DC</span>
          <CalculatedValue label="Shove DC" breakdown={strike.shoveDc} className={styles.valueBtn} />
        </span>
        <AttackRollControls
          character={character}
          name="Unarmed Strike"
          riderContext={{ attack: 'unarmed', strength: strike.ability === 'str' }}
          onCharacterChange={onChange}
          attackModifiers={strike.attack.components}
          damage={
            strike.dice === undefined
              ? { dice: String(strike.damage.total), flat: 0, breakdown: strike.damage, damageType: 'bludgeoning' }
              : { dice: strike.dice, flat: strike.damage.total, breakdown: strike.damage, damageType: 'bludgeoning' }
          }
        />
      </div>
      {(strike.notes ?? []).map((note) => (
        <span key={note} className={styles.note} data-testid="unarmed-strike-note">
          {note}
        </span>
      ))}
    </li>
  );

  // Dragonborn Breath Weapon (PHB 2024 "Dragonborn Traits: Breath Weapon"): an Attack-action replacement.
  const breath = breathWeaponProfile(character);
  const rowClass = viewMode === 'list' ? styles.listRow : styles.weaponCard;
  const breathRow =
    breath?.status === 'todo' ? (
      <li key="breath-weapon" className={rowClass} data-testid="breath-weapon-todo">
        <span className={styles.name}>Breath Weapon</span>
        <p className={styles.note}>To do: {breath.reason}</p>
      </li>
    ) : breath ? (
      <li key="breath-weapon" className={rowClass} data-testid="breath-weapon-row">
        <span className={styles.name}>Breath Weapon</span>
        <div className={styles.statsLine}>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Dex save DC</span>
            <CalculatedValue label="Breath weapon save DC" breakdown={breath.saveDc} className={styles.valueBtn} />
          </span>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Damage</span>
            <CalculatedValue label="Breath weapon damage dice" breakdown={breath.damage} className={styles.valueBtn}>
              {breath.dice} {breath.damageType}
            </CalculatedValue>
          </span>
          <span className={styles.stat}>
            <span className={styles.statLabel}>Area</span>
            {breath.shapes}
          </span>
          {breath.resource && (
            <span className={styles.stat}>
              <span className={styles.statLabel}>Uses</span>
              {breath.resource.remaining} / {breath.resource.max} {usesUnitLabel(breath.resource, breath.resource.max)}
            </span>
          )}
          {onChange && breath.resource && (
            <button
              type="button"
              className={styles.attackBtn}
              disabled={breath.resource.remaining <= 0}
              aria-label="Use breath weapon"
              onClick={() => onChange(spendResource(character, BREATH_WEAPON_RESOURCE_ID))}
            >
              Use
            </button>
          )}
        </div>
        <span className={styles.note}>
          Replaces one attack of the Attack action. Half damage on a successful save.
        </span>
      </li>
    ) : null;

  return (
    <Card>
      <SectionHeader
        icon={Swords}
        title="Attacks"
        action={<ViewModeToggle mode={viewMode} onChange={setViewMode} label="Attacks view" />}
      />
      <p className={styles.manageHint}>
        {weapons.length === 0 ? 'No weapons equipped. Equip one' : 'Add, remove, or equip weapons'} on the{' '}
        <a className={styles.manageLink} href="#inventory">
          Inventory page
        </a>
        .
      </p>
      {extra && (
        <p className={styles.note} data-testid="extra-attack-line">
          Attack action:{' '}
          <CalculatedValue label="Number of attacks" breakdown={extra.breakdown} className={styles.valueBtn}>
            {`${extra.attacks} ${extra.attacks === 1 ? 'attack' : 'attacks'}`}
          </CalculatedValue>
          {extra.pactWeaponAttacks !== undefined && ` (${extra.pactWeaponAttacks} with your pact weapon)`}
        </p>
      )}
      {conditionLines.length > 0 && (
        <p className={styles.conditionHint} role="note" data-testid="attack-condition-hint">
          Your conditions: {conditionLines.join('; ')}. Rolls use the suggested mode; tap Adv or Dis after rolling to reroll.
        </p>
      )}
      {styleNotes.map((note) => (
        <p key={note} className={styles.note} data-testid="fighting-style-note">
          {note}
        </p>
      ))}
      {savage.held && onChange && (
        <label className={styles.versatile}>
          <input
            type="checkbox"
            checked={savage.used}
            aria-label="Savage Attacker used this turn"
            onChange={() => onChange(toggleSavageAttackerUsed(character, newEffectId()))}
          />
          Savage Attacker used this turn (roll the damage dice twice, use either)
        </label>
      )}
      <ul
        className={viewMode === 'list' ? styles.list : styles.cardGrid}
        aria-label="Equipped weapons"
      >
        {weapons.map(renderCard)}
        {bladeRows}
        {unarmedRow}
        {breathRow}
        <WildShapeRows character={character} onChange={onChange} rowClassName={rowClass} />
      </ul>
      {unresolved > 0 && (
        <p className={styles.note}>
          {unresolved} equipped item{unresolved === 1 ? '' : 's'} could not be shown because{' '}
          {unresolved === 1 ? 'it is' : 'they are'} not a catalog weapon.
        </p>
      )}
    </Card>
  );
}
