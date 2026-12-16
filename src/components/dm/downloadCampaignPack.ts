import type { DmCampaign, DmData } from '../../types/dm';
import { campaignPackFileName, exportCampaignPack } from '../../logic/dm-pack-export';
import { downloadJson } from './downloadJson';

/** Text for the tooltip and the dialog: what the pack export is and how it differs from the full export. */
export const PACK_EXPORT_HINT =
  'Downloads this campaign in the campaign pack format that Claude can read, so Claude can continue your campaign and give you a pack back. The full DM data export (Export) is separate and keeps everything, such as the party and encounter progress.';

/** Download one campaign as a campaign pack file and return the message to show the DM. */
export function downloadCampaignPack(data: DmData, campaign: DmCampaign): string {
  const result = exportCampaignPack(data, campaign.id, { now: Date.now() });
  if (!result) return 'That campaign could not be exported.';
  downloadJson(campaignPackFileName(campaign.name), result.json);
  if (result.truncated) return `"${campaign.name}" exported as a campaign pack, but it has more than 1000 entries, so the last ones were left out.`;
  if (result.tooLarge) return `"${campaign.name}" exported as a campaign pack. It is larger than 2 MB, so the importer will refuse it unless you split it.`;
  return `"${campaign.name}" exported as a campaign pack.`;
}
