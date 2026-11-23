import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/store.js';

test('reported provider spend blocks the next call at the configured threshold', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shorts-cap-'));
  const store = openStore(join(dir, 'desk.sqlite'), 600, 100);
  try {
    store.start('first', 'A local bakery', 60);
    store.beforeCall();
    store.recordCost('first', 100);
    assert.equal(store.wallet().spent, 100);
    assert.throws(() => store.beforeCall(), /spending cap reached/);
    store.fail('first', 'Spend threshold reached');
    assert.throws(() => store.start('second', 'Another bakery', 60), /spending cap reached/);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an interrupted job does not debit the wallet or permit another uncertain provider call', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shorts-recovery-'));
  const path = join(dir, 'desk.sqlite');
  let store = openStore(path, 600, 1000);
  try {
    store.start('interrupted', 'A local bakery', 60);
    store.beforeCall();
    store.close();
    store = openStore(path, 600, 1000);
    assert.equal(store.job('interrupted').status, 'interrupted');
    assert.equal(store.wallet().balance, 600);
    assert.equal(store.wallet().uncertain, 1);
    assert.throws(() => store.start('next', 'Another bakery', 60), /reconciliation/);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
