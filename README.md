# Fastest Nested JSON Flattener to Dotted CSV

[![make.fun bounty](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![rank](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/usb-star001/json-flattener-sprint/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)
[![reward](https://make.fun/badge/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce/usb-star001/json-flattener-sprint/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce)

Entry for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-fastest-nested-json-flattener-to-dotted-edb791ce): flatten a JSON array of objects into a deterministic dotted CSV table, least CPU time wins.

## Design

- **CJS trampoline**: `main.ts` is a one-line `require('./main.cjs')`, so Node skips the ESM loader and type-strips only 23 bytes; all real code runs as plain CommonJS.
- **Parse once**: the whole input file is read in one `readFileSync` and parsed with a single native `JSON.parse` (a hand-written text scanner was benchmarked and lost to the native parser on every large case).
- **Zero-leaf trie-interned dotted paths**: nested objects are walked against a trie keyed by individual keys (null-prototype child dictionaries, so `__proto__` / `constructor` keys are safe). A leaf key stores its integer column id directly in the parent dictionary — no trie node is allocated for leaves; nodes exist only for keys that hold objects. Each distinct dotted path string is built exactly once; a path map merges a dotted key (`"a.b"`) with the same nested path (`a` → `b`) into one column, and a key that is a leaf in one row and an object in another promotes its stored column id into a node.
- **Sparse cell storage**: each row stores only its present cells as `[columnId, value]` pairs in two flat arrays. Values use fast paths: numbers and booleans stored raw (the emitter's native join/conversion writes them; input numbers are already in `JSON.stringify` form), strings quoted only when they contain a comma, quote, CR or LF (comma-first `indexOf` checks, internal quotes doubled), arrays via `JSON.stringify` plus the same quoting rule, null/missing as empty.
- **Column ordering**: unique column names are sorted with JavaScript's default string sort (UTF-16 code-unit order), then column ids are remapped to sorted positions.
- **Adaptive emission with chunked flush**: wide sparse tables (≥256 columns, average row under a quarter full) emit sparse comma runs over sorted cell positions; denser tables emit through a reused scratch array joined natively. Output accumulates into ~16K chunks flushed with `writeSync` instead of one whole-table write. LF line ends, LF after the last line, no BOM.

## Verification

- All 5 kit public examples pass byte-for-byte, including the published sample (`active,id,user.age,user.name` …) and the 0.8 MB practice case (~1,000 rows, ~900 columns).
- Cross-checked against a slow, obviously-correct reference flattener on 46 generated suites: empty array, no-column rows, 15-level deep nesting, wide sparse tables (400 columns), arrays (empty, nested, objects inside, 200-item arrays), null vs missing, dotted-key collisions across rows, keys with commas/quotes/newlines/unicode/`__proto__`, string escapes (`\uXXXX`, surrogate pairs, `\/`, control characters), number formats (1e+21, 1e-7, -0, 9007199254740991), mixed shapes (same key as string/number/object/array/null/empty object), and 10,000-row inputs. Outputs match the reference exactly and are byte-identical across repeated runs.

## Measured timings

Local CPU medians (11 runs each, Node on this machine; graded `cpu_us` is net of the null entry on make.fun's graders, so compare shapes, not absolutes):

| Case | Whole-run CPU (ms) | Net of do-nothing (ms) |
|---|---|---|
| practice (0.8 MB, ~1,000 rows, ~900 cols) | 299 | 125 |
| deep nesting (synthetic, 1,100 rows) | 274 | 100 |
| text (synthetic, 2,500 rows) | 242 | 65 |
| wide sparse (synthetic, 1,100 rows, ~300 cols) | 243 | 65 |
| log (synthetic, 5,000 rows) | 231 | 51 |

## Run

`node main.ts` — reads the single case file from `MAKEFUN_INPUT_DIR` (fallback `/input`) and writes the table to `MAKEFUN_OUTPUT_DIR` (fallback `/output`).
