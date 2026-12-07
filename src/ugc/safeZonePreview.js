// Caption and safe-zone pipeline — preview overlay + burn-in prep.
// Mock-first: FFmpeg subtitle burn is NOT connected (503 / mock) unless
// FFmpeg is installed locally and the user approves a real render.

export const SAFE_ZONE_9_16 = {
  width: 1080,
  height: 1920,
  topHookZone: { y: 0, h: 360, label: 'Hook (caption title)' },
  middleSafe: { y: 360, h: 1100, label: 'Main avatar / visual' },
  bottomSubtitleSafe: { y: 1460, h: 460, label: 'Subtitle-safe zone (no TikTok/IG UI overlap)' },
};

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
export function previewOverlaySvg({ hookText = '', subtitleText = '', avatarRef }) {
  const w = SAFE_ZONE_9_16.width;
  const h = SAFE_ZONE_9_16.height;
  const zones = [
    { label: 'TOP HOOK', y: 0, h: 360, fill: 'rgba(233,69,96,0.08)', stroke: '#e94560' },
    { label: 'MIDDLE', y: 360, h: 1100, fill: 'rgba(27,31,59,0.0)', stroke: 'none' },
    { label: 'BOTTOM SUB', y: 1460, h: 460, fill: 'rgba(69,233,158,0.08)', stroke: '#45e99e' },
  ];
  const rects = zones.map(z => `<rect x="0" y="${z.y}" width="${w}" height="${z.h}" fill="${z.fill}" stroke="${z.stroke}" stroke-width="2"/>`).join('');
  const labels = zones.map(z => `<text x="${w / 2}" y="${z.y + 32}" text-anchor="middle" font-size="24" fill="#1b1f3b" font-family="system-ui">${z.label}</text>`).join('');
  const hookLine = hookText ? `<text x="${w / 2}" y="200" text-anchor="middle" font-size="36" fill="#1b1f3b" font-weight="bold">${xmlEscape(String(hookText).slice(0, 60))}</text>` : '';
  const subtitleLine = subtitleText ? `<text x="${w / 2}" y="1700" text-anchor="middle" font-size="28" fill="#1b1f3b">${xmlEscape(String(subtitleText).slice(0, 90))}</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <rect width="${w}" height="${h}" fill="#f8f6f0"/>
    ${rects}${labels}${hookLine}${subtitleLine}
    <text x="${w / 2}" y="${h - 30}" text-anchor="middle" font-size="14" fill="#666">9:16 safe-zone preview (mock) — AI disclosure included</text>
  </svg>`;
}

export function captionBurnPrep({ scriptWords, durationTarget = 15 }) {
  // Duration estimation formula: derived from external Pamba dataset reference (labeled, not invented).
  // Returns RAW estimated seconds; out-of-range scripts get real warnings (NOT clamped to 19).
  const rawSec = Math.round(scriptWords / 2.2);
  const estimatedSec = rawSec;
  const withinSweetSpot = estimatedSec >= 10 && estimatedSec <= 19;
  return {
    wordCount: scriptWords,
    estimatedSeconds: estimatedSec,
    durationTarget,
    withinSweetSpot,
    note: estimatedSec < 10 ? 'Under 10s — consider extending hook/scenario.' : (estimatedSec > 19 ? 'Over 19s — trim for short-form retention.' : 'Within 10-19s sweet spot. Claim of 10.1% hit rate: UNVERIFIED — requires confirmation via Pamba / source docs before use.'),
  };
}

export const CAPTION_PIPELINE_STATE = {
  mock: 'mock',
  unconnected: 'unconnected',
  verified: 'verified',
};
export function burnStatus() {
  return { state: CAPTION_PIPELINE_STATE.mock, note: 'Mock preview only. Real FFmpeg subtitle burn unverified — requires FFmpeg binary + user approval.' };
}
