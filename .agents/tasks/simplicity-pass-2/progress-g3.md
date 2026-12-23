# Group 3 progress (Combat, Spells, Level Up, and the unread areas)

## 15 Combat Fight card and top row
- Fight card is one line: "Fight" label, Round, Initiative with its Mod, then Start fight / Next round, Roll initiative, End fight. The hint paragraph moved into the primary button's title. The live status stays (empty it takes no space).
- `HouseRuleIndicator compact`: one line of rule chips; each chip opens a ContentTooltip with the full rule text. It shares a row (`quietRow`) with the jump links; on a wide page the row hides when no rule is on. Other pages keep the full indicator.

## 16 Combat Hit Points card mirrors the HP sheet
- One `Amount` field and three buttons: Damage, Heal, Temp HP. Damage options (type, flat, Resistance/Vulnerability/Immunity/Critical Hit, Temp HP absorb, Knock out) stay in the existing "Damage options" fold. The damage preview shows under a caption "If this amount is damage:". The Damage button title says "Apply N damage after modifiers".
- Heading "Take damage" is now "Change Hit Points". The Temp HP rule tooltip trigger is named "About Temp HP" (the button "Temp HP" is the action).
- Keep/replace Temp HP prompt unchanged. Tests updated (HitPoints, ConcentrationUi, CombatPage.ux).

## 13 and 34 Spells
- `CounterChip`: "Prepared 4 / 6" and "Cantrips 2 / 3" (single class and per class in multiclass). Both numbers keep their CalculatedValue breakdowns; the label opens a tooltip with the rule in words (including that always-prepared spells do not count). Always-prepared names: one quiet line "Always prepared: ...".
- Spell slots section collapsed by default under a new storage key (`dnd-collapse-spell-slots-v2`) so older saved states do not apply. Slots stay in the vitals bar.

## 27 and 28 Level Up
- DM code card removed. One line in the Level card: "Got an award code from your DM? Quick tools, then Redeem." The fold is now "Multiclass and history".
- Leveling mode is one row ("How do you level?" with the Milestone/XP control, tooltip keeps the rule text). When To do is 0, the Next level / Level up block leads the Level card; otherwise it stays after the level row.

## Unread areas (report warning)
- Class & Features body (HR-8): effects longer than 160 characters show a one-sentence preview with the full text under More (a `details`); short text unchanged. Source line unchanged.
- Companions (HR-9): the Add creature button already sits in the card header, so no second button was added. The creatures and people empty states are one sentence plus a short tip.
- Review step: "To do" (what blocks finishing) moved right after "At a glance"; "These are needed before you can finish:" is now "Needed before you can finish:". The reminders sentence is unchanged (a test asserts it). The 6-line summary fold (item 33) is not in this group.
- USER-GUIDE.md was not read in depth.
- Not changed: HR-3 (rest pointer). It is the only route to Hit Dice on the Overview, so I kept its two routes.

## Owner hand-check list
1. Combat: the Fight card is one row. Turn on Rolled HP in Settings: a small "Optional rules on" row with a Rolled HP chip appears above the strip; tap the chip for the full rule. Narrow window: the jump links sit in the same row.
2. Combat > Hit Points: type 5, press Damage, Heal or Temp HP (one Amount box). Open "Damage options" for type, Resistance, Critical Hit, Knock out.
3. Spells > Prepared: chips read "Prepared 2 / 6" and "Cantrips 3 / 3"; tap the label for the rule. Summary: Spell slots start closed.
4. Level Up with nothing to do: Next level and Level up come first. Milestone/XP is one line under Level and Proficiency Bonus.
5. Character > Class & Features: long feature text shows one sentence and More.
6. Creation Review: "To do" appears right under "At a glance".
