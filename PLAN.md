# Harpeek: plan and guiding principles

This is the source of truth for what Harpeek is, how it is built, and what comes
next. Read it before starting work. Update it in the same commit when a
milestone lands, a semantic changes, or a decision is made. The code, the
compiler output and the tests outrank this document; if they disagree, fix
whichever is wrong.

## 1. Product

Harpeek is a fast, local command-line analyzer for HTTP Archive (HAR) files
exported from browser developer tools. It turns one capture into a readable
network report, and compares two captures to highlight changes worth
investigating.

The distinguishing feature is **trustworthy, shareable before/after
comparisons**, with clear caveats when two captures are not meaningfully
comparable. Harpeek reports what the data shows; it never claims a change
caused an improvement.

Audience: engineers and QA who inspect browser captures and compare performance
before and after a change.

### Intended workflow

1. Export a sanitized HAR capture from Chrome DevTools.
2. Analyze it locally: slow requests, failures, repetition, transfer sizes.
3. Make a code or configuration change.
4. Capture the same page and journey under equivalent conditions.
5. Compare the captures.
6. Paste a Markdown summary into a PR, or feed JSON to automation.

### Principles

- **Trustworthy over impressive.** Unavailable data is shown as unavailable
  (`N/A`, `New`, "no data"), never as a misleading zero. Every filtered metric
  names its cohort.
- **Private by default.** Harpeek never uploads, phones home or prints URLs,
  headers, cookies, tokens or bodies by default. Requests are identified by
  their one-based entry number.
- **HAR input is untrusted.** Handle malformed input, missing fields, absurd
  values and large files gracefully. Never print raw input text that could
  carry terminal control characters.
- **Small and local.** A single native binary with no hosted parts, no
  database and minimal dependencies.
- **Backward compatible.** Existing commands, default text output and exit
  codes keep working as features are added.

### Non-goals

- Browser extensions, hosted services, dashboards or databases.
- Executing, replaying or proxying HTTP traffic.
- Telemetry or uploading captures.
- Core Web Vitals or other metrics that HAR does not reliably encode (LCP,
  INP, CLS, TTI).
- Claiming causal improvements from a single pair of captures.
- A full HAR validator or DevTools clone.

## 2. Command line

```sh
harpeek --help
harpeek analyze <file.har> [--color]
harpeek compare <before.har> <after.har> [--color]
```

Planned (not implemented):

```sh
harpeek analyze <file.har> --format markdown
harpeek compare <before.har> <after.har> --format markdown|json
```

Color is explicit opt-in. Exit codes:

| Code | Meaning |
|---:|---|
| 0 | Report or help written |
| 1 | IO, UTF-8 or HAR parse error |
| 2 | Invalid usage |

HTTP failures inside a capture are data, not a Harpeek failure. Any future
regression-budget status needs its own new code.

## 3. Architecture

A single Blood package. Sources live under `src/`, one namespace per folder.
Dependencies point one way: `main` → `cli`, `render` → `analysis` → `har`;
`render` → `fmt`.

| Path | Namespace | Responsibility |
|---|---|---|
| `src/main.blood` | `harpeek` | The only effectful layer: read files, dispatch, write stdout/stderr, map failures to exit codes |
| `src/cli.blood` | `harpeek.cli` | `Command` enum, `parse(args)`, `USAGE` |
| `src/har/` | `harpeek.har` | Minimal typed HAR model (`Capture`, `Log`, `Entry`, ...) and `parse` |
| `src/analysis/` | `harpeek.analysis` | Pure computations: `Stats`, `Diagnostics`, `TransferStats`, `CacheStats` (`Origin` per entry), the combined `Report`, and `compare` → `Comparison` (`Metric`s plus `CacheMix`) |
| `src/render/` | `harpeek.render` | Terminal presentation: `table`/`table_styled`, `report`, `comparison`, and the cache sections shared by both |
| `src/fmt/` | `harpeek.fmt` | Display formatting: `ms`, `bytes`, `percent`, `share`, `permille`, padding, `Style` and `paint` |

Rules for growing it:

- New analyses go in `analysis/` as `T.from_capture(capture)` and get a field on
  `analysis.Report`, so each capture is analyzed once.
- New output formats (Markdown, JSON) are new renderers beside `render/`. They
  consume the same `analysis` types; analysis never formats strings.
- Machine-readable output uses numeric fields with explicit units, never
  formatted display strings.
- Standard HAR fields and browser-specific extensions (such as Chrome's
  `_transferSize`) stay clearly distinguished in the model.
- Fold three or more related files into a folder; tests sit beside the code as
  `*_tests.blood`, with shared synthetic builders in `fixtures_tests.blood`.

## 4. Metric semantics

These definitions are part of the product. Change them deliberately, update
this section, and test the boundaries.

**Latency**
- Duration is the entry's `time` in milliseconds. Keep full precision
  internally; round only for display (two decimals).
- The summary is min, max, mean, median and p95. Median averages the two
  middle values for even counts. P95 is the nearest rank: index
  `n - n / 20 - 1` of the sorted durations.
- Negative durations are excluded. An empty cohort has no summary.

