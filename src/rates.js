// Quotes are estimates, not provider billing. Prices from https://docs.x.ai/developers/pricing.
export const MODELS = Object.freeze({ prompt: 'grok-4.7', still: 'grok-imagine-image-2.0', video: 'grok-imagine-video-1.5-lite' });
export const LIMITS = Object.freeze({ duration: 8, resolution: '720p', aspect: '9:16' });
export const LIST = Object.freeze({ promptCapCents: 2, stillCents: 6, imageInputCents: 1, videoCentsPerSecond: 3 });
export function wholesaleCents() { return LIST.promptCapCents + LIST.stillCents + LIST.imageInputCents + LIST.videoCentsPerSecond * LIMITS.duration; }
export function quoteCents() { return Math.ceil(wholesaleCents() * 9 / 5); }
