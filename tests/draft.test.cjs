const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Exercise the actual draft and title-pack functions from the self-contained page.
const html = fs.readFileSync('index.html', 'utf8');
const script = html.split('<script>')[1].split('function render(){')[0];
function load(raw, options = {}) {
  let saved = raw;
  let writes = 0;
  const status = { textContent: '' };
  const context = vm.createContext({
    localStorage: {
      getItem() { if (options.readFailure) throw Error('read failed'); return saved; },
      setItem(key, value) { if (options.writeFailure) throw Error('write failed'); writes++; saved = value; },
    },
    document: { getElementById() { return status; } },
  });
  vm.runInContext(script, context);
  return { context, status, saved: () => saved, writes: () => writes };
}

test('prepares editable title metadata from the actual brief', () => {
  const { context } = load(null);
  const pack = vm.runInContext("makeTitlePack({business:'  Fresh   bread ', audience:'Neighbors', cta:'Visit today'})", context);
  assert.equal(pack.title, 'Fresh bread');
  assert.equal(pack.description, 'Fresh bread\n\nFor: Neighbors\n\nVisit today\n\n#Shorts');
  assert.equal(pack.comment, 'Visit today');
  assert.equal(vm.runInContext("makeTitlePack({business:'  '})", context), null);
  assert.ok(vm.runInContext("makeTitlePack({business:'a'.repeat(100)}).title.length", context) <= 60);
});

test('restores and saves a valid draft without losing existing fields', () => {
  const original = JSON.stringify({step: 1, complete: [true, false, false, false], values: {business: 'Bakery', audience: 'Neighbors'}});
  const app = load(original);
  vm.runInContext("draft.values.frame='Pastries'; save()", app.context);
  const saved = JSON.parse(app.saved());
  assert.equal(saved.values.business, 'Bakery');
  assert.equal(saved.values.audience, 'Neighbors');
  assert.equal(saved.values.frame, 'Pastries');
  assert.equal(app.writes(), 1);
});

test('unreadable and malformed saved drafts are never overwritten', () => {
  for (const raw of ['{broken', 'null', '{}', JSON.stringify({step: 0, complete: [false, false, false, false], values: {business: 42}})]) {
    const app = load(raw);
    vm.runInContext("draft.values.business='New notes'; save()", app.context);
    assert.equal(app.saved(), raw);
    assert.equal(app.writes(), 0);
    assert.match(app.status.textContent, /not been overwritten/);
  }
  const inaccessible = load('old draft', { readFailure: true });
  vm.runInContext('save()', inaccessible.context);
  assert.equal(inaccessible.writes(), 0);
});

test('a failed write leaves the previous draft intact and warns the user', () => {
  const raw = JSON.stringify({step: 0, complete: [false, false, false, false], values: {business: 'Original'}});
  const app = load(raw, { writeFailure: true });
  vm.runInContext("draft.values.business='Changed'; save()", app.context);
  assert.equal(app.saved(), raw);
  assert.match(app.status.textContent, /Could not save/);
});
