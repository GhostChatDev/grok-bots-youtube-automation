import { MODELS, LIMITS } from './rates.js';

export function createBots({ apiKey, baseUrl = 'https://api.x.ai/v1', request = fetch, beforeCall, recordCost, pause = ms => new Promise(r => setTimeout(r, ms)) }) {
  async function call(path, body) {
    beforeCall();
    const response = await request(baseUrl + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify(body)
    });
    const data = await response.json();
    const ticks = data?.usage?.cost_in_usd_ticks;
    if (Number.isSafeInteger(ticks) && ticks >= 0) recordCost(ticks);
    if (!response.ok) throw new Error('xAI request failed');
    if (!Number.isSafeInteger(ticks) || ticks < 0) throw new Error('xAI did not return a verifiable cost');
    return data;
  }
  async function text(instruction, input) {
    const data = await call('/responses', { model: MODELS.prompt, input: [{ role: 'system', content: instruction }, { role: 'user', content: input }], max_output_tokens: 400 });
    const result = data.output_text || data.output?.flatMap(o => o.content || []).map(c => c.text || '').join('');
    if (!result?.trim()) throw new Error('xAI returned empty text');
    return result.trim();
  }
  return {
    writer: brief => text('Write an original 8-second vertical advertising video prompt. No real people, copied films, or unauthorized logos. Return only the prompt.', brief),
    uploader: brief => text('Write a YouTube title under 60 characters, a description, and a pinned comment draft. Never publish.', brief),
    async still(prompt) {
      const data = await call('/images/generations', { model: MODELS.still, prompt, aspect_ratio: LIMITS.aspect, resolution: '1k', quality: 'medium', n: 1 });
      if (!data.data?.[0]?.url) throw new Error('Still returned no URL');
      return data.data[0].url;
    },
    async editor(prompt, image) {
      // The start response may not contain final usage; the completed response does.
      beforeCall();
      const response = await request(baseUrl + '/videos/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model: MODELS.video, prompt, image: { url: image }, duration: LIMITS.duration, aspect_ratio: LIMITS.aspect, resolution: LIMITS.resolution }) });
      const started = await response.json();
      if (!response.ok || !started.request_id) throw new Error('Video request failed');
      const deadline = Date.now() + 600000;
      while (Date.now() < deadline) {
        const poll = await request(baseUrl + '/videos/' + encodeURIComponent(started.request_id), { headers: { Authorization: `Bearer ${apiKey}` } });
        const result = await poll.json();
        if (!poll.ok) throw new Error('Video status request failed');
        if (result.status === 'done' || result.status === 'failed' || result.status === 'expired') {
          const ticks = result.usage?.cost_in_usd_ticks;
          if (Number.isSafeInteger(ticks) && ticks >= 0) recordCost(ticks);
          if (!Number.isSafeInteger(ticks) || ticks < 0) throw new Error('Video cost unavailable');
          if (result.status !== 'done' || !result.video?.url) throw new Error('Video generation failed');
          return result.video.url;
        }
        await pause(5000);
      }
      throw new Error('Video generation timed out');
    }
  };
}
