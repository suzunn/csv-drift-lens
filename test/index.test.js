import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCsv, profileCsv, compareProfiles } from '../src/index.js';
test('parses quoted commas, escaped quotes and multiline fields', () => assert.deepEqual(parseCsv('\ufeffa,b\r\n"x,y","hello\n""world"""\r\n'), [['a','b'], ['x,y','hello\n"world"']]));
test('rejects malformed records and ambiguous headers', () => { for (const csv of ['a,a\n1,2', 'a,\n1,2', 'a,b\n1', 'a\n"bad', 'a\n"x"z', 'a\nx"y']) assert.throws(() => profileCsv(csv)); });
test('detects additions, removals, types and missing rate increases', () => {
  const result = compareProfiles(profileCsv('id,old,value\n1,x,10\n2,y,20'), profileCsv('id,new,value\n1,x,word\n2,y,'));
  assert.deepEqual(result.changes.map(c => [c.column, c.kind]), [['old','removed'],['new','added'],['value','types'],['value','missing-rate']]);
  assert.equal(compareProfiles(profileCsv('x,y\na,1\nb,2'), profileCsv('x,y\na,1\n,2'), 0.5).changes.length, 0);
});
test('preserves empty final fields and supports header-only inputs', () => { assert.deepEqual(parseCsv('a,b\n1,'), [['a','b'],['1','']]); assert.equal(profileCsv('a,b\n').rows, 0); });
test('handles record separators and empty quoted fields without adding a trailing row', () => {
  assert.deepEqual(parseCsv('a,b\r"",x\r\ny,\r'), [['a', 'b'], ['', 'x'], ['y', '']]);
  assert.deepEqual(parseCsv('a\n"line1\r\nline2"'), [['a'], ['line1\r\nline2']]);
  assert.deepEqual(parseCsv(''), []);
});
test('profiles missing values and finite numeric, boolean, and string types', () => {
  const profile = profileCsv('value\nTRUE\n-1.5e2\n.5\n1e999\nhello\n"   "');
  assert.equal(profile.rows, 6);
  assert.deepEqual(profile.columns[0], { name: 'value', missing: 1, types: { boolean: 1, number: 2, string: 2 } });
});
test('compares missing rates only when the increase exceeds the threshold', () => {
  const before = profileCsv('value\na\nb\nc\nd');
  const after = profileCsv('value\na\nb\nc\n');
  // A blank record represents one missing value, including at end of file.
  const missing = profileCsv('value\na\nb\nc\n""');
  assert.equal(after.rows, 3);
  assert.deepEqual(compareProfiles(before, missing, 0.25).changes, []);
  assert.deepEqual(compareProfiles(before, missing, 0.24).changes, [
    { column: 'value', kind: 'missing-rate', before: 0, after: 0.25 },
  ]);
  for (const threshold of [-0.1, 1.1, NaN, Infinity]) {
    assert.throws(() => compareProfiles(before, missing, threshold), /between 0 and 1/);
  }
});
test('reports type changes for header-only snapshots', () => {
  const empty = profileCsv('value\n');
  const populated = profileCsv('value\n42');
  assert.deepEqual(compareProfiles(empty, populated).changes, [
    { column: 'value', kind: 'types', before: [], after: ['number'] },
  ]);
});
test('CLI returns distinct exit codes and JSON', () => {
  const dir = mkdtempSync(join(tmpdir(), 'csv-drift-'));
  try { const a = join(dir, 'a.csv'), b = join(dir, 'b.csv'); writeFileSync(a, 'id\n1\n'); writeFileSync(b, 'id\nx\n');
    const run = (...args) => spawnSync(process.execPath, ['src/cli.js', ...args], { encoding: 'utf8' });
    assert.equal(run(a,a).status, 0); const changed = run(a,b,'--json'); assert.equal(changed.status, 1); assert.equal(JSON.parse(changed.stdout).changes[0].kind, 'types'); assert.equal(run(a,b,'--missing-threshold','wat').status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
