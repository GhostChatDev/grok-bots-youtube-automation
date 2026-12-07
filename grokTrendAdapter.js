// Grok trend adapter — MOCK FIRST. Real endpoint is NOT verified.
// Requirement to go verified: official xAI/Grok endpoint URL, auth method (key/OAuth),
// rate limits, exact response schema, and terms for automated queries.
export function createMockGrokTrendAdapter() {
  return {
    name: 'grok_trend_mock',
    connected: false,
    mode: 'mock',
    fetchTrends(query) {
      return {
        query,
        mode: 'mock',
        connected: false,
        note: 'Real Grok/xAI endpoint unverified. Mock returns reference-style trend list only.',
        results: [
          { topic: 'UGC hook formats', source: 'reference-only', verified: false, url: '' },
          { topic: '10-19s retention', source: 'reference-only', verified: false, url: '' },
        ],
      };
    },
  };
}
export function createUnconnectedGrokTrendAdapter() {
  return {
    name: 'grok_trend_unconnected',
    connected: false,
    mode: 'unconnected',
    fetchTrends() { throw new Error('503 not_connected: official Grok/xAI endpoint unverified'); },
  };
}
