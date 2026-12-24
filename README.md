# csv-drift-lens

Compare two CSV snapshots to catch column changes, observed value type changes, and increases in missing values before they break a data pipeline. Node.js 20 or newer is required; there are no runtime dependencies.

```sh
node src/cli.js baseline.csv current.csv
node src/cli.js baseline.csv current.csv --json
node src/cli.js baseline.csv current.csv --missing-threshold 0.1
```

The threshold is an absolute missing-rate increase from 0 to 1; `0.1` ignores increases of at most 10 percentage points. Exit code 0 means no changes, 1 means drift, and 2 means invalid input. JSON includes both profiles and the change list.

Files must have unique nonempty headers and consistent field counts. Quoted fields, escaped quotes, embedded newlines, CRLF, and UTF-8 BOMs are supported. Whitespace-only values count as missing. Values are classified as boolean, finite number, or string; types are observed from the data, not a guaranteed schema. An empty data set has missing rate zero. Column order and distribution shifts within an existing type are not reported. Files are read fully into memory; use manageable UTF-8 inputs.

Run `npm test` or `npm run ci` for local development.
