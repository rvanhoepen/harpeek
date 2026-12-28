---
name: harpeek
description: Analyze, compare and scan HAR files (browser network captures) with the harpeek CLI instead of reading them. Use when the user has a .har file or asks why a page is slow, what changed between a before and after capture, whether a change made a page faster, or whether a HAR is safe to share, attach or commit.
---

# Harpeek

Harpeek is a local command-line tool for HAR files. A HAR of one page load
often runs to several megabytes, because it embeds the responses, and it
holds tokens, cookies and personal data. Let Harpeek read it on the user's
machine and work from its report, which is a few kilobytes, names requests
by number and never includes URLs, headers or bodies.

## Rules

- **Don't read a HAR file into context**, with a file tool, `cat`, `jq` or
  anything else. Run Harpeek on it. If you need a detail Harpeek doesn't
  report, ask the user before looking inside the file.
- **Scan before a HAR leaves the machine.** Before attaching, uploading,
  committing or pasting a HAR anywhere, run `harpeek scan` and tell the
  user what it found. Never repeat the values themselves.
- **Don't run the interactive commands.** `harpeek inspect` and
  `harpeek compare --interactive` take over the terminal. Suggest them to
  the user instead.
- **Don't claim cause.** A comparison reports what changed between two
  captures, not why. With one capture per side, a real change and ordinary
  noise look alike; say so, as the verdict does.

## Setup

Check that it is installed with `harpeek --version`. If it isn't, ask the
user before installing; on Linux x86-64 or a Mac with Apple silicon:

```sh
curl -fsSL https://harpeek.dev/install.sh | sh   # or: brew install rvanhoepen/tap/harpeek
```

## Commands

Use `--format json` and parse the result:

```sh
harpeek analyze page.har --format json                 # one capture: findings and numbers
harpeek compare before.har after.har --format json     # two captures: verdict, metrics, finding changes
harpeek scan page.har --format json                    # what sharing the capture would leak
gunzip -c page.har.gz | harpeek analyze - --format json   # `-` in place of a file reads stdin
```

Options: `--slow-ms <ms>` (default 500) and `--oversized-kib <KiB>`
(default 512) set the thresholds for `analyze`. `--ignore-origin` matches
endpoints by method and path only, to compare localhost with staging.
`--include-hosts` adds per-host totals; leave it off unless the user wants
hosts, since they can be private. `--format markdown` gives a report for a
pull request.

Exit codes: 0 done, 1 unreadable file or HAR, 2 invalid usage, 3 `scan`
found a credential, session value or personal data (the report is still
written).

## Reading the analysis

`findings` is ordered by impact, then by time and bytes at stake. Each has:

- `id`: stable, such as `api_waterfall-7381f96d`. The same problem on the
  same page keeps its ID across captures, so use it to refer to a finding
  or follow it between runs.
- `kind`, `impact` (`high`, `medium`, `low`) and `confidence` (`high`,
  `medium`, `low`).
- `title`, `description`, `explanation` (what it rests on), `potential`
  and `recommendation`: plain sentences you can quote.
- `estimated_saving_ms` / `estimated_saving_bytes`: an estimate, or null.
- `requests`: entry numbers (1 is the first entry in the file), the first
  being the one to look at.

Also useful: `requests` (totals, failed, slow), `latency_ms`,
`transfer`, `cache.recorded` (false for exports other than Chrome's, so
cache findings are unavailable) and `pages` (load timings).

When you report findings, lead with high impact, give the confidence and
the estimate as Harpeek words them, and point at request numbers. Say
"potential" where Harpeek does; a medium-confidence finding is a lead, not
a fact.

## Reading a comparison

1. Check `warnings` first. `cache_mix_differs` means the two captures used
   the browser cache differently, so timings aren't comparable; ask for
   new captures with the same cache state rather than drawing conclusions.
2. `verdict.direction` is `faster`, `slower`, `mixed`, `about_same`,
   `not_comparable` or `no_data`, and `verdict.text` is the sentence to
   quote. `verdict.moved` lists the requests that moved most.
3. `findings` pairs findings across captures: `status` is `new`,
   `persisting` or `resolved`, with a `before` and `after` side.
4. `metrics` has every number with `before`, `after`, `delta` and
   `change_percent`.

For a trustworthy answer, captures should be made the same way (same
browser, cache state, throttling and page). Point the user to
https://harpeek.dev/start/capturing/ if they aren't.

## Reading a scan

`exposed` is true when anything worse than low risk was found; `verdict`
is the sentence to quote. Each of `exposures` has a `severity`
(`credential`, `session`, `personal`, `low`), a `kind`, a `location`, a
`name` (the header, cookie or field, or null), counts, `requests` and a
masked `preview`. Report kinds, names and request numbers, never values.
If the user still needs to share the capture, suggest re-exporting it
without the sensitive requests, or removing them, then scanning again.

## More

- Findings and how they are rated: https://harpeek.dev/reference/findings/
- JSON reference: https://harpeek.dev/reference/json/
- All docs as Markdown: https://harpeek.dev/llms.txt
