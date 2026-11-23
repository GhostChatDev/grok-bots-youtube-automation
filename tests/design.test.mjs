import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const design = readFileSync(new URL('../DESIGN.md', import.meta.url), 'utf8');
const css = html.match(/<style>([\s\S]*?)<\/style>/)?.[1];
assert.ok(css, 'index.html must have a stylesheet');

const tokens = Object.fromEntries([...design.matchAll(/(--[\w-]+)\s*:\s*(#[\da-fA-F]{6});/g)]
  .map(([, name, value]) => [name, value.toUpperCase()]));

test('documented design tokens are present and used in the page stylesheet', () => {
  assert.equal(Object.keys(tokens).length, 10);
  const root = css.match(/:root\s*\{([^}]*)\}/)?.[1];
  for (const [name, value] of Object.entries(tokens)) {
    assert.match(root, new RegExp(`${name}\\s*:\\s*${value}`, 'i'));
  }
  assert.ok(existsSync(new URL('../design/reference.png', import.meta.url)),
    'DESIGN.md must reference an existing PNG');
});

test('CSS colour literals and named colours resolve to declared tokens', () => {
  const nonRootCss = css.replace(/:root\s*\{[^}]*\}/, '');
  const hexColors = nonRootCss.match(/#[\da-fA-F]{3,8}\b/g) || [];
  for (const color of hexColors) {
    const normalized = color.length === 4
      ? `#${[...color.slice(1)].map(character => character.repeat(2)).join('')}`.toUpperCase()
      : color.toUpperCase();
    assert.ok(Object.values(tokens).includes(normalized),
      `${color} is not a declared token`);
  }
  const namedColors = nonRootCss.match(/(?:color|fill|background(?:-color)?)\s*:\s*(white|black)\b/gi) || [];
  assert.deepEqual(namedColors, [], 'use --ink or --bg instead of named colours');
});
