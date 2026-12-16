/**
 * The campaign pack guides and example, bundled at build time from the repo-root files so the files and the app cannot
 * drift apart.
 */
import formatGuide from '../../DM-IMPORT-FORMAT.md?raw';
import claudePrompt from '../../CLAUDE-CAMPAIGN-PACK-PROMPT.md?raw';
import samplePack from './sample-campaign-pack.json?raw';

/** DM-IMPORT-FORMAT.md: the full format reference. */
export const PACK_FORMAT_GUIDE: string = formatGuide;
/** CLAUDE-CAMPAIGN-PACK-PROMPT.md: instructions to paste into a Claude conversation. */
export const PACK_CLAUDE_PROMPT: string = claudePrompt;
/** The example pack (one of every entity type). */
export const PACK_SAMPLE_JSON: string = samplePack;
