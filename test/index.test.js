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
test('CLI returns distinct exit codes and JSON', () => {
  const dir = mkdtempSync(join(tmpdir(), 'csv-drift-'));
  try { const a = join(dir, 'a.csv'), b = join(dir, 'b.csv'); writeFileSync(a, 'id\n1\n'); writeFileSync(b, 'id\nx\n');
    const run = (...args) => spawnSync(process.execPath, ['src/cli.js', ...args], { encoding: 'utf8' });
    assert.equal(run(a,a).status, 0); const changed = run(a,b,'--json'); assert.equal(changed.status, 1); assert.equal(JSON.parse(changed.stdout).changes[0].kind, 'types'); assert.equal(run(a,b,'--missing-threshold','wat').status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
