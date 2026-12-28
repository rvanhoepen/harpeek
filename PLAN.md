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
  their one-based entry number. The inspector also shows redacted paths
  (no host, query or IDs; see "Paths" in section 4). Hosts appear only
  when asked for: on screen after `H`, in a report with `--include-hosts`
  or the export dialog's option (see "Hosts").
- **HAR input is untrusted.** Handle malformed input, missing fields, absurd
  values and large files gracefully. Never print raw input text that could
  carry terminal control characters.
- **Small and local.** A single native binary with no hosted parts, no
  database and minimal dependencies.
- **Backward compatible.** Existing commands, default text output and exit
  codes keep working as features are added.

### Non-goals

- Browser extensions, hosted services, dashboards or databases. The static
  docs site and a possible in-browser analyzer (roadmap 7) are not
  services: they serve files, and captures never leave the user's device.
- Executing, replaying or proxying HTTP traffic.
- Telemetry or uploading captures.
- Core Web Vitals or other metrics that HAR does not reliably encode (LCP,
  INP, CLS, TTI).
- Claiming causal improvements from a single pair of captures.
- A full HAR validator or DevTools clone.

## 2. Command line

```sh
harpeek
harpeek --help
harpeek --version            # also -V: "harpeek X.Y.Z"
harpeek analyze <file.har> [--color | --format text|markdown|json] [--include-hosts] [--slow-ms <ms>] [--oversized-kib <KiB>]
harpeek compare <before.har> <after.har> [--color | --format text|markdown|json] [--include-hosts] [--ignore-origin]
harpeek inspect <file.har> [--slow-ms <ms>] [--oversized-kib <KiB>]
harpeek compare <before.har> <after.har> --interactive
harpeek scan <file.har> [--color | --format text|markdown|json]
```

`harpeek` alone opens the launcher in a terminal and prints the usage
text (exit code 2) without one. `inspect` and `compare --interactive` open
full-screen views (see the
roadmap); both need a terminal and exit with code 2 and a pointer to the
text command when there is none. `--interactive` does not combine with
`--color` or `--format`. `--format markdown` and `--format json` do not
combine with `--color` (neither is ever colored); `--format` is given at
most once. With `--format json`, stdout holds only the JSON document;
errors go to stderr. A file operand of `-` reads the capture from stdin
(at most 1 GiB) for `analyze` and one side of `compare`; reports name it
"stdin". `compare - -`, `inspect -` and `compare --interactive` with `-`
are usage errors (the full-screen views need stdin to be the terminal).
`inspect` opens the interactive inspector (see the roadmap); it needs a
terminal and exits with code 2 and a pointer to `analyze` when there is none.
Flags may appear anywhere after the command. Thresholds take positive
integers and apply to `analyze` only; `compare` rejects them because no
compared metric depends on them.

Color is explicit opt-in. Exit codes:

| Code | Meaning |
|---:|---|
| 0 | Report or help written |
| 1 | A capture that can't be read or parsed, or a report that can't be written |
| 2 | Invalid usage |
| 3 | `scan` found a credential, session value or personal data |

A capture that can't be used gets one line on stderr naming the file (its
base name, or `stdin`) and what is wrong, from `har.problem`: it does not
exist, is a folder, can't be read, is empty, is not UTF-8 (byte offset),
is not JSON (line and column), is JSON but has no `log.entries` list, has
an invalid entry (its number and the field: missing, the wrong kind, out of
range), or has an invalid field outside the entries. Messages never quote
the capture. The analysis requires `log.entries` and each entry's `time`,
`request.method`, `request.url` and `response.status`; `scan` requires only
the `log.entries` list, since an entry the analysis can't use can still
leak. When a reader stops early (`| head`) the process ends by SIGPIPE, or,
where SIGPIPE is ignored, drops the rest quietly.

HTTP failures inside a capture are data, not a Harpeek failure. Any future
regression-budget status needs its own new code.

## 3. Architecture

