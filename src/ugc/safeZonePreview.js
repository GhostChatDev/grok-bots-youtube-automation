
// Mock state: FFmpeg render is NOT connected. Real burn requires verified FFmpeg install + user approval.
export const CAPTION_PIPELINE_STATE = {
  mock: 'mock',
  unconnected: 'unconnected',
  verified: 'verified',
};
export function burnStatus() {
  return { state: CAPTION_PIPELINE_STATE.mock, note: 'Mock preview only. Real FFmpeg subtitle burn unverified — requires FFmpeg binary + user approval.' };
}
