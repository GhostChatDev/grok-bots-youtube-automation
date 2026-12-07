// New module tests — keep demo-mode 409 guards; add avatar + adapter checks.
import { test } from 'node:test';
import assert from 'node:assert';
import { DEFAULT_AVATAR, createAvatarProfile, formatAvatarReference } from '../src/avatar/identityProfile.js';
import { createMockGrokTrendAdapter, createUnconnectedGrokTrendAdapter } from '../src/adapters/grokTrendAdapter.js';
import { createMockVideoAdapter, createUnconnectedVideoAdapter } from '../src/adapters/videoGenAdapter.js';
import { previewOverlaySvg, captionBurnPrep } from '../src/ugc/safeZonePreview.js';

test('avatar profile: 1 avatar with 5 outfit tags', () => {
  const p = createAvatarProfile();
  assert.strictEqual(p.personaName, 'Jordan');
  assert.strictEqual(p.outfitTags.length, 5);
  assert.ok(p.outfitTags.includes('promo-tee'));
});

test('avatar format includes disclosure', () => {
  const ref = formatAvatarReference(DEFAULT_AVATAR);
  assert.ok(ref.disclosureNote.includes('AI-generated avatar'));
  assert.ok(ref.disclosureNote.includes('Verified product claims'));
});

test('grok adapter mock returns labeled mock, unconnected throws 503-style', () => {
  const mock = createMockGrokTrendAdapter();
  assert.strictEqual(mock.mode, 'mock');
  assert.strictEqual(mock.connected, false);
  const r = mock.fetchTrends('short-form hooks');
  assert.ok(r.note.includes('unverified'));
  const uc = createUnconnectedGrokTrendAdapter();
  assert.throws(() => uc.fetchTrends(), /503/);
});

test('video adapter: mock blocked; unconnected throws 503', () => {
  const mock = createMockVideoAdapter();
  const out = mock.generate({ avatarProfile: DEFAULT_AVATAR, scriptText: 'hello' });
  assert.strictEqual(out.mode, 'mock');
  assert.strictEqual(out.status, 'blocked');
  assert.strictEqual(mock.connected, false);
  const uc = createUnconnectedVideoAdapter();
  assert.throws(() => uc.generate(), /503/);
});

test('safe-zone preview SVG has 3 zones and AI disclosure', () => {
  const svg = previewOverlaySvg({ hookText: 'Hook', subtitleText: 'Subtitle' });
  assert.ok(svg.includes('TOP HOOK'));
  assert.ok(svg.includes('BOTTOM SUB'));
  assert.ok(svg.includes('AI disclosure included'));
});

test('duration estimation returns raw seconds; 48-word script warns over 19s', () => {
  const r = captionBurnPrep({ scriptWords: 48, durationTarget: 15 });
  assert.strictEqual(r.estimatedSeconds, 22); // raw, not clamped
  assert.strictEqual(r.withinSweetSpot, false);
  assert.ok(r.note.includes('Over 19s'));
  const r2 = captionBurnPrep({ scriptWords: 28, durationTarget: 15 });
  assert.strictEqual(r2.estimatedSeconds, 13); // 28/2.2 ≈ 12.7 → 13
  assert.strictEqual(r2.withinSweetSpot, true);
  assert.ok(r2.note.includes('Within 10-19'));
});