A single Blood package. Sources live under `src/`, one namespace per folder.
Dependencies point one way: `main` → `cli`, `render`/`inspect` → `analysis` →
`har`; `render`/`inspect` → `fmt`. `inspect` is the only user of the `tui`
package, and its run loop is the only effectful code outside `main`
(the compare's export writes its file from there, via `run_export_step`).

| Path | Namespace | Responsibility |
|---|---|---|
| `src/main.blood` | `harpeek` | The effectful boundary: `main` provides host and terminal services; `run(args)` reads files, writes stdout/stderr and returns an `Outcome` (an exit code, or an interactive session for `main` to start) |
| `src/cli.blood` | `harpeek.cli` | `Command` enum, `parse(args)`, `USAGE` |
| `src/har/` | `harpeek.har` | Minimal typed HAR model (`Capture`, `Log`, `Entry`, ...) and `parse` |
| `src/analysis/` | `harpeek.analysis` | Pure computations: `Stats`, `Diagnostics`, `TransferStats`, `CacheStats` (`Origin` per entry), `Timeline` (pages, request windows), `PhaseBreakdown`, the combined `Report` built with `Options`, and `compare` → `Comparison` (`Metric`s plus `CacheMix`) |
| `src/render/` | `harpeek.render` | Terminal presentation: `table`/`table_styled`, `report`, `comparison`, and the cache, page and phase sections |
| `src/inspect/` | `harpeek.inspect` | Interactive terminal UI (`tui`): pure state, key handling and views over `analysis` types, plus the run loop |
| `src/scan/` | `harpeek.scan` | `scan_text`/`scan_value` → `ScanReport` (`Exposure`s): what a capture would leak if shared; reads the HAR as plain JSON, independent of `har` and `analysis` |
| `src/fmt/` | `harpeek.fmt` | Display formatting: `ms`, `bytes`, `percent`, `share`, `permille`, padding, `Style` and `paint` |

Rules for growing it:

- New analyses go in `analysis/` as `T.from_capture(capture)` (plus
  `options` when a threshold applies) and get a field on `analysis.Report`,
  so each capture is analyzed once.
- User-tunable thresholds live in `analysis.Options`, with defaults there
  and nowhere else; `analyze` prints the thresholds it used.
- New output formats (Markdown, JSON) are new renderers beside `render/`. They
  consume the same `analysis` types; analysis never formats strings,
  except the prose of `analysis.Finding` (title, description, explanation,
  potential, recommendation), whose numbers are also numeric fields.
  Sentences both outputs share, such as `analysis.CACHE_WARNING`, live
  there too.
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
- A negative status (Playwright writes -1 when no response arrived) reads
  as status 0 (`Response.status_code`).

**Diagnostics**
- Slow means ≥ 500 ms and oversized means decoded content ≥ 512 KiB by
  default (`analysis.Options`, `--slow-ms`, `--oversized-kib`). Both are
  starting heuristics, not standards.
- Repeated GETs count extra GETs beyond the first per exact URL; repeated URLs
  count distinct URLs requested more than once. Query strings are significant,
  and repetition is not assumed to be a bug.
- The slowest five requests are listed by entry number, slowest first, ties in
  file order.
- Up to five repeated URLs are listed as groups of entry numbers (most
  repeated first, ties by first entry) with the first response's resource
  type. Lists longer than eight entries are truncated with "+N more". The
  URLs themselves are never shown.

**Transfer**
- Transferred bytes prefer `response._transferSize`; otherwise they use
  `headersSize + bodySize` only when both are known. Entries with neither are
  counted as unknown.
- A size is known only from 0 to 1 TiB (`har.MAX_SIZE_BYTES`, read through
  `har.size_of`): negatives (HAR's -1) and impossible values count as
  unknown, and byte totals saturate (`add_bytes`) instead of overflowing.
- JSON writes numbers as they are, rounded to 3 decimals; a value too large
  to round is written unrounded, and only a non-finite one (an overflowing
  mean) is `null`. Text shows `N/A` for durations beyond what it formats.
- Decoded content is `response.content.size`, a different metric from network
  transfer.
- The breakdown by type uses decoded size and a small fixed set of MIME
  categories; raw MIME strings are never printed.
- The five largest decoded resources are listed by entry number (largest
  first, ties in file order) with type, decoded size and that entry's
  transferred size (`N/A` when unknown). Empty resources are skipped.

**Comparison**
- Metrics: requests, failed requests, transferred bytes; mean, median and
  p95 latency for all requests and for network-only requests; page
  `onContentLoad` and `onLoad`; and the request window.
- Page events are compared only when each capture has exactly one page;
  otherwise they are `N/A`, since there is no single page to pair.
- Change is `(after - before) / before * 100`. Both zero gives `0.00%`; a zero
  baseline with a non-zero after gives `New`; a missing value gives `N/A`.
- If either capture has any unknown transfer size, the transferred total is
  `N/A` rather than a partial number.
- Green means lower, red means higher, dim means unchanged or unavailable.
  Colors show direction, not a judgment.

**Verdict**

`analysis/verdict.blood`: `compare` fills `Comparison.verdict` from both
reports, so text, Markdown, JSON, the interactive Overview and its export
all say the same. It uses only numbers that are fair to compare, never
claims a cause, and identifies requests by resource type and entry number,
never by path or host.
- A change counts when it is at least 5% (`VERDICT_FLAT_PERCENT`) and
  20 ms (`VERDICT_FLAT_MS`); smaller ones are no change. Project
  heuristics: one capture per side has no noise estimate.
- Cache mix similar or not recorded: the direction of page onLoad, the
  request window and network median latency, each when both sides have
  it. Only lower is "Faster", only higher "Slower", both "Mixed", none
  "About the same"; with none of the three, "Nothing to compare". The
  summary lists their changes and always ends "one capture each, so repeat
  to confirm"; an unrecorded cache adds "comparability was not assessed".
- Cache mix differs (`CacheMix.Different`): "Not directly comparable", the
  distance, the metrics that are not comparable, and network-only median
  and P95 latency with both network request counts ("few samples" under 10
  on a side, `VERDICT_MIN_NETWORK`).
- Then a changed failed-request count, and findings resolved, new and
  persisting (`FindingDiff.all`).
- What moved: up to 3 endpoints (`EndpointDiff.all` order) whose total
  time changed by at least 50 ms (`MOVE_MIN_MS`): "HTML #1: 750 ms →
  300 ms", the request counts when they differ, then "from cache after"
  / "from cache before" when every request on one side was a cache hit,
  else "mostly wait (TTFB)" for the phase carrying at least half the
  change (one request on each side). New and gone endpoints read "New:
  JSON #5, 180 ms" and "Gone: …".
- Text: "Verdict: …" and "What moved: …" under the heading, the direction
  word colored with `--color` (green Faster, red Slower, yellow Mixed,
  bold yellow Not directly comparable, dim otherwise). Markdown: a bold
  "**Verdict: ….**" paragraph and a "What moved" paragraph before the
  cache alert. JSON: a `verdict` member (see "JSON output").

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
  the warning is styled. The warning names request latency, page timings and
  transferred bytes: in real captures, a cache shift also cut `onLoad` by 65%.

**Pages and timeline**
- Pages come from `log.pages`, identified by position (`#1`); titles are
  never read, because they are usually URLs. Entries belong to a page through
  `pageref`; the rest are reported as requests without a page.
- `onContentLoad` and `onLoad` are browser events in ms since the page's
  start; -1 or missing means unavailable. They are labeled with their HAR
  names, never as LCP, TTI or other metrics HAR does not encode.
- The request window is first request start to last request end
  (`startedDateTime` + `time`), parsed with `std.time.parse_rfc3339` so
  offsets compare as instants. It is computed for the whole capture and per
  page. Durations are never summed: requests overlap (a real 36-request
  capture spanned 2878 ms but summed to 3789 ms), and requests can continue
  after `onLoad`.
- Entries with an unparseable start time or negative `time` are left out of
  windows and counted.

**Timing phases**
- Phases are blocked, DNS, connect, send, wait (TTFB) and receive. HAR's
  `ssl` is part of `connect`, so it is not a separate phase; Chrome writes
  `time` as exactly the sum of the six (verified on real captures).
- For each phase: the number of requests where it applies (≥ 0; -1 means not
  applicable, such as DNS on a reused connection), and median and p95 through
  the shared latency summary.
- The cohort is network-origin requests in Chrome exports, so cache hits do
  not dilute it; otherwise all requests, labeled as such.

**Paths**

The redaction policy for showing where a request went
(`analysis.redacted_path`; tests in `paths_tests.blood`):
- Scheme, credentials, host and port are dropped; only the path remains.
- The query string and fragment are dropped.
- ID-like path segments become `:id`: all digits, UUIDs, 16 or more hex
  digits, anything containing `@`, and tokens of 24 or more letters, digits,
  `-` or `_` that mix letters and digits.
- Non-web URLs (`data:`, `blob:`, `about:` and others) show only their
  scheme, so inline payloads never appear.
- The result is still capture text and is drawn as untrusted.
- Known limit: short IDs that mix letters and digits (under 24 characters,
  such as `kdb3aqt`) and readable slugs (`/users/alice`) are not masked.
  File names with content hashes stay readable on purpose.

**Request details**

The inspector's details pane (`analysis.RequestDetail`, built with each
`RequestInfo`; tests in `detail_tests.blood`):
- Request facts: protocol (`httpVersion`), Chrome's `_resourceType` and
  `_priority`, and the initiator's `type` only. The initiator's URL and
  stack are never read.
- Timing: the six phases with their share of the phase total, TLS shown
  inside connect, start after the first request and after the page began,
  and how long before or after onLoad the request finished.
- Size: transferred, response headers and body, decoded, request headers
  and body, and the compression ratio (decoded / body bytes) when a
  Content-Encoding is sent. A network-served HTML, CSS, JavaScript or JSON
  body of 1 KiB or more without Content-Encoding is flagged as uncompressed.
- Cache: origin, then values of an allowlist of headers only:
  `Cache-Control`, `Age`, `Vary`, `Content-Encoding` and one CDN verdict
  header (`cf-cache-status`, `x-cache`, `x-cache-status`, `x-vercel-cache`,
  `cdn-cache-status`, `x-proxy-cache`). `ETag`, `Last-Modified` and
  `Expires` are shown as present or not, never their values. No other
  header is read; headers with ids or hosts (`cf-ray`, `x-amz-*`,
  `x-served-by`, cookies) are deliberately left off the list.
- Allowlisted values keep printable ASCII only, are capped at 120 bytes and
  are still drawn as untrusted. `_error` (or Playwright's `_failureText`)
  is shown only when it is a Chrome `net::ERR_*` code, else as "failed".
- Connection: new when a connect phase is recorded; reused for a Chrome
  export without one; not used for memory, disk or service worker
  responses. "Shared with" counts other entries with the same HAR
  `connection` id.
- Findings: failure, slow, oversized and uncompressed flags with the report
  thresholds, and other GETs of the same exact URL by entry number.
- The new HAR fields are typed `Option<std.json.Value>` and read through
  `har/loose.blood`, so an unexpected value blanks one detail instead of
  rejecting the file.
- Known gaps: no initial-vs-final priority (the captures have no
  `_initialPriority`), and HAR `content.compression` is not read.

**Findings**

`analysis.Finding.all` (tests in `findings_tests.blood`) turns the
per-request data into ranked findings. Each has:
- an impact (High, Medium, Low) and a confidence (High when the capture
  records the fact directly; Medium or Low when it is inferred from timing;
  one level lower when it rests on a guessed type, such as an API call or
  document known only by its response MIME type);
- a title and a one-sentence description with the numbers;
- an explanation: why it matters and what the finding rests on;
- a potential impact: an estimated saving (`saving_ms`, `saving_bytes`)
  labeled as an estimate, or a reason why there is none;
- a recommendation, and evidence (request indices; the first is the one
  Enter opens).

Estimates: a waterfall could save its span minus its longest request;
redundant repeats their own time and transfer; uncompressed text 70% of
its body; a slow document or API its wait above 200 ms; revalidations
their recorded time. Large resources, failures, slow requests and
connection setup are not estimated. A HAR records what happened, not why, so the wording hedges
("appear to", "potential", "without observed compression"). Rules, with
the constants in `findings.blood`:
- Potential API waterfall: API requests (Chrome `xhr`/`fetch`, else a JSON
  response; not served from cache) where each starts 0-100 ms after the
  previous one ends (5 ms tolerance). Chains are built greedily in start
  order, taking the earliest next start; each request joins one chain; at
  least 3 requests. Cost is the chain span; High from 500 ms, Medium from
  200 ms. Confidence Medium when every gap is at most 20 ms, else Low.
- Redundant network activity: one per URL requested with GET more than
  once, when at least two of them used the network. Medium for three or
  more network requests, or when all starts fall within 1 s; else Low.
  Cost is the repeats' duration and transfer. When only one used the
  network, "Repeated requests served from cache" at Low.
- Large uncompressed resource: the uncompressed-text flag with a body of
  100 KiB or more, Medium; High from 500 KiB. Smaller ones form one Low
  "Uncompressed text" finding.
- Slow server response: the first document (Chrome `document`, else HTML),
  not from cache, waiting 400 ms or more for its first byte; High from
  800 ms. Slow API responses: API requests waiting 1 s or more, Medium.
- Connection setup cost: DNS plus connect (which includes TLS) over the
  requests that opened a connection; Low from 100 ms, Medium from 300 ms.
- Revalidated requests: all 304s together; Medium for five or more or
  300 ms or more, else Low.
- Large resource (image, JavaScript bundle, other): oversized per
  `--oversized-kib`, once per URL with its repeats as evidence; High at 4x
  the threshold.
- Failed requests: all failures together (no response, network error,
  HTTP 4xx/5xx); High with a 5xx or a failed document, else Medium.
- Slow requests: `--slow-ms` or longer, excluding requests a slow-server
  finding already covers; slowest first; Medium at twice the threshold.
- Cache data unavailable: Low, capture-level, when cache use is not
  recorded.
- Order: impact, then time at stake (descending), then bytes, then the
  first request.

The text report ends with a Findings section ("High impact, low
confidence: title", then the description, Why, Potential impact,
Recommendation and entry numbers, at most ten then "+N more"); the
sections before it are unchanged. The Issues view lists the findings with
requests and what is at stake; a panel shows the selected one's impact and
confidence, description, explanation, potential impact, recommendation and
evidence. The panel is sized from the word-wrapped text of the tallest
finding, so the list keeps its height while the selection moves; at least
three findings stay visible, then evidence shrinks to one row and text is
cut. ↑/↓ pick a finding, ←/→ (h/l) a request in
its evidence, Enter opens that request in Requests with the pane showing.

**Interactive compare**

`inspect.CompareState` holds both reports and the `analysis.Comparison`;
`draw_compare`, `compare_key` and `run_compare` mirror the inspector's
pieces, sharing `header_row`, `display_name` and the Line model. Rules:
- The Overview shows the same metrics and values as `harpeek compare`.
  Changes are green when lower, red when higher and quiet when equal or
  unavailable, marking a direction rather than a verdict.
- The verdict and what moved sit on top and never scroll away, the
  verdict in its direction's tone (warning color when not comparable; it
  then stands in for `analysis.CACHE_WARNING`, which the reports still
  print).
- The Metrics and Cache origin panels sit side by side when both fit
  (about 110 columns and the panel height); otherwise both sections stack
  in one column that scrolls with ↑/↓, j/k, PgUp/PgDn, Home/End and g/G,
  and the footer lists those keys only then.
- Tab / Shift+Tab cycle the five views, 1-5 jump, q / Esc quit.

Matching (`analysis/endpoints.blood`, `findings_diff.blood`):
- An endpoint is the method plus the URL's origin (scheme and host,
  lowercased, without credentials) and redacted path, so IDs collapse and
  queries are ignored. `RequestInfo.endpoint` holds only an FNV-1a hash of
  that. Endpoints that share a method and path across origins are labeled
  "(origin 1)", "(origin 2)" in first-seen order (or by host while hosts
  show; `EndpointDiff.hosts` lists them).
