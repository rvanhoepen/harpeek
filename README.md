<p align="center">
  <img src="assets/harpeek-mark.svg" width="96" height="96" alt="Harpeek mark">
</p>

<h1 align="center">Harpeek</h1>

<p align="center">
  <img src="assets/motto.svg" height="40" alt="Network performance intelligence.">
</p>

<p align="center">
  Uncover bottlenecks, understand regressions, and discover opportunities to
  make your applications faster.
</p>

<p align="center">
  <a href="https://github.com/rvanhoepen/harpeek/actions/workflows/ci.yml"><img src="https://github.com/rvanhoepen/harpeek/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
</p>

Harpeek is a fast, local command-line tool for HAR captures (the network
exports from browser DevTools):

- **Analyze** one capture: latency, failures, transfer sizes, cache use, page
  timing, and findings such as slow, oversized, uncompressed or repeated
  requests.
- **Compare** two captures, with a warning when different cache use makes
  the before and after numbers unfair to compare.
- **Scan** a capture for what it would leak if you shared it: tokens,
  session cookies, API keys and personal data, named but never printed.
- **Inspect** it full screen in the terminal: requests, a waterfall,
  findings and exposures, down to a single request.

Reports come as text, Markdown for pull requests, or JSON for scripts.
Captures can be piped in on stdin.

