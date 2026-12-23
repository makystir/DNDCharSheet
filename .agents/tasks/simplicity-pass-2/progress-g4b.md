# Group 4, slice B: Quick build (progress-g4b)
Item 31 / owner decision 3. Design: `quick-build-design.md`. Quick build is a mode of the existing `CreationWizard`, not a second wizard.

## What the player sees
- Welcome: "Quick build (recommended for new players)" is the first, primary, focused button, with "Pick a class, background and species. We fill in the rest with suggested choices. You can change anything." The old "Build a character" button is now "Step by step" ("Every choice explained, one step at a time, with suggestions for your class."). Random character and Blank sheet are unchanged.
- First wizard step (Class): a "How do you want to build?" radio group (Quick build / Step by step), shown only while no class is chosen. It starts on Quick when the player came from the Quick button.
- Quick steps: Class, Background, Species, Review. Choosing a background pre-fills the +2/+1; choosing a species pre-fills the folk language and the species spell ability. Species also asks for the name (dice button) because Details is skipped.
- Next on Species reads "Apply suggestions and review". It applies the defaults and opens Review with the six-line summary (Who you are, Ability scores, Skills, Class choices, Gear, Spells), each with a Change button, then At a glance, To do, Full details.
- After the apply, every step exists (step bar, Back). On a non-Review step the primary button reads "Back to Review". If the class, background or species changed since the apply, the defaults are applied again on return to Review; otherwise the player's edits stay.

## Decisions (made following the design, no owner input needed)
- O1: the seven classes with picks the PHB gives no default for (Barbarian 1 skill, Bard instruments, Cleric Divine Order, Druid Primal Order, Monk tool, Rogue 1 skill plus feature language, Warlock invocation) land on Review with those items in To do and Finish disabled until done. Nothing invented. Fighter, Paladin, Ranger, Sorcerer and Wizard can Finish on arrival.
- O2: Wizard prepared spells are left empty. The existing "prepare 4 of 6" reminder shows; it never blocks Finish.
- O3: class skills (D3) and weapon masteries (D8) are tier B (app suggestion, not printed in the PHB). The UI says "suggested", never "recommended by the rulebook".
- O4: the "Change" wording is used in the Quick summary only. The existing Review "Edit" buttons are unchanged.
- Tier A (PHB prints it): Standard Array by class (p.38), recommended starting spells (class descriptions), Fighter Defense (p.91), Rogue Expertise in Sleight of Hand and Stealth when proficient (p.129). Each is cited in `src/logic/quick-build.ts`.
- Changing species in Quick replaces the chosen languages by the species folk language suggestion (stays editable).
- Changing background or class in Quick re-suggests the +2/+1; the "this clears your background ability increases" confirmation ignores an increase that still equals the suggestion.
- The mode choice is locked once a class is chosen (hidden radio group); "Start over" on a resumed draft resets it.
- The design's HP/AC golden table had a few hand-computed values that were wrong (for example Cleric AC). `CreationWizard.quick-build.test.tsx` holds values worked out again from the PHB array, the background +2/+1 and the audit's golden formulas; all 12 classes pass.
- Saved drafts: `quick` and `quickAppliedFor` are optional fields of `dnd-wizard-draft-v1`. Old drafts load and resume step by step; bad values are dropped by `sanitizeWizardDraft`, the draft still loads.
- `packageAMasteryCandidates` moved from `ClassFeaturesStep` to `quick-build.ts`; the step and Quick share it (behavior unchanged).
- Incident: one PowerShell edit re-encoded non-ASCII characters in `CreationWizard.tsx` (a failing test showed it). Reversed and checked: `git diff` has no non-ASCII change besides the new dice button and a comment rule.

## Files
New: `src/logic/quick-build.ts`, `src/components/creation/QuickSummary.tsx`, tests `src/logic/__tests__/quick-build.test.ts`, `src/logic/__tests__/wizard-draft-quick.test.ts`, `src/components/creation/__tests__/CreationWizard.quick-build.test.tsx`.
Changed: `CreationWizard.tsx`, `CreationWizard.module.css`, `ReviewStep.tsx`, `WelcomeScreen.tsx`, `ClassFeaturesStep.tsx`, `wizard-draft.ts`, `USER-GUIDE.md`, two existing Welcome tests (renamed button).

## Owner hand-check list
1. Welcome: Quick build is first and focused; its description reads as above; Step by step opens the wizard with "Step by step" selected.
2. Quick build, Fighter + Criminal + Halfling: Background step already shows +2 Dex, +1 Con. Species step shows Halfling checked; pick one more language and type a name; "Apply suggestions and review" lights up.
3. Review shows the six lines; each Change opens the right step; "Back to Review" returns. A Fighter can press Finish at once.
4. Cleric, Druid, Monk, Bard, Warlock, Barbarian, Rogue: To do lists the pick the rulebook does not default; doing it enables Finish.
5. From Review, "Go to Class" in the step bar, choose another class: the confirmation appears; Keep leaves everything; Change then Back to Review shows the new class's array.
6. 44px targets: the mode radios, the Change buttons and the dice button.
7. Reload mid-build: Resume brings back Quick mode (Review with the summary if the defaults were applied).

## Gate
See the final commit message for typecheck, lint, build and the full suite result.