- `compare --ignore-origin` (any format, and `--interactive`) matches by
  method and redacted path alone (`RequestInfo.route`, swapped into
  `endpoint` by `Report.ignoring_origins`), for a local capture against a
  deployed one. Only cross-capture matching changes (Endpoints, Resources,
  the findings pairing); the text metrics do not use it. The compare's file
  line adds "· origins ignored", Markdown adds a footnote sentence, and JSON
  says `"endpoint_matching": "method_path"` (else `"method_origin_path"`).
- `EndpointDiff.all`: per endpoint and side, the requests, total and median
  duration, `timed` (requests with a duration: the median's sample size),
  cache hits and largest decoded size; ordered by the largest change in
  total time, then the larger total, then method and path.
- Sample size: a median change with fewer than `ENDPOINT_MIN_SAMPLES` (3)
  timed requests on either side (`EndpointDiff.few_samples`) shows as
  "~-50.00%", uncolored, since one slow or cached request can move it. The
  selected endpoint's lines say "median of N", with "(few samples)" in the
  warning tone below 3, or "no durations". New and gone endpoints are not
  marked.
- `TypeDiff.all`: request counts, known transfer and decoded bytes per
  resource type on both sides; largest transfer first.
- `FindingDiff.all`: after findings paired with before ones. Findings about
  one URL (waterfall, redundant or cached repeats, large resource, large
  uncompressed resource) pair by kind and the endpoint of their first
  request; the rest by kind and title. New first, then persisting, then
  resolved; then by current impact.

Views:
- Endpoints: method, endpoint, requests "before → after", median before
  and after, and the median's change ("new" / "gone" when one side has
  none); two lines under the list give the selected endpoint's entry
  numbers, request count, total time and cache hits on each side.
- Resources: per type, requests, transferred before/after and its change,
  and decoded before/after, with a total; then the ten largest endpoints by
  decoded size on either side, with the change. It scrolls.
- Waterfall: before above after, each with its title, axis line and as
  many request rows as half the space allows, on one axis from 0 to the
  later end of the two; ↑/↓ scroll both by row; one legend.
- Issues: status, current impact, title, and what was at stake on each
  side ("yes" when nothing is measured, "-" when absent); a panel with the
  status, impact change, confidence and title, the after and before
  descriptions, the recommendation (not for resolved ones) and each side's
  entry numbers. The panel is sized for the tallest one; entry numbers
  belong to their own capture.

**Sort**

`inspect/sort.blood`. `s` cycles the order of Requests and Waterfall (they
share it, with the filter and the selection): file order, duration,
transferred, decoded, status; `S` reverses. Measured keys start largest
first; a request without the value (status 0 counts as none) goes last in
either direction, and ties keep file order. The sort applies after the
filter, keeps the selected request selected, and is shown as an arrow
after the sorted column's title (shortened to fit, e.g. "Transferr ▼")
and in the footer ("s sort: slowest"). While typing a filter, `s` is text.

**Scan**

`harpeek scan` answers "what would this HAR leak if I shared it?". It
reports and never rewrites. `scan/scan.blood` decodes the file as plain
JSON (`std.json.Value`) and walks `log.entries` in place, so it reads the
fields the analysis never loads (request headers and cookies, bodies,
`_webSocketMessages`) and scans captures the analysis would reject. Per
entry it checks:
- URL: a password in `user:password@`, then query and fragment fields
  (percent-decoded).
- Headers: Authorization and Proxy-Authorization; Cookie (request) and
  Set-Cookie (response, newline-joined lines split), each cookie by name;
  client-IP headers (X-Forwarded-For, X-Real-IP, CF-Connecting-IP,
  True-Client-IP, X-Client-IP, Forwarded; the first IPv4); headers whose
  name announces a secret; other values by format.
- Bodies (`postData.text`, else `postData.params`; `content.text` unless
  base64, which counts as skipped; WebSocket `data`): JSON by key and
  string value, forms as fields, anything else by format. Emails are not
  looked for in HTML, scripts or stylesheets (mostly contact addresses).