It is written in [Blood](https://github.com/anomalyco/blood) and is early
work: expect changes before v0.1.0.

## Private by default

HAR files often contain URLs with tokens, cookies, headers and response
bodies. Harpeek runs entirely on your machine and never uploads anything.
Its output never includes URLs, headers, cookies, page titles or bodies:

- Requests are identified by their entry number in the file (`#12`).
- The inspector shows paths with the host, query string and ID-like
  segments removed (`/api/users/:id/orders`). Press `H` to show hosts on
  screen for that session; they are hidden again at the next start.
- Reports include hosts only with `--include-hosts`, or the export
  dialog's Hosts option, which starts off every time.
- Request details show only an allowlist of cache-related header values.
- Text from the capture is cleaned of terminal control sequences before it
  is drawn.
- `harpeek scan` names what it finds and where, never the values. In the
  inspector, `V` shows them on screen until you press it again; they are
  never written to any report.

## Install

Harpeek builds from source with the Blood compiler and Clang 16 or newer.
The compiler version is pinned in `package.blood` (`toolchain: "0.0.23"`);
`blood` switches to it automatically and offers to download it if needed:

```sh
git clone https://github.com/rvanhoepen/harpeek.git
cd harpeek
blood pkg fetch
blood build harpeek.main -o harpeek
./harpeek --help
```

See the [Blood repository](https://github.com/anomalyco/blood) for
installing the compiler.

## Usage

```text
harpeek
harpeek analyze <file.har> [--color | --format text|markdown|json] [--include-hosts] [--slow-ms <ms>] [--oversized-kib <KiB>]
harpeek compare <before.har> <after.har> [--color | --format text|markdown|json | --interactive] [--include-hosts] [--ignore-origin]
harpeek inspect <file.har> [--slow-ms <ms>] [--oversized-kib <KiB>]
harpeek scan <file.har> [--color | --format text|markdown|json]
```

| Option | Meaning |
| --- | --- |
| `-` | In place of a file, read the capture from stdin (`analyze`, and one side of `compare`), e.g. `gunzip -c capture.har.gz \| harpeek analyze -` |
| `--color` | Color terminal output |
| `--format markdown` | Markdown for pull requests and issues: tables, findings, no URLs (default `text`) |
| `--format json` | JSON for automation: raw numbers with units in the field names, `null` when unavailable |
| `--interactive` | Explore the comparison full screen (`compare`) |
| `--include-hosts` | Add a Hosts section: requests, failures, bytes and time per host. Hosts are left out unless you ask (`analyze`, `compare`) |
| `--ignore-origin` | Match endpoints by method and path only, e.g. a localhost capture against staging (`compare`) |
| `--slow-ms <ms>` | Requests taking at least this long count as slow (default 500) |
| `--oversized-kib <KiB>` | Decoded resources at least this large count as oversized (default 512) |

### `harpeek`

With no arguments in a terminal, Harpeek opens a launcher: choose Inspect
or Compare, then pick captures from the `.har` files in the current folder,
newest first, with their age and size. For Compare it suggests the second
newest file as before and the newest as after. Esc goes back, q quits.
Outside a terminal it prints the usage text.

### `analyze`

Reports on one capture:

- request counts and latency (min, max, mean, median, P95)
- failures by class, slow requests, and GETs repeated for the same URL
- transferred vs decoded bytes, by resource type, and the largest resources
- where responses came from: memory cache, disk cache, service worker,
  revalidated (304) or network
- pages with their onContentLoad and onLoad times, the request window, and
  timing phases (blocked, DNS, connect, send, wait, receive)
- findings ranked by impact, each with a confidence level, an
  explanation, the potential impact (an estimated saving where there is an
  honest one), a recommendation and the requests involved: potential API waterfalls, redundant requests, uncompressed or
  large resources, slow server responses, connection setup, revalidations
  and failures

```text
Slowest requests
Request  Status     Duration
-------  --------  ---------
#2       HTTP 500  750.25 ms
#1       HTTP 200  120.50 ms
#3       HTTP 404    3.10 ms
```

### `compare`

Puts two captures side by side with signed percentage changes, compares the
cache mix, and warns when the two differ so much in cache use that their
latency numbers aren't comparable.

It starts with a verdict, built only from numbers that are fair to
compare, and what moved, by request type and entry number:

```text
Verdict: Faster. Page onLoad -38.20%, request window -31.05%, network median latency -12.50%; one capture each, so repeat to confirm. Findings: 2 resolved.
What moved: HTML #1: 750 ms → 300 ms, mostly wait (TTFB); New: JSON #5, 180 ms.
```

A change under 5% or 20 ms counts as no change. When the cache mix
differs, the verdict says the captures aren't directly comparable and
reports only network-only latency, which the cache doesn't serve.
Harpeek reports what changed, never why.

```text
Metric                     Before      After    Change
----------------------  ---------  ---------  --------
Requests                        4          2   -50.00%
Failed requests                 3          0  -100.00%
Median latency           61.80 ms  490.00 ms  +692.88%
```

### Markdown

`--format markdown` writes the same report as Markdown, ready to paste into
a pull request or issue. Files appear by name and requests by number; URLs
and local folders never do, and hosts only with `--include-hosts`. In a comparison, findings are paired as
new, persisting or resolved:

```markdown
| Status   | Impact | Finding                     | Before |   After |
| -------- | ------ | --------------------------- | -----: | ------: |
| New      | Medium | Large uncompressed resource |      - | 150 KiB |
| Resolved | High   | Failed requests             |    yes |       - |
| Resolved | Medium | Slow server response        | 700 ms |       - |
```

### JSON

`--format json` writes one JSON document to stdout (errors go to stderr),
starting with `"schema_version": 1`. Units are in the field names
(`median_latency_ms`, `transferred_bytes`), values are raw numbers, and
unavailable values are `null`. In a comparison each metric says how it
changed:

```json
{
  "key": "median_latency_ms",
  "name": "Median latency",
  "unit": "ms",
  "before": 90.0,
  "after": 85.0,
  "delta": -5.0,
  "change_percent": -5.556,
  "change": "measured"
}
```

`change` is `measured`, `zero_baseline` (the before value is 0, so there is
no percentage) or `unavailable`. A comparison ends with a `verdict` member:
its `direction` (`faster`, `slower`, `mixed`, `about_same`,
`not_comparable` or `no_data`), the `text` line, and what `moved`. Like the other outputs, JSON never
contains URLs or local folders; `--include-hosts` adds a last `hosts`
member.

### `scan`

Before you send a HAR to a vendor, a support desk or an AI chat, check what
it would leak. Browsers' "sanitized" exports drop only a few headers;
tokens in URLs, bodies and WebSocket messages stay.

```text
$ harpeek scan support.har
Harpeek — Exposure scan

Not safe to share as it is: 3 credentials and 1 session value.

Severity    Found                 Where           Name           Values  Requests  Example
----------  --------------------  --------------  -------------  ------  --------  ------------------
Credential  Authorization header  request header  Authorization       1  #1, #4    (86 chars)
Credential  Secret field          URL             access_token        1  #7        qt-0…ij (23 chars)
Credential  JSON Web Token        response body   -                   1  #3        eyJh…dA (79 chars)
Session     Cookie                request header  sessionid           1  #1, #4    s3ss…89 (24 chars)

Checked 12 requests: URLs, headers, cookies and 8 text bodies and messages; 3 binary bodies skipped.
Values are never printed: examples show at most the first 4 and last 2 characters of a token, and only the length of passwords and addresses.
```

It looks at URLs, headers, cookies, text bodies and WebSocket messages
for passwords, tokens, API keys, JWTs, well-known key formats (AWS,
GitHub, Stripe, Slack, Google), private keys, session cookies, email
addresses and client IPs. It reports; it never changes the file. The exit
code is 3 when it finds anything worse than low risk, so a script can stop
an upload:

```sh
harpeek scan capture.har --format json > scan.json || echo "Do not share capture.har"
```

### `inspect`

Opens a full-screen inspector in the terminal:

- **Overview:** the headline numbers from `analyze`.
- **Requests:** every request with method, path, status, type, origin,
  sizes and duration. On terminals of 100 columns or more a details pane
  sits beside the list; on narrower ones Enter opens it. The pane shows
  protocol, priority, a timing bar and phases, sizes and compression, cache
  headers, connection reuse, and findings such as slow, oversized,
  uncompressed or repeated requests.
- **Waterfall:** every request as a bar on one time axis, colored by phase,
  with DCL and Load lines for the page. It shares the selection with
  Requests, and Enter opens the selected request there.
- **Issues:** the findings ranked by impact, with how many requests each
  involves and the time or bytes at stake. A panel shows the selected
  finding's confidence, explanation, potential impact and recommendation
  and lists its requests; ←/→
  pick one and Enter opens it in Requests.
- **Exposure:** what the capture would leak if shared, as `harpeek scan`
  reports it: the verdict, then each exposure by severity with where it
  sits and its field name. The panel says what it means and what to do,
  and lists its requests; ←/→ pick one and Enter opens it in Requests.
  The request's details list its exposures too. Values stay masked until
  you press `V`, which shows them on screen ("values shown" in the
  header) until you press it again; they are never written anywhere.

| Key | Action |
| --- | --- |
| Tab / Shift+Tab, 1-5 | Switch views |
| ↑/↓, j/k, Home/End, g/G | Move the selection |
| ←/→, h/l | In Issues and Exposure, pick a request of the selected row |
| / | Filter Requests and Waterfall (or Endpoints and Resources in the compare): words like `js`, `post`, `4xx`, `404`, `failed`, `-png`; Enter keeps it, Esc clears it |
| e | In the compare, save it as Markdown or JSON, or copy the Markdown to the clipboard (Tab switches): edit the suggested `harpeek-compare-<date>-<time>` name (the extension is added), ↑/↓ includes hosts (off each time), Enter saves (never over an existing file), Esc cancels |
| PgUp/PgDn | Page the list, or scroll the details pane while it shows |
| Enter | Show or hide the details pane; in Waterfall, Issues and Exposure, open the request in Requests |
| s / S | Sort Requests and Waterfall: file order, slowest, most transferred, largest, highest status; S reverses |
| V | Show or hide exposed values on screen in Exposure and the details ("values shown" in the header); off at every start |
| H | Show or hide hosts on screen ("hosts shown" in the header); off at every start |
| ? | Show the keys for the current view (any key closes it) |
| Esc / q | Close the details pane on narrow terminals; Esc also clears a filter; otherwise quit |

`inspect` needs an interactive terminal; use `analyze` in scripts and pipes.

### `compare --interactive`

Opens the comparison full screen with the same header and keys, titled
`harpeek COMPARE` with a `before.har -> after.har` line and five tabs:
Overview, Endpoints, Waterfall, Resources and Issues. The Overview shows
the verdict and what moved on top, then the comparison metrics (green
when lower, red when higher) beside the cache mix; on smaller
terminals the sections stack and ↑/↓, PgUp/PgDn and Home/End scroll them.
The other views:

- **Endpoints:** every endpoint (method and redacted path, matched across
  the captures with IDs and queries ignored) with request counts, median
  durations and the change, largest change in total time first. The lines
  below name the selected endpoint's requests on each side and how many
  the median rests on. A change marked `~` comes from fewer than 3 timed
  requests on a side, so it may be noise.
- **Resources:** transfer and decoded size by resource type on both
  sides, then the ten largest resources and how they changed.
- **Waterfall:** the before timeline above the after one on the same time
  axis, so bars compare directly; ↑/↓ scroll both.
- **Issues:** findings marked new, persisting or resolved, with what was at
  stake on each side, and a panel with both descriptions and the
  recommendation.

Like `inspect`, it needs an interactive terminal; plain `compare` is the
text version.

## Cache data

Only Chrome DevTools exports record whether each request used the network.
For other exporters, requests without a cache marker are counted as
unknown rather than guessed. The rules for every metric are in
[`PLAN.md`](PLAN.md#4-metric-semantics).

## Development

```sh
blood check   # type and contract checks
blood lint    # style findings
blood test    # unit and headless UI tests
```

[CI](.github/workflows/ci.yml) runs all three, then builds the binary, on
every push to `main` and on every pull request.

[`PLAN.md`](PLAN.md) holds the product scope, architecture, metric
definitions and roadmap. Commit messages follow
[Conventional Commits](https://www.conventionalcommits.org).

## License

[MIT](LICENSE).
