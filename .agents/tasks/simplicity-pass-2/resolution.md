# Simplicity pass 2: resolution log
Branch main, all commits local (nothing pushed). Short shas below are from `git log aa1f4d3..HEAD`.
Commit key: A e5a5d9a, B 4cd1f16, C b419664 (group 1); D 44ab4b6, E 2c47265, F 5b4532a (group 2); G 1586127, H 4493996, I 4c5c3b0, J 9834452 (group 3); K e8274eb, L 9833a54, M e78aa24 (group 4a); N 2422ab9, O 52d27d8, P 3214b59 (group 4b).

## Improvements 1 to 35
| # | decision | commit |
|---|---|---|
| 1 | Done. Combat says "Rests: Quick tools, at the top of any page." | A |
| 2 | Done. UNDO_TIMEOUT_MS = 6000; any toast with an action or over 60 characters lasts 6 s (src/config/toast-timing.ts). | A |
| 3 | Done. One name "D&D Character Sheet" (sidebar, tab title, splash, offline page, manifest name; short_name "D&D Sheet"); panel is "To do". PWA id and start_url unchanged. | A |
| 4 | Done. Level Up card "To do (N)". | B |
| 5 | Done. Both "not yet supported" sentences removed. | B |
| 6 | Done. One "Optional rule" badge replaces the "(house rule)" suffix; labels shortened. | D |
| 7 | Done. One-sentence hints (120 or fewer); citation behind a Source line. | D |
| 8 | Done. The two house-rule checkboxes sit in a closed "Equipment options" fold. | B |
| 9 | Done. Sticky wizard footer with "To continue" beside Back and Next. | K |
| 10 | Done. Item shows the action plus one More menu (second action, Hide, Remind me later, Source); citation in a tooltip. | E |
| 11 | Done. Parenthesis removed. | A |
| 12 | Done. Tab is "Add spells"; id "browse" unchanged. | B |
| 13 | Done. Chips "Prepared 4 / 6", "Cantrips 2 / 3" with the rule in a tooltip. | H |
| 14 | Done. "Spellbook: N spells. M are free this level." | B |
| 15 | Done. Fight card is one line; optional-rules note shares a row with jump links. | G |
| 16 | Done. Combat Hit Points card has one Amount with Damage, Heal and Temp HP. | G |
| 17 | Done. Quick tools icon is a wrench; Roll a check keeps the dice icon. | B |
| 18 | Done. Overlay sorted by key; "?" opens it (not while typing or with Ctrl/Cmd/Alt), player and DM. | A |
| 19 | Done. "Start here" Help sheet: five topics, glossary, welcome-tips switch, user guide link; opens from Settings, Search, Quick tools > More and Welcome. | L |
| 20 | Done. "Show the welcome tips again" in Settings (and in Start here). | D, L |
| 21 | Done. Stale help entries deleted and "Advancement page" text changed to "Level Up page". | A, C, M |
| 22 | Done. One empty-state pattern (what is empty, one sentence for the next step). Not changed: ProgressionAdvisor "No suggestions right now." (a mode note inside a card). | F |
| 23 | Done. Sentence case sweep plus scripts/__tests__/copy-lint.test.ts (names, jargon, Title Case, label 44, heading 48, hint 120). | C, E |
| 24 | Done. One "Use suggestions" button per step (Background, Species, Skills, Abilities). | K |
| 25 | Done. Purpose line under each wizard step title. | K |
| 26 | Done. Details keeps only Name up front; "Optional details" fold. | K |
| 27 | Done. DM code card replaced by a one-line pointer to Quick tools > Redeem. | I |
| 28 | Done. Level Up leads with "Level up" when nothing is to do; leveling mode is one row. | I |
| 29 | Done. Skills step status merged into one line. | K |
| 30 | Done. "Any skill instead: Arcana" with a tooltip. | B |
| 31 | Done. Quick build on Welcome and the first wizard step: class, background, species, suggested defaults, six-line Review with Change links. Decided: prepared spells stay empty (the existing reminder shows; Finish is never blocked). A CSS regression found at the gate was fixed in P. | N, O, P |
| 32 | Done. CalculatedValue aria name is "Label: value"; the formula is in aria-description. 20 tests re-pointed. | B |
| 33 | Done. Review shows the six-line summary first and the rest folded; what blocks finishing sits right after the summary. | K, J |
| 34 | Done. Spell slots collapsed by default (slots stay in the vitals bar). | H |
| 35 | Done. "command palette" is "Search" in aria, dialog name and shortcut text. | A |

Also in group 3 (J): long class feature text folds behind More; companion empty states shortened.

## High findings from report.md
| id | resolution | commits |
|---|---|---|
| FI-4 / LG-2 | Resolved by item 1. | A |
| LG-1 | Resolved by items 6 and 7. | D |
| LG-5 / HR-11 | Resolved by item 10. | E |
| LG-10 / PK-4 / WZ-3 | Resolved by item 8: the two optional rules are folded, so a new player is not asked. | B |
| HR-1 | Resolved by item 15. | G |
| HR-4 | Resolved by items 13 and 14. | B, H |
| HR-12 | Partly resolved. The Equipment step still has several blocks; two decisions are folded (item 8), the guide and suggestions reduce the rest. Not restructured: that would change what the step offers, which needs an owner decision. | B, K |
| IN-1 / AX-8 | Resolved by item 2. Verified in code that the old Toast default (3 s) and Undo (5 s) did not match. On-screen check is in hand-check.md. | A |
| PK-1 / WZ-1 | Resolved by items 24 and 31. | K, N, O |
| HP-1 | Resolved by items 19 and 20; USER-GUIDE.md is linked from Start here. | L |

## Deferred
- Stage 2 task-based navigation, Simple/Full presentation setting and coach marks: not built; see FUTURE-FUNCTIONALITY.md "After simplicity pass 2".
- Shared Button migration across the CSS modules: left for when a file is touched.
- ProgressionAdvisor empty note (see item 22).
- Group gates: typecheck, lint, build and full suite ran at the end of each group (last group: 561 files, 10866 tests, 0 failed). The final run is in the final commit message.