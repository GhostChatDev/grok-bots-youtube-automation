// Multi-platform publish adapter — VERIFIED-ONLY, mock by default.
// No scraping, no browser automation, no unofficial endpoints.
// Must verify official contracts before connecting:
//   YouTube Data API v3 (OAuth) — https://developers.google.com/youtube/v3
//   TikTok Content Posting API — https://developers.tiktok.com/
//   Instagram Graph API — https://developers.facebook.com/docs/instagram-api
// Until verified: returns 503 not_connected (honest; never a simulated success).
export const PUBLISH_STATE = { mock: 'mock', unconnected: 'unconnected', verified: 'verified' };

export function createMockPublishAdapter() {
  return {
    mode: 'mock',
    connected: false,
    platforms: ['youtube', 'instagram', 'tiktok'],
    post: (payload) => ({ mode: 'mock', status: 'blocked', note: 'Real publish APIs unverified — returns 503 not_connected. Verify YouTube Data v3 / TikTok Content Posting / IG Graph contracts.', platforms: ['youtube', 'instagram', 'tiktok'], payload }),
  };
}

export function createUnconnectedPublishAdapter() {
  return {
    mode: 'unconnected',
    connected: false,
    platforms: ['youtube', 'instagram', 'tiktok'],
    post: () => { throw new Error('503 not_connected: real publish APIs unverified — YouTube Data v3 / TikTok Content Posting / IG Graph endpoints must be verified against official docs before any live post'); },
  };
}
