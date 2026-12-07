/**
 * Every tool and instrument the character is proficient with, by display name:
 * the class's (Rogue's Thieves' Tools, the Bard's and Monk's picks, Student of
 * War), the background's tool (PHB 2024 "Parts of a Background": one tool
 * proficiency) and the tools Origin and other feats grant (Crafter, Musician,
 * Skilled). One list for the Class & Features page, the print sheet and the
 * wizard Review, so they cannot disagree.
 */

import type { Character } from '../types/character';
import { backgroundToolDisplayName } from './backgrounds';
import { classProficiencies } from './classes';
import { featGrantedTools } from './feats';

export function toolProficiencyList(character: Character): string[] {
  const names: string[] = [];
  const add = (name: string | undefined): void => {
    if (!name) return;
    if (!names.some((n) => n.toLowerCase() === name.toLowerCase())) names.push(name);
  };
  for (const tool of classProficiencies(character).tools) add(tool);
  const stored = character.backgroundSelection?.toolProficiency;
  if (stored) add(backgroundToolDisplayName(stored));
  for (const tool of Object.keys(featGrantedTools(character))) add(backgroundToolDisplayName(tool));
  return names;
}
