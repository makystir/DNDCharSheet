import { createContext, useContext } from 'react';
/**
 * Heroic Inspiration as the roller sees it (improvement program A1). `spend` clears the character's flag and
 * `restore` puts it back (Undo). Without a provider nothing is held, so no reroll is offered.
 * PHB 2024 "Heroic Inspiration" (Docs/PlayersHandbook.md L498-L500): expend it to reroll any die immediately
 * after rolling it, and you must use the new roll.
 */
export interface HeroicInspirationApi {
  held: boolean;
  spend: () => void;
  restore: () => void;
}
export const HeroicInspirationContext = createContext<HeroicInspirationApi>({
  held: false,
  spend: () => {},
  restore: () => {},
});
export function useHeroicInspiration(): HeroicInspirationApi {
  return useContext(HeroicInspirationContext);
}