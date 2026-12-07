// Ghost Video Agent — pure workflow rules: stages, validation, approvals and gates.
// No network, no database, no HTML here, so every rule can be tested on its own.
// Browser-safe: no node: imports here — the same file runs in the static demo.

export const STAGES = Object.freeze([
  { id: 'idea', label: 'Idea' },
  { id: 'research', label: 'Research' },
  { id: 'script', label: 'Script and shot list' },
  { id: 'media', label: 'Media' },
  { id: 'edit', label: 'Video edit' },
  { id: 'review', label: 'Review' },
  { id: 'publish', label: 'Publish' },
  { id: 'community', label: 'Community' },
  { id: 'analytics', label: 'Analytics' },
]);
const STAGE_IDS = new Set(STAGES.map(stage => stage.id));

export const PLATFORMS = Object.freeze(['tiktok', 'youtube_shorts']);
export const PLATFORM_LABELS = Object.freeze({ tiktok: 'TikTok', youtube_shorts: 'YouTube Shorts' });
export const VERIFICATION = Object.freeze(['unverified', 'verified', 'unsupported']);

// Phase 1 truth: nothing here talks to a platform. `real` is false for every id until a live,
// tested integration exists. The server adds live probes (key present, ffmpeg found) on top.
export const INTEGRATIONS = Object.freeze([
  { id: 'media_generation', label: 'Grok image and video generation', real: false,
    needs: 'A server-side XAI key, verified model IDs and a tested async job flow. Not implemented: the mock adapter runs instead.' },
  { id: 'video_render', label: 'FFmpeg render with burned-in captions', real: false,
    needs: 'An ffmpeg binary the server may run. The app probes for it and reports the real result; no render is attempted.' },
  { id: 'youtube_publish', label: 'YouTube upload', real: false,
    needs: 'Google OAuth client, a least-privilege scope, and a verified resumable upload flow. Not connected.' },
  { id: 'youtube_comments', label: 'YouTube comment replies', real: false,
    needs: 'OAuth with the comment scope and a verified reply flow. Not connected.' },
  { id: 'tiktok_publish', label: 'TikTok direct publish', real: false,
    needs: 'Official TikTok content-posting access approved for this use case. Not requested yet; export is the supported path.' },
  { id: 'tiktok_comments', label: 'TikTok comment replies', real: false,
    needs: 'Official TikTok comment access approved for this use case. Manual reply drafts only.' },
]);

export class ValidationError extends Error {
  constructor(message) { super(message); this.name = 'ValidationError'; this.status = 400; }
}

// sha256 in plain JavaScript so this module runs in Node AND the browser (GitHub Pages build).
// Hashes the UTF-8 bytes of the WHOLE string, so accents, curly quotes and emoji all count
// and the digest matches node:crypto's createHash('sha256'). Only used for short fingerprints.
export function sha256(text) {
  // Convert once, up front: every char of `ascii` below is a byte 0-255 by construction,
  // so no later step can drop or re-encode part of the text.
  const bytes = new TextEncoder().encode(String(text));
  let ascii = '';
  for (let b = 0; b < bytes.length; b++) ascii += String.fromCharCode(bytes[b]);
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const mathPow = Math.pow, maxWord = mathPow(2, 32);
  let result = '';
  const words = [], asciiBitLength = ascii.length * 8;
  const hash = [], k = [];
  let primeCounter = k.length = hash.length = 0;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += '\x80';
  while (ascii.length % 64 - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    words[i >> 2] |= ascii.charCodeAt(i) << ((3 - i) % 4) * 8;
  }
  words[words.length] = ((asciiBitLength / maxWord) | 0);
  words[words.length] = (asciiBitLength);
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, j += 16);
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = hash[0], e = hash[4];
      const temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i]
        + (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? 0 : '') + b.toString(16);
    }
  }
  return result;
}
const sha = value => sha256(String(value));
const str = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const int = (value, min, max, fallback) => (Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback);
const list = value => (Array.isArray(value) ? value : []);
// 12 hex chars: the server route regexes and the UI treat ids as short UUID slices.
const id = () => cryptoRandomId().slice(0, 12);

function cryptoRandomId() {
  // Deterministic format, random value. Used for projects, sources, shots, assets, drafts.
  return sha(`${Date.now()}-${Math.random()}`);
}

function normalizeSource(raw = {}) {
  const kind = raw.kind === 'instruction' ? 'instruction' : 'source';
  return {
    id: str(raw.id, 40) || id(),
    kind,
    title: str(raw.title, 200),
    note: str(raw.note, 4000),
    // An instruction is never a source. A source without a URL can never be verified.
    url: kind === 'source' ? str(raw.url, 500) : '',
    verification: kind === 'source' && VERIFICATION.includes(raw.verification) ? raw.verification : 'unverified',
    verifiedAt: str(raw.verifiedAt, 40),
  };
}

