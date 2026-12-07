// Video generation adapter — VERIFIED PROVIDER ONLY; mock by default.
// Must verify before connecting: exact model ID, endpoint URL, input format (ref image + script + motion),
// output format (MP4, 9:16), duration limits, cost per second, billing model, async job vs sync, caption/burn-in.
export function createMockVideoAdapter() {
  return {
    name: 'video_gen_mock',
    connected: false,
    mode: 'mock',
    generate({ avatarProfile, scriptText, durationTarget }) {
      return {
        mode: 'mock',
        connected: false,
        requestPayload: { avatarProfile: avatarProfile?.personaName || 'Jordan', script: scriptText?.slice(0,100) || '', durationTarget },
        responseUrl: '',
        videoUrl: '',
        costTicks: 0,
        status: 'blocked',
        note: 'Real video generation adapter unverified. Mock only. Verified requirements: model ID, endpoint, input format, cost/sec, async flow.',
        disclosure: 'AI-generated avatar. Human-edited script.',
      };
    },
  };
}
export function createUnconnectedVideoAdapter() {
  return {
    name: 'video_gen_unconnected',
    connected: false,
    mode: 'unconnected',
    generate() { throw new Error('503 not_connected: video provider endpoint/model unverified — verify docs before real call'); },
  };
}
