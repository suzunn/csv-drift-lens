#!/usr/bin/env node
import { compareFiles } from './index.js';
async function main(args) {
  if (args.includes('--help')) { console.log('Usage: csv-drift-lens <before.csv> <after.csv> [--json] [--missing-threshold 0..1]\nExit codes: 0 unchanged, 1 drift found, 2 invalid input.'); return 0; }
  let json = false, threshold = 0; const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--json') json = true;
    else if (args[i] === '--missing-threshold') { if (++i >= args.length || args[i].trim() === '') throw new Error('Missing threshold value'); threshold = Number(args[i]); }
    else if (args[i].startsWith('-')) throw new Error(`Unknown option: ${args[i]}`);
    else files.push(args[i]);
  }
  if (files.length !== 2) throw new Error('Provide exactly two CSV files; use --help for usage');
  const report = await compareFiles(files[0], files[1], threshold);
  if (json) console.log(JSON.stringify(report, null, 2));
  else if (!report.changes.length) console.log('No schema drift detected.');
  else for (const change of report.changes) console.log(`${change.column}: ${change.kind}${'before' in change ? ` (${JSON.stringify(change.before)} -> ${JSON.stringify(change.after)})` : ''}`);
  return report.changes.length ? 1 : 0;
}
main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(error => { console.error(`csv-drift-lens: ${error.message}`); process.exitCode = 2; });