**Status**
- Failed requests count status 0 and statuses ≥ 400.
- Diagnostics split 4xx, 5xx and status 0. Status 0 means no status was
  recorded, not a confirmed server failure.

**Diagnostics**
- Slow means ≥ 500 ms (`SLOW_REQUEST_MS`). Oversized means decoded content ≥
  512 KiB (`OVERSIZED_BYTES`). Both are starting heuristics, not standards.
- Repeated GETs count extra GETs beyond the first per exact URL; repeated URLs
  count distinct URLs requested more than once. Query strings are significant,
  and repetition is not assumed to be a bug.
- The slowest five requests are listed by entry number, slowest first, ties in
  file order.

**Transfer**
- Transferred bytes prefer `response._transferSize`; otherwise they use
  `headersSize + bodySize` only when both are known. Entries with neither are
  counted as unknown.
- Decoded content is `response.content.size`, a different metric from network
  transfer.
- The breakdown by type uses decoded size and a small fixed set of MIME
  categories; raw MIME strings are never printed.

**Comparison**
- Metrics: requests, failed requests, transferred bytes, and mean, median and
  p95 latency.
- Change is `(after - before) / before * 100`. Both zero gives `0.00%`; a zero
  baseline with a non-zero after gives `New`; a missing value gives `N/A`.
- If either capture has any unknown transfer size, the transferred total is
  `N/A` rather than a partial number.
- Green means lower, red means higher, dim means unchanged or unavailable.
  Colors show direction, not a judgment.

**Cache**

Rules are based on Chrome DevTools' HAR exporter
([`front_end/models/har/Log.ts`](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/har/Log.ts))
and checked against real Chrome exports.

- Each entry gets one origin, checked in this order:
  1. `_fromCache: "memory"` → memory cache; `"disk"` → disk cache. Chrome
     sets the field only for requests it served from its cache. Any other
     value → unknown.
  2. `response._fetchedViaServiceWorker: true` → service worker. The worker
     may itself have used the network or Cache Storage; that is not split yet.
  3. Status 304 → revalidated. Not a local hit: revalidation normally costs a
     round trip.
  4. In a Chrome export, any other entry with a status > 0 → network.
  5. Everything else → unknown, including status 0 (no response recorded).
- A capture records cache use only when `log.creator.name` is
  `"WebInspector"` (Chrome DevTools). Only then does a missing `_fromCache`
  mean "not cached". In other captures, explicit markers and 304s still count,
  but nothing is inferred to be network; the rest is unknown.
- Zero transfer size or a very short time is never used as cache evidence.
- Network-only latency uses the shared latency summary over network-origin
  entries only, and is labeled as such.
- Cache mix distance is the total variation distance between the two origin
  distributions (half the sum of share differences), in permille, computed
  exactly with integers and rounded down. The comparison warns at ≥ 100
  permille (10 percentage points; `CACHE_MIX_WARNING_PERMILLE`), a project
  heuristic. A shift between memory and disk counts: in real captures it
  moved the median latency by 99% with no code change.
- If either capture does not record cache use, or is empty, comparability is
  reported as not assessed; no warning is shown or implied.
- Cache counts are context: they are never colored as better or worse. Only
  the warning is styled.

**Display**
- Table widths are computed from unstyled text, and ANSI codes are applied
  after padding. Padding counts bytes, which is correct for Harpeek's ASCII
  labels and numbers, not for general Unicode.

## 5. Roadmap

Work one milestone at a time, in order, unless the developer reprioritizes.
Mark items done here when they land.

### Done

- Typed HAR parsing of the fields Harpeek needs
- Request counts and latency statistics
- `analyze` and `--help`
- Diagnostics: status breakdown, slow and repeated requests, slowest five
- Network transfer and decoded content by type
- Terminal tables with optional color
- `compare` with signed percentage changes
- Layered source layout (`har`, `analysis`, `render`, `fmt`, `cli`)
- Cache-aware analysis and comparison: per-entry origin, network-only latency,
  side-by-side cache mix and a thresholded comparability warning (see
  "Cache" in section 4)

Follow-ups for the cache work, when real data calls for them:
- Split service worker responses by `_serviceWorkerResponseSource`
  (network, HTTP cache, Cache Storage) once captures with SW-served
  responses are available to verify against.
- Recognize other exporters (Firefox, HAR libraries) only after checking
  their source for equivalent fields.

### 1. Page timing and richer diagnostics (next)

- Model optional HAR `pages` and `pageTimings` (`onContentLoad`, `onLoad`),
  treating missing values as unavailable. Support multiple pages and captures
  without page data.
- Distinguish the capture's request window from page load events. Never sum
  request durations as "page load time": requests overlap.
- Largest decoded resources, by entry number.
- Timing breakdowns (connect, wait/TTFB, receive) only where they are valid and
  do not overlap.
- Configurable slow and oversized thresholds.
- Optional sanitized URL display, only with documented redaction guarantees.
  Dropping the query string alone is not safe: paths can hold IDs, URLs can
  hold credentials, and any text can carry control characters.
- Optionally group repeated requests by entry numbers without showing URLs.

### 2. Markdown export