Names (`detect.name_rule`, on the lowercased letters and digits and the
name's words): csrf/xsrf → Low; password, passwd, passphrase, "pwd",
"pass" → Credential (any length); secret, privatekey, apikey, accesskey,
credential, signature, "sig", token (not page/next/continuation/sync/
cursor tokens), "auth", authorization, jwt → Credential (8+ chars);
session, sessid, "sid" → Session (8+); `code` → Session (16+, OAuth
codes). A named field is reported by its name and not checked further.
Cookies are Session when the name has session, sess, auth, token, jwt,
login, remember, refresh, access or "sid", else Low. JSON keys ip,
ip_address, client_ip, remote_addr, ... hold IP addresses. Formats
(`find_formats`, over runs of letters, digits and `-_.+@`): JWT (three
base64url segments, "eyJ", 10+ chars in the first two), AWS (AKIA/ASIA +
16), GitHub (ghp_/gho_/ghu_/ghs_/ghr_ + 36, github_pat_), Stripe live
(sk_live_/rk_live_), Slack (xox?-), Google (AIza + 35), PEM private keys,
and emails (letters-only TLD, not image or script file names). Public IPs
are Personal; private, loopback and CGNAT ones Low. Emails in a field
named for display text (`detect.is_example_name`: placeholder, example,
sample, helptext, tooltip, hint) are Low, not Personal, since a form's
example address otherwise made a real capture exit 3. Only the email
severity changes; credentials there are still reported.

Exposures group by kind, location, severity and name: occurrences,
distinct values (FNV hashes; values are never kept), entry numbers and a
preview of the first value. Previews show the first 4 and last 2
characters of printable-ASCII values of 20+ characters and otherwise
only the length; passwords, emails, IPs, URL credentials and private keys
always show only the length. Names are printable ASCII, at most 40
characters. Sorted worst first (Credential, Session, Personal, Low), then
by distinct values.

Output (`render/scan.blood`): a verdict ("Not safe to share as it is: 7
credentials, 2 session values and 2 personal data items." plus low-risk
values; never "safe": "Nothing found in the places Harpeek checks.
Review before sharing."), a table (Severity, Found, Where, Name, Values,
Requests, Example), what was checked and a footnote ("Values are masked:
examples show at most the first 4 and last 2 characters…"). Markdown uses a
CAUTION or NOTE alert; JSON (kind "scan") has `exposed`, `verdict`,
`counts` per severity, `checked` and `exposures` (`severity`, `kind`,
`location`, `name` or null, `values`, `occurrences`, `requests`,
`preview`). `--color` paints the verdict (red when exposed, yellow for
low-risk values only, green when nothing was found), the Severity column
(Credential red, Session bold yellow, Personal yellow, Low dim;
`table_styled`'s `styled_column`) and dims the notes under the table. `-` reads stdin. Exit code 3
when anything worse than Low was found, so scripts can gate an upload.
Tests plant secrets and assert none appears in any format.

The inspector's Exposure view (`inspect/exposure.blood`, tab 5) shows the
same scan: `main.inspectable` reads the file once, builds the report and
scans the same text into `State.scan`. The verdict line, then a list
(Severity in its tone, Found, Where, Name, Values, Requests), then a panel
sized for the tallest exposure: "Severity · place" (`Exposure.place`,
which says each thing once: "Authorization header", "Cookie sid", "Secret
field password in the request body", "Email address in the response body ·
email"), what
the severity means and what to do (revoke keys; log out for cookies;
remove personal data), "N values, seen M times · Example: preview", and the
exposure's requests (←/→ pick, Enter opens it in Requests, as in Issues).
`ScanReport.verdict` lives in `scan` so `inspect` does not call `render`.
Values found by format inside a named field (JSON key, parameter,
header) carry that field's name; values in free text have none.

A request's details pane lists its exposures under "Exposures" (after
Page, before Timing): severity, the same place and the masked
example. `V` (any view, not while typing a filter) shows the values
themselves on screen until pressed again: in the details (up to 3 per
exposure, "+N more values") and as a "Value" line in the Exposure panel
for the chosen request. Every session starts hidden; the header says
"values shown" (or "hosts and values shown"), and the footer offers "V
show values" in Exposure (dropped first) or "V hide values" while shown
(never dropped). Only the inspector keeps values: `main.inspectable`
scans with `keep_values` (`Exposure.values`: distinct value per entry, at
most 200 per exposure). The `scan` command keeps hashes only, and no
report ever writes values.

**Hosts**

`inspect/hosts.blood`. `RequestInfo.host` keeps "host[:port]" (lowercased,
no scheme or credentials; `analysis.host_of`). It is hidden by default:
`H` (in every view of the inspector and the compare, not while typing a
filter) shows it until pressed again, and every session starts hidden.
The footer offers "H show hosts" (the first hint dropped when space runs
out) or, while shown, "H hide hosts" (never dropped, so the way to hide
them stays in view). While shown, the header says "hosts shown" (warning tone), paths read
"host/path" in Requests, details, Waterfall, Issues evidence, and the
compare's Endpoints, Resources and Waterfall, and the filter matches the
host too (toggling refilters). An endpoint matched across several hosts
(`--ignore-origin`) reads "/path (host1, host2)".

Reports carry hosts only on request: `--include-hosts` on `analyze` and
`compare` (any format; rejected with `inspect` and `--interactive`), or
the compare export dialog's "Hosts" option (↑/↓, off each time the dialog
opens; the notice says "with hosts"). The dialog's status line, unless
an error takes it, warns "Hosts are included: check before sharing." when
they are, and notes "Hosts on screen are left out of the export." while
`H` shows them but the option is off. `analysis/hosts.blood` sums per host
(`HostStats`: requests, failed as in Stats, known transferred bytes,
summed durations; most time first) and pairs them across captures
(`HostDiff`, a missing side counts zero; largest change in time first).
`render/hosts.blood` adds a "Hosts" section after the cache section: text
and Markdown show the 15 hosts with the most time (or change) and "And N
more hosts (M requests)."; the comparison's columns are Host, Requests
"b → a", Transferred "b → a", Time before/after ("-" without requests)
and Change ("New", "Gone", a percentage, or "N/A"). Requests without a
host are "(no host)". Markdown's footnote then says "hosts are included,
full URLs are not." JSON appends a last `hosts` member: analysis
`[{host, requests, failed, transferred_bytes, time_ms}]`, comparison
`[{host, before, after}]` with those counts per side; `host` is null for
requests without one. `host_of` keeps only host characters (letters,
digits, `.-:[]_%`), so hosts are safe in a terminal and in Markdown (which
still escapes them). The interactive compare pre-renders both variants
(`CompareState.markdown_hosts`, `.json_hosts`).

**Help**

`inspect/help.blood`. `?` (with or without Shift) opens an overlay in the
inspector and the compare: keys that work everywhere, then those of the
current view, then the filter syntax where `/` works. Any key closes it
and does nothing else (q does not quit, Tab does not move). While typing a
filter or naming an export, `?` is text; the export dialog stays above
help. On short terminals the list is cut and the closing hint kept. The
footer lists `? help`; it is dropped last, after paging, jump and views.

**Filter**

`inspect/filter.blood`. `/` opens a one-line bar above the footer in
Requests and Waterfall (one filter, shared with their selection) and in
the compare's Endpoints and Resources (one filter for both):
- The list narrows as you type. Enter keeps the filter, Esc while typing
  cancels it, and Esc on a kept filter clears it before Esc quits. While
  typing, printable keys (q and digits included) go to the text,
  Backspace deletes, arrows and paging still move the list, and changing
  views stops typing. The bar shows "N of M requests" (or endpoints,
  types).
- A query is space-separated words that must all match, ignoring case.
  `2xx`-`5xx`, a three-digit status and `failed` (no response, a network
  error, or 4xx/5xx) match the status; `-word` excludes; other words match
  the method, redacted path, type, Chrome type, origin or status text.
  Endpoints match method, path and type, plus `new` and `gone`; resource
  types match their name, and the largest resources are recomputed among
  the matching endpoints, with "Shown" totals. Only text the screen can
  show is matched; the hidden URL never is.
- The selection is a position in the filtered list. A filter change keeps
  the selected request when it still matches, else selects the first row.
  Opening a request the filter hides (Issues Enter) clears the filter.
- Footer hints that do not fit the width are dropped in order: paging,
  jump, views.

**Markdown output**

`render/markdown.blood` (`markdown_report`, `markdown_comparison`), for
pull requests and issues. It reuses the text renderers' number formatting
(`value`, `change`, `origin_share`), so both outputs agree:
- `analyze`: a `## Harpeek analysis: <file>` heading, a Metric/Value table
  (the summary metrics), the cache-origin table (or a sentence when not
  recorded), findings (bold title, rating, requests, description, then
  Why / Potential impact / Recommendation bullets), the slowest requests,
  and a `<sub>` footnote with the thresholds.
- `compare`: a `## Harpeek comparison: <before> → <after>` heading, the
  verdict and what moved (see "Verdict"), the cache warning as a GitHub `> [!WARNING]` alert when the mix differs, the
  metric table with signed changes, "Changes show direction, not cause.",
  the cache-origin table with the mix distance, and a findings table
  (`FindingDiff.all`: status, impact or "Medium → High", title, and what
  was at stake in each capture) followed by the new findings' description
  and recommendation.
- Files appear by base name (`fmt.base_name`), requests by entry number;
  never URLs, paths or headers, and hosts only on request (see "Hosts").
  Text from outside Harpeek goes
  through `md_text`: control characters become spaces, and backslash,
  backtick, `*`, `_`, `[`, `]`, `<`, `>`, `|` and `~` get a backslash. Harpeek never starts a line with outside text, so
  `#` stays.
- Tables are padded to character width (UTF-8 aware) so the raw Markdown
  lines up; numeric columns are right-aligned (`---:`).
- Golden tests in `render/markdown_tests.blood` freeze both outputs for
  two synthetic captures.
- Export from the interactive compare (`inspect/export.blood`): main puts
  the comparison's Markdown and JSON in `CompareState.markdown` and
  `.json` (inspect never calls render). `e` opens a dialog over the screen
  with a format choice (Markdown, JSON or Clipboard; Tab and Shift+Tab
  cycle it, and the choice is remembered for the next export) and an
  editable file name, `harpeek-compare-YYYYMMDD-HHMMSS` in local time (UTC when the
  time zone cannot be read), relative to the current directory. The
  extension is not part of the input: the format's (`.md` or `.json`)
  shows after the cursor and is added on save (a typed `.md` or `.json`,
  any case, is replaced, not doubled). While it is open every printable
  key is text; Enter saves, Esc cancels (without quitting), an empty name
  asks for one. The file is opened with
  `CreateNew`, so an existing file is never overwritten: the dialog stays
  open with "That file already exists" (or a missing-folder or permission
  message). After saving, a notice above the footer names the file. Keys
  only record an `ExportStep` (Open, Save); the run loop's key callback
  calls `run_export_step`, which reads the clock and writes the file, so
  the key logic stays testable (tests use `MemFs` and a fixed clock).
- Clipboard: the Markdown goes to the terminal's clipboard as an OSC 52
  sequence (`terminal.clip_seq_for`, wrapped for tmux or screen when the
  terminal capabilities say so) written to stdout by the run loop (step
  `Copy`), so it also works over ssh. There is no name; Enter copies. The
  notice says "Copied ..." when the terminal is known to accept OSC 52,
  else that it was sent and may not have arrived (nothing reports back).
  tmux needs `set-clipboard on` or `allow-passthrough on`. Text over 16 MiB
  is refused with a message.

**JSON output**

`render/json.blood` (`json_report`, `json_comparison`), for automation.
Typed `@derive(std.Json)` structs encoded with `std.json` and
pretty-printed (two spaces, trailing newline); field order is the struct
order, lists keep the analysis order. Schema version 1
(`JSON_SCHEMA_VERSION`): adding fields does not bump it; removing,
renaming or changing a field's meaning does.
- Conventions: units in field names (`*_ms`, `*_bytes`, `*_percent`);
  raw numbers, milliseconds and percentages rounded to 3 decimals to drop
  float noise; `null` for unavailable values; enum-like values are
  lowercase snake_case strings; requests by entry number, files by base
  name; never URLs, paths or headers; hosts only on request (`hosts`, see
  "Hosts").
- Both documents start with `schema_version`, `generator` ("harpeek")
  and `kind` ("analysis" or "comparison").
- Analysis: `file`, `options` (`slow_request_ms`, `oversized_bytes`),
  `requests` (total, failed, slow, client/server errors, no response,
  repeated GETs and URLs), `latency_ms` and `network_latency_ms` (min,
  max, mean, median, p95, or null), `transfer` (transferred and decoded
  bytes with `*_unknown_requests` coverage counts, oversized count,
  `by_type`, `largest`), `cache` (`recorded`, request counts per origin),
  `pages`, `timeline` (request window, unassigned and undated requests),
  `phases` (cohort, and per phase the requests with a value and their
  `duration_ms` stats), `findings` (`id`, kind, impact, confidence, the prose,
  `estimated_saving_ms`/`_bytes` or null, `cost_ms`/`_bytes`, `requests`)
  and `slowest`.
- Comparison: `before`/`after` (`file`), `endpoint_matching`
  ("method_origin_path", or "method_path" with `--ignore-origin`), `metrics` (each with a stable
  `key` such as `mean_latency_ms`, `name`, `unit` "count"/"ms"/"bytes",
  `before`, `after`, `delta`, `change_percent`, and `change`: "measured",
  "zero_baseline" (before 0, after not: no percentage) or "unavailable";
  counts and bytes are whole numbers), `cache` (both sides' counts and
  `mix`: state "similar"/"different"/"unassessed", `distance_percent`,
  `warning_threshold_percent`), `warnings` (`code` such as
  `cache_mix_differs`, `message`) and `findings` (`id`, status
  "new"/"persisting"/"resolved", kind, title, impact, and a `before` and
  `after` side with its `id`, impact, confidence, description, costs, estimated
  savings and requests, or null), then `verdict`: `direction`
  ("faster", "slower", "mixed", "about_same", "not_comparable",
  "no_data"), `text` (the line the reports print), `moved` (each with
  `resource_type`, `before_entry`/`after_entry` or null, request counts,
  `before_ms`/`after_ms`, `phase` and its `phase_before_ms`/`_after_ms` or
  null, `from_cache_before`/`_after`, `text`) and `findings` (new,
  resolved, persisting counts). `hosts`, when asked for, still comes last.
- Golden tests in `render/json_tests.blood` freeze both documents.
- Finding IDs (`analysis/finding_id.blood`): the kind's key and 8 hex
  digits of an FNV hash of what pairs findings across captures
  (`findings_diff.blood`): the first request's host and route (method and
  redacted path) for per-URL findings, else the title. Stable across
  captures and timings and unchanged by `--ignore-origin`; never contain
  the URL; unique within a report ("-2" on a repeat). Text and Markdown
  show them on each finding's last line ("ID: …"). The inspector does
  not show them yet.

**Launcher**

`harpeek` with no arguments lists the regular `*.har` files (any case)
directly in the current directory with `Fs.list` and `Fs.stat`, newest
first by modification time, ties by name, and runs `inspect.LaunchState`:
- Step one offers Inspect (needs a file) and Compare (needs two); ↑/↓ and
  Enter, or `i` / `c`. Without enough files it says what is missing.
- Inspect lists the files (name, age, size) and Enter opens one.
- Compare asks for the before capture, starting on the second newest file,
  then the after capture, starting on the newest other file; the before
  file is marked and cannot be picked again.
- Esc goes back a step and quits from the first; q quits anywhere.
- The launcher only records the choice. `main` loads it and opens the
  inspector or the compare; a file that cannot be read or parsed brings
  the launcher back with a one-line notice naming its base name.
- Ages are relative up to six days ("5 min ago", "yesterday"), then the
  UTC date. Names show sanitized base names, never directory paths.
- `tui.run` refuses to start unless stdin and stdout are terminals; that
  ENOTTY status is what makes `harpeek` print the usage text instead.

**Display**
- Table widths are computed from unstyled text, and ANSI codes are applied
  after padding. A left-aligned last column is not padded, so lines have no
  trailing spaces. Table text stays ASCII (for example "+2 more", not "…"). Padding counts bytes, which is correct for Harpeek's ASCII
  labels and numbers, not for general Unicode.

## 5. Roadmap

Work one milestone at a time, in order, unless the developer reprioritizes.
Mark items done here when they land.

### Done

- Typed HAR parsing of the fields Harpeek needs
- README, MIT license, and GitHub Actions CI (check, lint, test, build)
- Inspector steps 1-4: `harpeek inspect` with header, tabs, key hints, view
  switching, the Overview view, the Requests list with a summary line and
  a details pane (see "Request details" in section 4), the Waterfall, and
  the Issues view (see "Findings" in section 4)
- Inspector step 5: `compare --interactive` with the `harpeek COMPARE`
  header, the file line, five tabs and the Overview (see "Interactive
  compare" in section 4)
- Inspector step 6: the launcher (see "Launcher" in section 4)
- Inspector step 7: the compare Endpoints, Resources, Waterfall and Issues
  views (see "Interactive compare" in section 4)
- The docs site at https://harpeek.dev, deployed from `main` (see roadmap
  item 4), and the README as an overview that links to it
- Inspector step 8: filters (see "Filter" in section 4)
- Inspector step 9: the compare's `e` key, a notice until export exists.
  The interactive inspector milestone is complete.
- Markdown step 1: `--format markdown` for `analyze` and `compare` (see
  "Markdown output" in section 4)
- Markdown step 2: `e` in the interactive compare saves that Markdown to a
  file. The Markdown export milestone is complete.
- JSON export: `--format json` for `analyze` and `compare` (schema
  version 1, see "JSON output" in section 4), and JSON in the compare's
  export dialog (Tab switches the format).
- `?` help overlay in the inspector and the compare (see "Help" in
  section 4)
- Sorting Requests and Waterfall with `s` / `S` (see "Sort" in section 4)
- Sample sizes in the compare's Endpoints: "~" on changes from fewer than
  3 timed requests a side
- `compare --ignore-origin`
- Showing hosts on screen with `H` (see "Hosts" in section 4)
- Hosts in reports on request: `--include-hosts` and the export dialog's
  option
- Reading a capture from stdin with `-`
- `harpeek scan`: what a capture would leak if shared (see "Scan" in
  section 4), exit code 3; colored with `--color`
- The inspector's Exposure view (tab 5) over the same scan; exposures in
  the request details; `V` shows values on screen
- Copying the compare's Markdown to the clipboard (OSC 52) from the export
  dialog
- Request counts and latency statistics
- `analyze` and `--help`
- Diagnostics: status breakdown, slow and repeated requests, slowest five
- Network transfer and decoded content by type
- Terminal tables with optional color
- `compare` with signed percentage changes
- The comparison verdict: one line on what changed, using only comparable
  numbers, and what moved by request (see "Verdict" in section 4)
- Layered source layout (`har`, `analysis`, `render`, `fmt`, `cli`)
- Cache-aware analysis and comparison: per-entry origin, network-only latency,
  side-by-side cache mix and a thresholded comparability warning (see
  "Cache" in section 4)
- Page timing and richer diagnostics: pages and page events, request
  windows, timing phases, largest resources, repeated-request groups, and
  `--slow-ms` / `--oversized-kib` (see section 4)

### Open items

Do these when real data or a decision calls for them, not as part of a
milestone by default.

- Redacted paths in text, Markdown or JSON output (they are shown only in
  the inspector today). Decide per format; Markdown is shared more widely
  than a local terminal.
- First-party vs third-party (hosts are shown on request today).
- Split service worker responses by `_serviceWorkerResponseSource`
  (network, HTTP cache, Cache Storage) once captures with SW-served
  responses are available to verify against.
- Recognize other exporters (Firefox, HAR libraries) only after checking
  their source for equivalent fields.

### 1. Interactive inspector (done)

A full-screen terminal UI over the same analysis, built on Blood's `tui`
package. Text output stays the default; the inspector is opt-in and never
changes what `analyze` and `compare` print.

Layout for `harpeek inspect <file.har>`:

```text
⠻⠟⠯⠓⠉ harpeek                                                 capture.har
 Overview   Requests   Waterfall   Issues   Exposure
 ...view content...
 Tab/Shift+Tab views  1-5 jump  ...view keys...  q quit
```

Layout for `harpeek compare <before> <after> --interactive`:

```text
⣏⠤⣹ harpeek COMPARE
before.har -> after.har
 Overview   Endpoints   Waterfall   Resources   Issues
 ...view content...
 Tab next view  Shift+Tab previous  1-5 jump  / filter  e export  q quit
```

The `/ filter` and `e export` hints join the footer when steps 8 and 9
add those keys.

Rules:
- The icon is the brand mark from `assets/harpeek-mark.svg` drawn in five
  Braille cells (`⠻⠟⠯⠓⠉`), in the mark's teal `#2DD4BF` on truecolor terminals
  and the theme accent otherwise. With ASCII-only glyphs
  (`BLOOD_TERM_GLYPHS=ascii`) it falls back to `>_`. `NO_COLOR` turns all
  color off. Terminal image protocols are not used: `tui` has no support
  and most terminals and tmux would not show them.
- Views are pure `draw(state, view)` functions over `analysis` types, with
  key handling as pure `State` updates, tested headless with
  `tui.TestApp`. Only the run loop touches the terminal.
- Under Zellij, the run loop turns off the encoder's hard scrolling
  (`avoid_scroll_bugs` in `inspect/run.blood`): Zellij 0.43 mishandles a
  scrolled band of rows, which left the Issues panel on screen after
  switching to Exposure. Changed rows are redrawn instead.
- Rows are never focusable: Tab always switches views. Lists keep their own
  selection (`tui.kit.TableState`) and answer ↑/↓, j/k, PgUp/PgDn, Home/End
  and g/G; a click selects a row.
- Every frame redraws from state at the real terminal height, keeping the
  selection visible; the run loop records that height for paging.
- Per-request data comes from `analysis.RequestInfo` (entry number,
  method, status, type, origin, page, start offset, duration, sizes and
  phases), using the same rules as the report, plus the redacted path; it
  has no URL field.
- The Path column takes the width left over and keeps at least 14 cells;
  the other columns join in priority order (duration, transferred, type,
  origin, decoded) while they fit the list's width.
- From 100 columns the details pane shows beside the list by default (up
  to 60 cells, 45% of the width, behind a vertical line with two cells of
  space on each side); Enter hides and shows it, and q / Esc quit at once.
  Below 100 columns Enter opens the pane over the list, and Esc or q close
  it before they quit. The two choices are kept apart across resizes.
- While the pane shows, ↑/↓ keep moving the selection and the pane
  follows, and PgUp/PgDn scroll the pane. It stays as it was across view
  switches, and its scroll position is kept while the selection moves,
  clamped when drawn.
- When the pane is hidden, a one-line summary under the list shows what
  the columns leave out (protocol, priority, TTFB, connection, CDN
  verdict, flags); with the pane showing, the list takes those rows.
- Waterfall: the axis runs from the first dated, timed request (0 ms) to
  the last request end or page event; each request's phases are drawn in
  order from its start, with cell edges rounded from running totals. A
  request without phase times gets a quiet bar of its duration, and every
  dated request gets at least one cell. Page events come from
  `analysis.PageMarker` (page start + onContentLoad / onLoad, on the same
  axis); events before the first request are left out, and onLoad wins a
  cell shared with DCL. The path column drops below 60 columns.
- The Waterfall shares the Requests view's selection; Enter switches to
  Requests with the details pane showing.
- Overview (`inspect/overview.blood`), top to bottom, all from the same
  Report as `analyze`: a summary line (requests and request window,
  onLoad for a single page or the page count, transferred bytes, requests
  answered from a cache: memory, disk or service worker); an attention
  line naming the first three findings in Issues order with their entry
  numbers and counting the rest ("Needs attention", or "Worth a look" when
  the highest impact is Low; "Nothing stands out" without findings); a
  timeline on the Waterfall's axis with a sparkline of requests started
  and one of requests in flight per cell, page events in empty cells and
  onContentLoad / onLoad under it; the slowest requests from
  `Diagnostics.slowest` with a bar scaled to the slowest, split by phase
  in the Waterfall's colors, and the longest phase named, beside decoded
  size by type as bars to an eighth of a cell; then Requests, Latency,
  Transfer and Cache origin blocks in four, two or one columns, leaving
  out counts that are zero (Total and Failed always show) and drawing
  cache origins as one stacked bar, cache hits in color and the network
  in gray. Charts use the brand teal on truecolor terminals (the theme's
  link color otherwise); red stays for problems. Built as lines like the
  pane, it scrolls with the list keys when it does not fit, and the footer
  says so.
- The pane is built as lines of styled spans (`inspect/detail.blood`) and
  draws a slice of them, so its scroll range is exact and its content is
  tested as text.
- File names are shown as base names only, never full local paths, and all
  capture-derived text goes through `text_untrusted`.
- The same privacy rules as text output apply: requests are identified by
  entry number, method, status and type, plus the redacted path. Queries
  and full URLs never appear; hosts only after `H` (see "Hosts").
- Without an interactive terminal, the command fails with exit code 2 and a
  message pointing to `analyze`/`compare`.

Steps, each a separate commit:

1. **Shell and Overview.** *(done)* Add the `tui` dependency and `harpeek inspect`.
   Header (icon, title, file name), tabs, footer key hints, Tab/Shift+Tab
   and 1-4 to switch views, q/Esc/Ctrl-C to quit. Overview shows request,
   latency, transfer, page and cache summaries. Other views are labeled
   placeholders. (The Overview was later redesigned; see "Rules".)
2. **Requests view.** *(done)* A scrollable list of every entry (#, method, path,
   status, type, origin, decoded, transferred, duration) with ↑/↓, j/k,
   PgUp/PgDn, Home/End, a details pane (shown beside the list on wide
   terminals, opened with Enter on narrow ones) or a one-line summary
   (request facts, timing bar and phases, sizes and compression, cache
   headers, connection, findings).
3. **Waterfall view.** *(done)* One bar per request on the request-window
   time axis, scaled to the terminal width, colored by phase, with
   onContentLoad (DCL) and onLoad lines; shares the Requests selection, and
   Enter opens the request there.
4. **Issues view.** *(done)* Impact-ranked findings from `analysis.Finding`
   (see "Findings" in section 4) with a panel for the selected one's
   description, recommendation and evidence; ←/→ pick a request and Enter
   opens it in Requests.
5. **Compare shell and Overview.** *(done)* `compare --interactive` with
   the `harpeek COMPARE` title, the `before -> after` line, the five tabs,
   and an Overview of the comparison metrics, cache mix and warning. The
   other four tabs arrived in step 7.
6. **Launcher.** *(done)* `harpeek` with no arguments in an interactive terminal
   opens a start screen: choose Inspect or Compare, then pick the capture
   (or the before and after captures) from the `*.har` files directly in
   the current directory, newest first, by base name. It then opens the
   inspector or the interactive compare. Without a terminal, no arguments
   still prints the usage text, so scripts keep working.
7. **Compare views.** *(done)* Endpoints, Resources (by type and largest),
   Waterfall (both timelines, one axis) and Issues (new, persisting and
   resolved findings); see "Interactive compare" in section 4.
8. **Filter.** *(done)* `/` filters Requests and Waterfall in the
   inspector, and Endpoints and Resources in the compare (see "Filter" in
   section 4).
9. **Export key.** *(done)* `e` in compare is listed in the footer on every
   view; until Markdown and JSON export exist it shows a one-line notice
   above the footer, which the next key dismisses (Esc dismisses it without
   quitting; while typing a filter, `e` is text). Markdown step 2 replaced
   the notice with a real export.

### 2. Markdown export (done)

1. **`--format markdown`.** *(done)* For both commands; see "Markdown
   output" in section 4.
2. **Export from the compare.** *(done)* `e` opens an export dialog and
   saves the same Markdown to a file (see "Markdown output" in section 4);
   JSON export added a Markdown/JSON choice to it.

- `--format markdown` for both commands, comparison first, suitable for
  pasting into a PR: a heading, an aligned table, signed deltas, cache context
  and warnings. Keep it concise.
- No ANSI codes: `--color` is rejected with it. Escape table delimiters, line
  breaks and control characters in any externally influenced text. No raw
  HAR content, URLs or local paths by default.
- Golden tests.

### 3. JSON export (done)

Done: `--format json` and JSON in the compare's export dialog; see "JSON
output" in section 4.

- `--format json` with a `schema_version` field, explicit units (`*_ms`,
  `*_bytes`), raw numbers, `null` for unavailable values, coverage counts,
  deltas or an explicit zero-baseline state, cache evidence and warnings.
- Built with Blood's JSON serialization, not string interpolation. Stdout
  holds only JSON; diagnostics go to stderr. Field and metric order is
  deterministic.
- No CI failure thresholds until comparison quality and cache caveats exist.
  Budgets and their exit codes come later.

### 4. Docs site (done)

A documentation site built with [Astro](https://astro.build) and its
[Starlight](https://starlight.astro.build) docs theme, kept in this
repository so docs change in the same commit as the behavior they describe.

Status: the site, its content, the examples, generated snippets, the docs
workflow and the deploy are in. The site is https://harpeek.dev (Astro's
`site`, a Workers custom domain; the workers.dev and preview URLs are off),
and CI deploys each push to `main` that passes the checks, with the
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. The
README is an overview (features, a screenshot, privacy, install, a quick
start on `docs/examples/`, development) that links to the site for the
rest.

As built:
- Astro 7 with Starlight 0.43, Node 26 (`docs/.nvmrc`),
  `starlight-links-validator` in the build, `@astrojs/check`, and
  `wrangler` for the Workers config (`docs/wrangler.jsonc`: assets only,
  `404-page`, observability off).
- `docs/scripts/make-examples.mjs` writes the synthetic captures in
  `docs/examples/` (a shop on `shop.example`): `before.har`, `after.har`
  (faster: TTFB, a parallel API call, a deduplicated request, compressed
  CSS, the 500 gone), `warm.har` (the fixed page with a warm cache: not
  directly comparable) and `leaky.har` (fake JWT, cookie, password and
  email; no provider key formats, so secret scanners stay quiet). The root
  `.gitignore` excepts `docs/examples/*.har` only.
- `docs/scripts/snippets.mjs` runs `$HARPEEK` or `../harpeek` on the
  examples and writes `docs/src/snippets/*.txt` (text starts with the `$
  harpeek …` line; JSON excerpts are sliced from the binary's own text);
  `--check` fails on stale or unknown snippets. Pages show them with
  `<Output name="…" />` (`src/components/Output.astro`).
- `docs/scripts/screens.mjs` takes the screenshots: each scene runs the
  binary on the examples in a private tmux server (own socket, `-f
  /dev/null`, 120×34, truecolor), sends keys, waits until the screen shows
  the expected text and stops changing, and converts `capture-pane -e -N`
  (attributes carry across lines) into SVG text in
  `docs/src/assets/screens/`: background runs as rects, text runs split at
  double spaces and pinned to their columns with `textLength`, and `█`,
  `─`, `│` drawn as shapes so bars and borders have no seams. `--check`
  compares like the snippets. Scenes: the inspector's five views (Exposure
  on `leaky.har`) and the compare's Overview, Endpoints and Issues. The
  tmux, ANSI and SVG code lives in `docs/scripts/terminal.mjs`.
- `docs/scripts/demo.mjs` records the demo the same way: `sh` (empty
  environment, `PS1='$ '`, harpeek on PATH) types `analyze --color` (shown from the scrollback: a screen from the command, then one from Findings),
  `inspect` (Overview, Issues, the next finding, Requests), `compare` and
  `scan` on the examples, capturing a screen after each step. The screens
  become `docs/public/demo.svg`, shown in turn by CSS keyframes (typing is
  a cursor and a cover moving in steps; reduced motion shows the
  comparison), and `docs/public/demo.gif` through headless Chrome and
  ImageMagick. `demo:check` compares the SVG; the GIF is not checked.
- `.github/workflows/docs.yml` runs on `docs/**`, `src/**` and the Blood
  package files: build harpeek, `npm ci`, `snippets:check`,
  `screens:check` and `demo:check` (installs tmux if the runner lacks it), `astro check`,
  `astro build` (link validation), `wrangler deploy --dry-run`, and on
  `main` the real deploy.
- The landing hero (`Hero.astro`, overriding Starlight's) puts the
  install card (`InstallCard.astro`: Script, Homebrew and mise tabs, each
  a command with a copy button) beside the hero on wide screens and under
  its buttons on narrow ones. The tab panels share one grid cell and the
  hidden ones keep their space, so switching tabs never moves the page.
- `integrations/example-captures.mjs` publishes `docs/examples/*.har` at
  `/examples/*.har` (copied at build, served by the dev server), so
  Getting started and the README can download them without a clone.
- The landing page's features are `FeatureTabs.astro`: four cards that
  work as ARIA tabs (click, arrow keys, Home/End) and swap the screenshot
  below them (Issues, compare Overview, Exposure, Requests); a small
  first-party script, and without JavaScript the first screenshot shows.
- Markdown for agents: `docs/integrations/markdown-pages.mjs` runs after
  the build and converts each rendered page (so snippets and screenshots
  are included) into `/<page>.md`, plus `/llms.txt` and `/llms-full.txt`
  in sidebar order. Asides become quoted notes, the feature tabs a list,
  and links between pages point at the `.md` versions. `Head.astro` adds
  `<link rel="alternate" type="text/markdown">` to each page.
- Agent skill: `skills/harpeek/SKILL.md` (Agent Skills format) tells an
  agent to run Harpeek with `--format json` rather than read a HAR, to
  scan before a HAR leaves the machine, not to run the full-screen
  commands, and not to claim cause; it explains the JSON. The
  "Using with coding agents" guide installs it from GitHub. Keep it in
  step with the commands and the JSON.
- `Footer.astro` keeps Starlight's footer and adds "© 2026 Ricardo van
  Hoepen · MIT License", matching `LICENSE`.
- `SocialIcons.astro` puts the released version ("v0.1.0", linking to
  its release notes) before the GitHub link in the header (and the
  mobile menu). `astro.config.mjs` reads it from
  `.release-please-manifest.json`, which changes only when a release is
  merged, so unreleased work never shows; `docs.yml` runs on that file
  so a release redeploys the site.
- Pages: landing (splash), Getting started, Capturing comparable HARs;
  guides for analyze, compare, scan, the inspector, the interactive compare
  and reports; reference for commands and options, keys, metrics, findings
  and JSON; Privacy; Limitations and FAQ.

Layout and tooling:
- `docs/` holds the site (`npm create astro@latest -- --template
  starlight`), with pages under `docs/src/content/docs/`. It has its own
  `package.json` and lockfile and a pinned Node version (`.nvmrc`); nothing
  outside `docs/` depends on Node.
- A separate workflow, `.github/workflows/docs.yml`, runs on changes under
  `docs/**`: `npm ci`, `astro check`, `astro build` and a link check. The
  Blood CI stays as it is.
- Hosting on Cloudflare Workers with static assets (decided; Cloudflare
  recommends it over Pages for new projects), serving the site's static
  build only: no adapter, no on-demand rendering. A Cloudflare config file
  in `docs/` names the Worker and points its assets at `docs/dist`; deploy
  from CI (or Workers Builds) with the API token in repository secrets.
  The same site carries the landing ("marketing") pages and the docs, at
  https://harpeek.dev.
- Branding from `assets/`: the brand mark, the teal `#2DD4BF`, the
  motto and tagline from the README.

Content (the README shrinks to an overview, install and links):
- Getting started: install, build, a first `analyze`, `inspect` and
  `compare` on a sample capture.
- Capturing comparable HARs: exporting from Chrome DevTools, cache state,
  throttling and the same page and journey, and why the cache warning
  appears.
- Command reference: `harpeek` (launcher), `analyze`, `compare`,
  `compare --interactive`, `inspect`, flags, exit codes, and later
  `--format markdown|json`.
- The inspector and compare views with their keys, with screenshots taken
  from synthetic captures.
- Metric semantics and findings: the user-facing parts of section 4, every
  finding rule with its impact, confidence and estimate.
- Privacy: what Harpeek reads, what it shows, path redaction, and that it
  never uploads anything.
- Limitations and FAQ.

Rules:
- Examples and screenshots come only from synthetic or sanitized captures
  checked into `docs/examples/`. Real captures never enter the repository.
- CLI output in the docs is generated, not typed: a script runs the built
  binary on `docs/examples/` and CI fails when a snippet no longer matches.
- No analytics or third-party scripts by default; if analytics are ever
  added, they are cookieless and named on the privacy page.
- When a CLI or metric semantic changes, the docs page changes in the same
  commit (see "Each change" in section 6).

### 5. Hardening and release (v0.1.0)

- CLI tests *(done: help, usage errors on stderr with exit 2, missing files,
  folders, empty files and stdin, invalid UTF-8, malformed JSON, other JSON,
  invalid entries, the failing file named in a comparison, flag order,
  invalid `--format`, no full paths in errors; `src/main_tests.blood`)*.
- Validation *(done: required fields were already enforced; errors now say
  what is wrong, see the exit codes in section 2, and `scan` rejects JSON
  that is not a HAR instead of calling it clean)*.
- Edge cases *(done, `src/analysis/edges_tests.blood`: sizes bounded at 1
  TiB, saturating byte totals (a capture of maximal sizes used to trap),
  non-finite and huge durations, JSON rounding, percentiles with 1, 2, 20
  and 21 entries, status 0, 304 and 999, URLs that differ only by query;
  the inspector and compare views were driven through every tab on a
  hostile capture)*.
- Benchmarks on synthetic captures only. Publish numbers only with method,
  hardware, input size, Blood version and commands. A first measurement
  (60,000 requests, 56 MB) found `api_waterfalls` comparing every pair of
  candidates: 18 s for `analyze`, 0.39 s after a binary search over the
  start-sorted candidates (same chains, checked against the old binary on
  300 random captures; a `@budget` test guards against a regression).
- README *(done: an overview that links to harpeek.dev; limitations and
  comparable captures live on the site)*.
- Toolchain pinned *(done: `toolchain: "0.0.23"` in `package.blood`; CI
  reads the pin)*. Upgrade with `blood toolchain use X.Y.Z` and move the
  `setup-blood` tag in CI with it.
- Capabilities *(done: `caps: [.Clock, .Env, .Fs, .Stdio]` in
  `package.blood`; `.Clock` is for the launcher's file ages and the UI's
  frame timing)*. No network, processes, randomness, database or
  scheduler; the only C functions in reach are the terminal package's
  named console symbols.
- CI *(done: `.github/workflows/ci.yml` runs check, lint, test and build on
  Linux x86-64 with `setup-blood`, compiler version from the pin, and
  checks that `--version` matches `package.blood`)*.
- Releases *(set up)*: release-please (`.github/workflows/release.yml`,
  `release-please-config.json`, `.release-please-manifest.json`, the
  `simple` strategy) keeps a release pull request open with the next
  version and CHANGELOG.md, from the Conventional Commit titles; `feat`
  bumps the minor and breaking changes the minor too while below 1.0
  (`bump-minor-pre-major`); the first release is 0.1.0
  (`initial-version`). It updates the version in `package.blood` and
  `src/version.blood` through their `x-release-please-version` comments.
  Merging the pull request tags `vX.Y.Z` and creates the GitHub release;
  the same workflow then builds, per platform, a tarball with the binary,
  LICENSE and README, and a publish job attaches them with one
  `SHA256SUMS` and a build provenance attestation. Unversioned asset
  names keep `releases/latest/download/...` stable.
  - `harpeek-linux-x86_64.tar.gz`: ubuntu-24.04, `BLOOD_CPU=x86-64-v2`
    (no AVX2, about 15% slower `analyze` than v3), glibc 2.34 or newer.
  - `harpeek-macos-arm64.tar.gz`: macos-15, `BLOOD_CPU=apple-m1`,
    `MACOSX_DEPLOYMENT_TARGET=14.4` (Blood's floor, for
    `os_sync_wait_on_address`; lower values are ignored and leave its
    default, 15.0): every Mac with Apple silicon on macOS 14.4 or newer; ad-hoc
    signed by the linker, not notarized
    (`curl` downloads run as is; browser downloads need the quarantine
    flag cleared once, as Getting started explains).
  - `.github/scripts/check-binary.sh` checks every binary before it
    ships, in CI too (CI builds Linux at x86-64-v2 and has a macOS job
    whose binary is kept 14 days as an artifact for trying on a Mac; CI's
    Linux job runs on ubuntu-24.04 like the release, since ubuntu-latest's
    newer glibc raised the floor to 2.42): the
    version, the text commands on the examples, scan's exit 3, no AVX2 and
    the glibc floor on Linux, arm64, a valid signature and the macOS 14.4
    floor on macOS, and
    both full-screen views drawing and quitting in tmux.
  - Not yet: Intel Macs, Windows and Linux on ARM. Blood has no compiler
    for Intel Macs; setup-blood supports only Linux x86-64 and macOS
    arm64.
  - Install script *(done)*: `curl -fsSL https://harpeek.dev/install.sh |
    sh`, from `docs/public/install.sh` (served as is by the site; the
    homepage and Getting started show it). POSIX sh, all in one function
    so a cut-off download runs nothing; picks the asset from `uname`
    (refuses Intel Macs and other systems with a pointer to building from
    source), checks glibc 2.34 / macOS 14.4, downloads with curl or wget
    over HTTPS only, checks `SHA256SUMS`, checks the attestation when a
    logged-in `gh` 2.49+ is present (refuses on a failed check), installs
    to `~/.local/bin` (`HARPEEK_INSTALL_DIR`) by atomic rename, never as
    root; `HARPEEK_VERSION` pins a release. The docs workflow shellchecks
    it, installs the latest release with it, and checks the built site
    serves it unchanged.
  - mise *(done)*: `mise use -g github:rvanhoepen/harpeek` works with no
    configuration: mise's github backend picks the asset by OS and
    architecture from the names, checks `SHA256SUMS` and the GitHub
    attestation (branch-run provenance counts), and by default installs a
    release only once it is 24 hours old (`minimum_release_age`). Keep
    asset names as they are, or mise stops finding them. A shorthand in
    mise's registry (`mise use harpeek`) would need a pull request there.
  - Homebrew *(done)*: `brew install rvanhoepen/tap/harpeek` from
    `rvanhoepen/homebrew-tap`. `.github/scripts/homebrew-formula.sh`
    writes `Formula/harpeek.rb` from a release's `SHA256SUMS` (macOS arm64
    14.4+ and Linux x86-64 only, a `--version` and `analyze` test; passes
    `brew audit --strict --online`), and the release workflow's
    `homebrew` job commits it to the tap after publish, with the
    `HOMEBREW_TAP_TOKEN` secret (contents write on the tap only). The
    provenance attestation covers `SHA256SUMS` as well as the tarballs.
- License *(done: MIT)*.

### 6. Demo

A walkthrough on sanitized or synthetic captures. Private captures never
leave the developer's machine or enter the repository. It can live on the
docs site.

### 7. In-browser analysis (future, after v0.1.0)

An "Analyze a HAR" page on the docs site that runs Harpeek compiled to
WebAssembly. The user opens one capture (or two to compare) with a file
picker or drag and drop; the analysis runs in the page, and the file is
never sent anywhere. The UI calls this "Open" rather than "Upload", since
nothing is uploaded.

Shape:
- Build only the pure layers (`har`, `analysis`, `render`, `fmt`) as a
  library: `blood build --target wasm32-unknown-unknown --emit cdylib
  --export-memory`, with `@export` entry points that take the HAR bytes
  and return the JSON report (roadmap 3), plus Markdown for copying.
  `inspect`, `tui` and `main` stay native.
- JavaScript copies the file into Wasm memory (`blood_alloc` /
  `blood_free`), calls the export and renders the JSON with the site's own
  components: overview, requests, waterfall and findings, mirroring the
  inspector.
- Constraints from Blood's Wasm target: one thread (fine, the analysis is
  sequential), no clock on `wasm32-unknown-unknown` (the analysis needs
  none), `u64` crosses to JavaScript as `BigInt`. Large captures need a
  memory and size check before copying, with a clear message when a file
  is too large for the tab.
- Privacy that can be checked: a Content-Security-Policy with
  `connect-src 'none'` on the page, no analytics there, and the privacy
  page saying so. The page works offline once loaded.

Prerequisites: JSON export (roadmap 3) with a stable schema, the docs site
(roadmap 4), and confirming the library builds and runs for Wasm with
Harpeek's dependencies. Until then this is an idea, not a commitment.

## 6. How we work

### Each change

1. Read the relevant code and this plan. Verify; do not assume.
2. Make a small, focused change, with tests written first or alongside.
3. Run `blood check`, `blood test` and `blood lint`; for CLI changes, also
   `blood build harpeek.main -o ./harpeek` and try it on synthetic captures.
4. Fix failures instead of bypassing them. Do not suppress lint without
   reason; wire unused code into real call paths or delete it.
5. Update this plan and any docs for changed CLI or metric semantics
   (the docs site's pages, and the README's overview if it changes).
6. Commit with Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`,
   `docs:`, `chore:`). Branches, pushes and PRs need the developer's approval.
   Pull requests are squash-merged with their title as the commit, so the
   title is a Conventional Commit too, starting in lowercase;
   `.github/workflows/pr-title.yml` checks it, for release-please to read.
   The repository allows squash merges only, titled by the PR title with
   its body as the message. CodeRabbit reviews pull requests with the
   rules in `.coderabbit.yaml` (privacy invariants, generated docs,
   Blood is not Rust); generated snippets, screenshots and lock files are
   left out of reviews. `CONTRIBUTING.md` explains all this to outside
   contributors, with the privacy rules and "never attach a real HAR".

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
- No float patterns: write `(x ?? -1.0) == 2.5`, not `x is .Some(2.5)`.
- A local binding shadows a function of the same name for calls in that
  scope; name locals differently from sibling functions.
- An options struct parameter accepts `.{}` for all defaults or labels for
  some fields: `Report.from_capture(c, .{})`,
  `Diagnostics.from_capture(c, slow_request_ms: 300.0)`.
- `std.time.parse_rfc3339(s)` returns a `Timestamp` whose `.ns` is
  nanoseconds since the epoch; it accepts `Z` and `+hh:mm` offsets.
- Only a program root (`main` or a `test`) may `provide { std.sys.Host }`;
  helpers declare `needs`. Keep the root thin and have `run(args)` return
  what to do, so tests can drive it with `MemFs` and `Stdio.Capture`.
- `blood pkg add tui` prints `Dep`/`Grant` lines instead of writing them:
  paste them into `package.blood`, add `ffi: Ffi {}`, then `blood pkg lock`.
  `tui` and `terminal` need `.Env` and FFI permission but compile no C.
- Locked package sources are not on disk in readable form; read their docs
  at the locked commit upstream, and signatures with `blood show tui.X` or
  `blood map --sig tui.kit`.
- `tui.run` resizes its screen itself and does not pass `Resize` events to
  `on_event`; its `draw` callback gets `mut S`, so record `v.height()` there
  if key handling needs the size. `tui.kit.table_row` makes rows
  focusable, which captures Tab; draw rows with `v.row_keyed` instead.
- `std.json` rejects a whole document when one field has the wrong type,
  even with a default; `null` is accepted only by `Option`. Fields read
  only for display are `Option<std.json.Value>`.
- Text in a `v.row` shrinks to fit, earlier items included: give labels a
  `.fixed` width and the last item `.Fill` so only the value is cut.
- A `priv fn Type.method` is visible only in its own file, unlike `priv`
  functions, which the whole namespace shares. Use a plain function when
  tests or other files need it.
- `TextOptions.wrap` with a fixed height wraps a text over several rows.
- Driving a TUI through tmux: sending Esc and another key together reads as
  Alt+key. Pause between them.
- A fresh machine needs `blood pkg fetch` before `check`, `test` or `build`:
  without the fetched packages' provenance receipts `package.lock` is
  refused. A local fresh clone does not show this when the user cache
  (`~/.cache/blood`) already has them; test with an empty `XDG_CACHE_HOME`.
- Frames are sent as deltas, so scraping raw pty output misses unchanged
  text; to check a real run, drive it in `tmux` and read `capture-pane`.
- `tui.run` returns `ENOTTY` (25) without a terminal; `tui.TestApp` draws
  headless, and `app.row(n)` / `app.contains(s)` check the frame.
- Slices of a `str` are views: keep one with `s[a..b].clone()`.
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