function normalizeShot(raw = {}) {
  return {
    id: str(raw.id, 40) || id(),
    seconds: int(raw.seconds, 1, 60, 3),
    shot: str(raw.shot, 600),
    caption: str(raw.caption, 300),
  };
}

function normalizeScript(raw = {}) {
  return {
    hook: str(raw.hook, 400),
    body: str(raw.body, 8000),
    cta: str(raw.cta, 400),
    captions: str(raw.captions, 4000),
    shots: list(raw.shots).slice(0, 40).map(normalizeShot),
    approval: raw.approval && typeof raw.approval === 'object'
      ? { fingerprint: str(raw.approval.fingerprint, 64), approvedAt: str(raw.approval.approvedAt, 40) }
      : null,
  };
}

function normalizeAsset(raw = {}) {
  return {
    id: str(raw.id, 40) || id(),
    kind: raw.kind === 'video' ? 'video' : 'image',
    source: ['imported', 'mock'].includes(raw.source) ? raw.source : 'mock',
    label: str(raw.label, 200),
    url: str(raw.url, 500),
    simulated: raw.simulated === true,
    requestId: str(raw.requestId, 80),
    status: str(raw.status, 40) || 'unknown',
    costNote: str(raw.costNote, 200),
    createdAt: str(raw.createdAt, 40),
  };
}

function normalizeComment(raw = {}) {
  return {
    id: str(raw.id, 40) || id(),
    platform: PLATFORMS.includes(raw.platform) ? raw.platform : 'youtube_shorts',
    targetRef: str(raw.targetRef, 300),
    authorLabel: str(raw.authorLabel, 120),
    incoming: str(raw.incoming, 2000),
    draft: str(raw.draft, 2000),
    onOwnPost: raw.onOwnPost === true,
    // Content the draft is written against, so an edit invalidates its own approval.
    fingerprint: str(raw.fingerprint, 64),
    approvedAt: str(raw.approvedAt, 40),
    status: ['draft', 'approved', 'sent', 'blocked'].includes(raw.status) ? raw.status : 'draft',
    lastResult: str(raw.lastResult, 300),
    createdAt: str(raw.createdAt, 40),
  };
}

export function createProject(input = {}, now = new Date().toISOString()) {
  const brief = input.brief || {};
  const platforms = list(brief.platforms).filter(value => PLATFORMS.includes(value));
  const idea = str(brief.idea, 2000).trim();
  return normalizeProject({
    id: id(),
    title: str(input.title, 120).trim() || idea.slice(0, 60) || 'Untitled project',
    createdAt: now,
    updatedAt: now,
    stage: 'idea',
    brief: {
      idea,
      topic: str(brief.topic, 200).trim(),
      audience: str(brief.audience, 400).trim(),
      tone: str(brief.tone, 200).trim(),
      targetSeconds: int(brief.targetSeconds, 10, 180, 30),
      platforms: platforms.length ? platforms : ['tiktok', 'youtube_shorts'],
    },
    research: { sources: [] },
    script: normalizeScript(),
    media: { assets: [] },
    comments: [],
    output: { videoUrl: '', caption: '', durationSeconds: 0, producedBy: '' },
    approval: null,
    publishing: { platform: '', accountLabel: '', status: 'not_started', publishedUrl: '', externalId: '', error: '', attemptedAt: '' },
    analytics: { connected: false, metrics: null, note: '' },
  }, { trusted: true });
}

