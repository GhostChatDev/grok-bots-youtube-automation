// Regression tests for fingerprint hashing with non-ASCII text (second review finding).
// A fingerprint must change when ANY character changes — including after an emoji, curly
// quote or accent — or an approved script could be edited and still publish as approved.
// Digests must match node:crypto's UTF-8 SHA-256 so server and browser fingerprints agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sha256, scriptFingerprint } from '../src/studio/domain.js';

const mkProject = (hook, body) => ({
  brief: { platforms: ['tiktok'], targetSeconds: 30 },
  script: { hook, body, cta: 'Follow for more', captions: [], shots: [] },
});

test('sha256 matches node:crypto for accented text', () => {
  const text = 'café déjà vu';
  assert.equal(sha256(text), createHash('sha256').update(text, 'utf8').digest('hex'));
});

test('sha256 matches node:crypto when an emoji appears mid-text', () => {
  const text = 'Launch 🎉 party tonight';
  assert.equal(sha256(text), createHash('sha256').update(text, 'utf8').digest('hex'));
});

test('texts starting with different non-ASCII characters do not collide', () => {
  assert.notEqual(sha256('🎉 one'), sha256('🎯 two'));
});

test('editing a script after an emoji changes its fingerprint', () => {
  const a = mkProject('Café 🎉 intro', 'BODY-ONE');
  const b = mkProject('Café 🎉 intro', 'BODY-TWO');
  assert.notEqual(scriptFingerprint(a), scriptFingerprint(b));
});

test('editing a script after a curly quote changes its fingerprint', () => {
  const a = mkProject('The café’s plan', 'BODY-ONE');
  const b = mkProject('The café’s plan', 'BODY-TWO');
  assert.notEqual(scriptFingerprint(a), scriptFingerprint(b));
});

test('editing a script after an accented letter changes its fingerprint', () => {
  const a = mkProject('The café plan', 'BODY-ONE');
  const b = mkProject('The café plan', 'BODY-TWO');
  assert.notEqual(scriptFingerprint(a), scriptFingerprint(b));
});

test('the same script always gets the same fingerprint', () => {
  assert.equal(
    scriptFingerprint(mkProject('Café 🎉 intro', 'BODY-ONE')),
    scriptFingerprint(mkProject('Café 🎉 intro', 'BODY-ONE')),
  );
});