- `--format markdown` for both commands, comparison first, suitable for
  pasting into a PR: a heading, an aligned table, signed deltas, cache context
  and warnings. Keep it concise.
- No ANSI codes, even with `--color`. Escape table delimiters, line breaks and
  control characters in any externally influenced text. No raw HAR content,
  URLs or local paths by default.
- Golden tests.

### 3. JSON export

- `--format json` with a `schema_version` field, explicit units (`*_ms`,
  `*_bytes`), raw numbers, `null` for unavailable values, coverage counts,
  deltas or an explicit zero-baseline state, cache evidence and warnings.
- Built with Blood's JSON serialization, not string interpolation. Stdout
  holds only JSON; diagnostics go to stderr. Field and metric order is
  deterministic.
- No CI failure thresholds until comparison quality and cache caveats exist.
  Budgets and their exit codes come later.

### 4. Hardening and release (v0.1.0)

- CLI tests for help, bad arguments, missing files, invalid UTF-8, malformed
  JSON, flag order, invalid `--format` and normal output.
- Validation: derived JSON defaults can mask missing required fields. Tell a
  valid empty `log.entries` apart from an unrelated JSON document.
- Edge cases: sentinel conversions, overflow on huge sizes, non-finite numbers,
  rounding, percentiles with 1, 2 and 20 entries, 304 and status 0, duplicate
  URLs that differ only by query.
- Benchmarks on synthetic captures only. Publish numbers only with method,
  hardware, input size, Blood version and commands.
- README: install, build, usage, sample output, privacy notes, limitations,
  and how to make comparable captures.
- Pin the Blood toolchain (`blood toolchain use X.Y.Z`) and restrict package
  capabilities to what is used (`caps: [.Env, .Fs, .Stdio]`) once verified.
- CI for check, test, lint and build; release artifacts with checksums. Linux
  x86-64 first; other platforms only after testing their binaries.
- License only once the owner decides; do not assume public release.

### 5. Internal demo

A walkthrough on authorized, sanitized captures. No private raw data leaves
the developer's machine.

## 6. How we work

### Each change

1. Read the relevant code and this plan. Verify; do not assume.
2. Make a small, focused change, with tests written first or alongside.
3. Run `blood check`, `blood test` and `blood lint`; for CLI changes, also
   `blood build harpeek.main -o ./harpeek` and try it on synthetic captures.
4. Fix failures instead of bypassing them. Do not suppress lint without
   reason; wire unused code into real call paths or delete it.
5. Update this plan and any docs for changed CLI or metric semantics.
6. Commit with Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`,
   `docs:`, `chore:`). Branches, pushes and PRs need the developer's approval.

### Engineering conventions

- Computations are pure functions. Effects (`needs`) appear only at the CLI
  boundary in `main`.
- Analysis is deterministic. Avoid needless clones and repeated sorts;
  optimize only after measuring.
- Never fabricate APIs, HAR fields, browser behavior, benchmark numbers or
  test results.
- Keep private captures out of Git (`*.har` is ignored). Tests use synthetic
  data, inline or built with `fixtures_tests.blood`. If `.har` fixtures are
  ever committed, add a narrow exception for one fixture directory only.

### Blood notes

Blood is pre-alpha and changes quickly. Trust the installed compiler over
memory: `blood --version`, `blood guide <topic>` (`language`, `std`, `style`,
`naming`, `testing`, `packages`), `blood map --sig <path>` and
`blood show <symbol>`. Upstream: https://github.com/anomalyco/blood and
https://blood-lang.org/.

Lessons learned in this codebase:

- `let` is mutable. Parameters borrow; write `mut`/`move` at both the
  declaration and the call site.
- Give empty or ambiguous vector literals a type: `let rows: Vec<Vec<str>> = []`.
  An untyped literal can become a fixed array (`[T; 3]`), which a
  `Vec<T>` parameter rejects.
- A bare `.None` in an `if` expression needs a typed binding
  (`let s: Option<T> = if ... { x } else { .None }`).
- `@derive(Copy)` is for small structs; `blood lint` flags copies over 64
  bytes (`large_copy_struct`). Drop `Copy` and `.clone()` where needed.
- Only the root namespace can reach children by short path (`har.parse`).
  Siblings need the full path (`harpeek.har.Capture` inside `analysis`).
- `priv` names share one scope across a namespace's files, so keep helper
  names specific (`summarize_latency`, not `latency`). `priv` helpers in
  `*_tests.blood` files are visible to other tests in the same namespace.
- Methods are written `pub fn T.name(t: T, ...)`; constructors are
  `T.from_*`. Avoid prefixes the namespace already says (`har.parse`, not
  `parse_har`).
- Use `@derive(std.Json)` with `@std.Json(rename: ...)` and field defaults for
  partial HAR models; `@derive(Copy)` only for small structs without owned
  strings or vectors.
- Build strings with interpolation or `.push()`; there is no `+` for strings.
- Test IO with `provide { std.sys.MemFs, std.sys.Stdio.Capture }`.
- A refused test usually means a checker error; fix the first diagnostic
  before chasing the rest.
- Do not use Blood's TLS or crypto for anything (Harpeek needs no network).
