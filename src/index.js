import { readFile } from 'node:fs/promises';
export function parseCsv(input) {
  input = input.replace(/^\uFEFF/, '');
  const rows = []; let row = [], field = '', quoted = false, closed = false, started = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"') { if (input[i + 1] === '"') { field += '"'; i++; } else { quoted = false; closed = true; } }
      else field += c;
    } else if (closed && c !== ',' && c !== '\r' && c !== '\n') throw new Error('Unexpected character after closing quote');
    else if (c === '"') { if (started) throw new Error('Unexpected quote in unquoted field'); quoted = true; started = true; }
    else if (c === ',') { row.push(field); field = ''; started = false; closed = false; }
    else if (c === '\r' || c === '\n') { if (c === '\r' && input[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; started = false; closed = false; }
    else { field += c; started = true; }
  }
  if (quoted) throw new Error('Unclosed quoted field');
  if (started || closed || row.length) { row.push(field); rows.push(row); }
  return rows;
}
export function profileCsv(input) {
  const rows = parseCsv(input);
  if (!rows.length || rows[0].some(v => !v.trim())) throw new Error('CSV needs nonempty header names');
  const headers = rows[0];
  if (new Set(headers).size !== headers.length) throw new Error('Duplicate header names');
  const columns = headers.map(name => ({ name, missing: 0, types: {} }));
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].length !== headers.length) throw new Error(`Row ${i + 1} has ${rows[i].length} fields; expected ${headers.length}`);
    rows[i].forEach((value, j) => {
      const v = value.trim();
      if (!v) { columns[j].missing++; return; }
      const type = /^(true|false)$/i.test(v) ? 'boolean' : /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) && Number.isFinite(Number(v)) ? 'number' : 'string';
      columns[j].types[type] = (columns[j].types[type] || 0) + 1;
    });
  }
  return { rows: rows.length - 1, columns };
}
export function compareProfiles(before, after, threshold = 0) {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error('Missing threshold must be between 0 and 1');
  const a = new Map(before.columns.map(c => [c.name, c])), b = new Map(after.columns.map(c => [c.name, c])), changes = [];
  for (const c of before.columns) if (!b.has(c.name)) changes.push({ column: c.name, kind: 'removed' });
  for (const c of after.columns) {
    if (!a.has(c.name)) { changes.push({ column: c.name, kind: 'added' }); continue; }
    const old = a.get(c.name), oldTypes = Object.keys(old.types).sort(), newTypes = Object.keys(c.types).sort();
    if (oldTypes.join(',') !== newTypes.join(',')) changes.push({ column: c.name, kind: 'types', before: oldTypes, after: newTypes });
    const oldRate = before.rows ? old.missing / before.rows : 0, newRate = after.rows ? c.missing / after.rows : 0;
    if (newRate > oldRate && newRate - oldRate > threshold + Number.EPSILON) changes.push({ column: c.name, kind: 'missing-rate', before: oldRate, after: newRate });
  }
  return { before, after, changes };
}
export async function compareFiles(beforePath, afterPath, threshold = 0) {
  const [before, after] = await Promise.all([readFile(beforePath, 'utf8'), readFile(afterPath, 'utf8')]);
  return compareProfiles(profileCsv(before), profileCsv(after), threshold);
}
