// Ghost Video Agent — provider adapters. Every adapter states what it really does.
// Phase 1 ships mock adapters only. They never touch the network and never claim a real result.
// Browser-safe: no node: imports — the same file runs in the static demo.

export const ADAPTER_MODES = Object.freeze(['mock', 'real']);

function mockId(prefix) {
  const randomHex = Array.from({ length: 10 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${prefix}_${randomHex}`;
}

// A mock media adapter: models the async shape of a real job (request id, status, retries)
// but returns a clearly labelled simulated placeholder instead of a file.
export function createMockMediaAdapter(now = () => new Date().toISOString()) {
  return {
    id: 'mock_media',
    mode: 'mock',
    label: 'Mock media adapter (no provider call)',
    async generate({ prompt, kind, count = 1 }) {
      if (typeof prompt !== 'string' || !prompt.trim()) {
        return { ok: false, code: 'empty_prompt', error: 'A prompt is required.', jobs: [] };
      }
      const jobs = Array.from({ length: Math.min(Math.max(count, 1), 4) }, () => {
        const requestId = mockId(kind === 'video' ? 'mockvid' : 'mockimg');
        return {
          requestId,
          status: 'simulated',
          // Real generation is asynchronous: a provider returns a request id and is polled later.
          // The mock completes at once and says so.
          simulated: true,
          retries: 0,
          label: `${kind === 'video' ? 'Simulated clip' : 'Simulated still'} — no provider call was made`,
          url: '',
          cost: null,
          costNote: 'Cost unknown: the mock adapter makes no paid request.',
        };
      });
      return { ok: true, simulated: true, jobs, createdAt: now() };
    },
    async status(requestId) {
      if (typeof requestId !== 'string' || !requestId.startsWith('mock')) {
        return { ok: false, code: 'unknown_request', error: 'The mock adapter only knows its own request ids.' };
      }
      return { ok: true, requestId, status: 'simulated', simulated: true, error: '' };
    },
  };
}

// Real media adapter placeholder. It refuses every call until a tested integration exists,
// so nothing in this build can quietly spend money.
export function createUnconnectedMediaAdapter() {
  return {
    id: 'grok_media',
    mode: 'real',
    label: 'Grok image/video generation — not connected',
    async generate() {
      return {
        ok: false,
        code: 'not_connected',
        error: 'Grok media generation is not connected in this build. Required: a server-side XAI_API_KEY, verified model IDs and a tested async job flow.',
        jobs: [],
      };
    },
    async status() {
      return { ok: false, code: 'not_connected', error: 'Grok media generation is not connected in this build.' };
    },
  };
}

// Publishing adapters. There is no code path in this build that sends anything to a platform.
export function createMockPublishAdapter() {
  return {
    id: 'mock_publish',
    mode: 'mock',
    label: 'Mock publish adapter (never used to publish)',
    async publish() {
      return {
        ok: false,
        code: 'mock_never_publishes',
        error: 'The mock publish adapter deliberately refuses: it cannot publish, and demo mode blocks publishing before this point.',
      };
    },
  };
}

export function createUnconnectedYouTubeAdapter() {
  return {
    id: 'youtube',
    mode: 'real',
    label: 'YouTube Data API — not connected',
    async publish() {
      return {
        ok: false,
        code: 'not_connected',
        error: 'No YouTube OAuth client is configured and no upload code exists in this build. Nothing was sent.',
      };
    },
  };
}

export function createExportOnlyTikTokAdapter() {
  return {
    id: 'tiktok',
    mode: 'real',
    label: 'TikTok — export only',
    async publish() {
      return {
        ok: false,
        code: 'export_only',
        error: 'TikTok has no verified official publishing access for this use case. Use the export package and post it yourself.',
      };
    },
  };
}

// Comment adapters. Both refuse to send; drafts are copied by the person instead.
export function createMockCommentAdapter() {
  return {
    id: 'mock_comments',
    mode: 'mock',
    label: 'Mock comment adapter (never sends)',
    async send() {
      return { ok: false, code: 'mock_never_sends', error: 'The mock comment adapter refuses: demo mode blocks sending before this point.' };
    },
  };
}

export function createUnconnectedCommentAdapters() {
  return {
    youtube: { id: 'youtube_comments', mode: 'real', label: 'YouTube comment replies — not connected',
      async send() { return { ok: false, code: 'not_connected', error: 'YouTube comment replies need OAuth with the comment scope. Not connected; nothing was sent.' }; } },
    tiktok: { id: 'tiktok_comments', mode: 'real', label: 'TikTok comment replies — not connected',
      async send() { return { ok: false, code: 'not_connected', error: 'TikTok comment replies need official access. Not connected; nothing was sent.' }; } },
  };
}

export function createAdapterRegistry({ mode = 'demo' } = {}) {
  return {
    mode,
    media: mode === 'demo' ? createMockMediaAdapter() : createUnconnectedMediaAdapter(),
    publish: {
      tiktok: createExportOnlyTikTokAdapter(),
      youtube_shorts: createUnconnectedYouTubeAdapter(),
      mock: createMockPublishAdapter(),
    },
    comments: {
      mock: createMockCommentAdapter(),
      ...createUnconnectedCommentAdapters(),
    },
  };
}