// normalizeProject is the only door into storage: it drops unknown fields and fixes every type.
export function normalizeProject(raw, { trusted = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ValidationError('Project must be an object');
  const projectId = str(raw.id, 40);
  if (!trusted && !/^[a-f0-9]{6,40}$/.test(projectId)) throw new ValidationError('Invalid project id');
  const brief = raw.brief || {};
  const idea = str(brief.idea, 2000);
  if (!idea.trim()) throw new ValidationError('An idea is required');
  const platforms = list(brief.platforms).filter(value => PLATFORMS.includes(value));
  if (!platforms.length) throw new ValidationError('Choose TikTok, YouTube Shorts, or both');
  const publishing = raw.publishing || {};
  const statuses = ['not_started', 'blocked', 'queued', 'published', 'failed', 'uncertain'];
  // Review holds the chosen destination and the approval of one exact version for it.
  // `approval` at the top level is the same record, kept so older callers still read it.
  const reviewRaw = raw.review && typeof raw.review === 'object' ? raw.review : {};
  const approvalRaw = reviewRaw.approval === undefined ? raw.approval : reviewRaw.approval;
  const approval = approvalRaw && typeof approvalRaw === 'object'
    ? {
      fingerprint: str(approvalRaw.fingerprint, 128),
      contentFingerprint: str(approvalRaw.contentFingerprint, 64),
      destination: {
        platform: PLATFORMS.includes(approvalRaw.destination?.platform) ? approvalRaw.destination.platform : '',
        accountLabel: str(approvalRaw.destination?.accountLabel, 120),
      },
      approvedAt: str(approvalRaw.approvedAt, 40),
      note: str(approvalRaw.note, 300),
    }
    : null;
  const review = {
    platform: PLATFORMS.includes(reviewRaw.platform) ? reviewRaw.platform : (approval?.destination.platform || ''),
    accountLabel: str(reviewRaw.accountLabel, 120) || (approval?.destination.accountLabel || ''),
    approval,
  };
  return {
    id: projectId,
    title: str(raw.title, 120).trim() || idea.slice(0, 60) || 'Untitled project',
    createdAt: str(raw.createdAt, 40),
    updatedAt: str(raw.updatedAt, 40),
    stage: STAGE_IDS.has(raw.stage) ? raw.stage : 'idea',
    brief: {
      idea,
      topic: str(brief.topic, 200),
      audience: str(brief.audience, 400),
      tone: str(brief.tone, 200),
      targetSeconds: int(brief.targetSeconds, 10, 180, 30),
      platforms,
    },
    research: { sources: list(raw.research?.sources).slice(0, 60).map(normalizeSource) },
    script: normalizeScript(raw.script),
    media: { assets: list(raw.media?.assets).slice(0, 60).map(normalizeAsset) },
    output: {
      videoUrl: str(raw.output?.videoUrl, 500),
      caption: str(raw.output?.caption, 4000),
      captions: str(raw.output?.captions, 4000),
      durationSeconds: int(raw.output?.durationSeconds, 0, 600, 0),
      producedBy: str(raw.output?.producedBy, 120),
    },
    review,
    approval,
    publishing: {
      platform: PLATFORMS.includes(publishing.platform) ? publishing.platform : '',
      accountLabel: str(publishing.accountLabel, 120),
      status: statuses.includes(publishing.status) ? publishing.status : 'not_started',
      publishedUrl: str(publishing.publishedUrl, 500),
      externalId: str(publishing.externalId, 200),
      error: str(publishing.error, 400),
      attemptedAt: str(publishing.attemptedAt, 40),
    },
    analytics: {
      connected: raw.analytics?.connected === true,
      metrics: raw.analytics?.metrics && typeof raw.analytics.metrics === 'object' ? {
        views: int(raw.analytics.metrics.views, 0, 1e12, 0),
        likes: int(raw.analytics.metrics.likes, 0, 1e12, 0),
        comments: int(raw.analytics.metrics.comments, 0, 1e12, 0),
      } : null,
      note: str(raw.analytics?.note, 300),
    },
    comments: list(raw.comments).slice(0, 100).map(normalizeComment),
  };
}

// ---- fingerprints: what an approval actually covers -------------------------------
export function contentSnapshot(project) {
  return {
    platforms: [...project.brief.platforms].sort(),
    targetSeconds: project.brief.targetSeconds,
    hook: project.script.hook,
    body: project.script.body,
    cta: project.script.cta,
    captions: project.script.captions,
    shots: project.script.shots.map(shot => `${shot.seconds}:${shot.shot}:${shot.caption}`),
    videoUrl: project.output.videoUrl,
    outputCaption: project.output.caption,
    outputCaptions: project.output.captions,
    durationSeconds: project.output.durationSeconds,
  };
}
export function scriptFingerprint(project) {
  return sha(JSON.stringify({ platforms: [...project.brief.platforms].sort(), targetSeconds: project.brief.targetSeconds, script: project.script.hook + project.script.body + project.script.cta + project.script.captions + JSON.stringify(project.script.shots) }));
}
export function contentFingerprint(project) { return sha(JSON.stringify(contentSnapshot(project))); }
export function publishFingerprint(project, destination = {}) {
  // Deterministic: the same version for the same destination always hashes the same.
  return sha(JSON.stringify({
    content: contentSnapshot(project),
    destination: { platform: str(destination.platform, 40), accountLabel: str(destination.accountLabel, 120) },
  }));
}
// One record, two names: review.approval is where it lives now; the top-level field is a mirror.
export function currentApproval(project) {
  const fromReview = project.review?.approval;
  return fromReview && fromReview.fingerprint ? fromReview : (project.approval?.fingerprint ? project.approval : null);
}
export function scriptApprovalState(project) {
  if (!project.script.approval?.fingerprint) return 'none';
  return project.script.approval.fingerprint === scriptFingerprint(project) ? 'approved' : 'invalidated';
}
export function approvalState(project) {
  const approval = currentApproval(project);
  if (!approval) return 'none';
  return approval.fingerprint === publishFingerprint(project, approval.destination) ? 'approved' : 'invalidated';
}

const no = (code, message) => ({ allowed: false, code, message });

export function canGenerateMedia(project, { acknowledgedCost }) {
  if (scriptApprovalState(project) !== 'approved') return no('script_not_approved', 'Approve the current script before generating media. Any script edit cancels its approval.');
  if (acknowledgedCost !== true) return no('cost_not_acknowledged', 'Media generation may cost money. It only runs after you acknowledge that.');
  return { allowed: true, code: 'ok', message: 'Mock adapter runs. It makes no provider call and no charge.' };
}

export function canPublish(project, { demoMode, pause })
{
  if (demoMode) return no('demo_mode', 'Demo mode never publishes. Switch to connected mode (needs verified credentials) to publish.');
  if (demoMode === undefined) return no('demo_mode', 'Publishing needs a mode; demo mode is the default.');
  return continuePublish(project, { demoMode, pause });
}
function continuePublish(project, { pause }) {
  if (pause?.publishing) return no('paused', 'Publishing is paused globally. Resume it in Review before sending anything.');
  if (project.publishing.status === 'uncertain') return no('uncertain_upload', 'The last upload ended without a confirmed result. Check the platform before any retry, so no duplicate is made.');
  if (project.publishing.status === 'published') return no('already_published', 'This version is already published.');
  const state = approvalState(project);
  if (state === 'invalidated') return no('approval_invalidated', 'The content or destination changed after approval. Approve this exact version again.');
  if (state === 'none') return no('not_approved', 'Approve the exact script, media and destination before publishing.');
  const platform = currentApproval(project)?.destination.platform;
  if (!platform) return no('no_destination', 'Approval has no platform.');
  if (platform === 'youtube_shorts') return no('not_connected', 'YouTube upload is not connected in this build. No OAuth client is configured and no upload code exists.');
  return no('not_connected', 'TikTok direct publishing has no verified official access in this build. Use the export package and post manually.');
}

export function commentFingerprint(comment) {
  return sha(JSON.stringify({ draft: comment.draft, target: comment.targetRef, platform: comment.platform, onOwnPost: comment.onOwnPost }));
}
export function canSendComment(project, comment, { demoMode, pause }) {
  if (demoMode) return no('demo_mode', 'Demo mode never sends comments. Copy the draft and post it yourself.');
  if (pause?.replies) return no('paused', 'Replies are paused globally.');
  if (!comment.onOwnPost) return no('manual_only', 'This comment is on someone else\'s post. Post the draft yourself; there is no automated engagement path.');
  if (comment.status === 'sent') return no('already_sent', 'This reply is already marked sent.');
  if (comment.status !== 'approved') return no('not_approved', 'Approve this reply individually before it can be sent.');
  if (comment.fingerprint !== commentFingerprint(comment)) return no('approval_invalidated', 'The reply text changed after approval. Approve it again.');
  if (comment.platform === 'youtube_shorts') return no('not_connected', 'YouTube comment replies need OAuth with the comment scope. Not connected in this build.');
  return no('not_connected', 'TikTok comment replies need official access. Not connected in this build.');
}

export function nextActions(project) {
  const actions = [];
  if (!project.brief.audience || !project.brief.tone) actions.push('Finish the brief: audience and tone');
  if (!project.research.sources.some(source => source.kind === 'source')) actions.push('Add at least one research source');
  else if (project.research.sources.some(source => source.kind === 'source' && source.verification === 'unverified')) actions.push('Verify or mark the unverified sources');
  if (!project.script.hook || !project.script.body) actions.push('Write the hook and script');
  else if (scriptApprovalState(project) !== 'approved') actions.push('Approve the script so media can start');
  if (!project.media.assets.length) actions.push('Add or generate media');
  if (!project.output.videoUrl) actions.push('Attach the final video');
  else if (approvalState(project) !== 'approved') actions.push('Approve this exact version for one destination');
  if (approvalState(project) === 'approved' && project.publishing.status === 'not_started') actions.push('Publish or export the package');
  if (project.comments.some(comment => comment.status === 'draft')) actions.push('Review a reply draft');
  return actions;
}

export function projectSummary(project) {
  return {
    id: project.id, title: project.title, stage: project.stage, updatedAt: project.updatedAt,
    platforms: project.brief.platforms, targetSeconds: project.brief.targetSeconds,
    scriptApproval: scriptApprovalState(project), approval: approvalState(project),
    publishing: project.publishing.status, openComments: project.comments.filter(comment => comment.status !== 'sent').length,
    nextActions: nextActions(project).slice(0, 3),
  };
}
