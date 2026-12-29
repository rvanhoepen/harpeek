[![BloodPkg](https://bloodpkg.org/badge/rvanhoepen/harpeek.svg)](https://bloodpkg.org/pkg/rvanhoepen/harpeek/)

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

<p align="center">
  <a href="https://harpeek.dev"><strong>Documentation</strong></a> ·
  <a href="https://harpeek.dev/start/getting-started/">Getting started</a> ·
  <a href="https://harpeek.dev/reference/commands/">Commands</a>
</p>

Harpeek is a fast, local command-line tool for HAR captures (the network
exports from browser DevTools):

- **[Analyze](https://harpeek.dev/guides/analyzing/)** one capture:
  latency, failures, transfer sizes, cache use, page timing, and findings
  ranked by impact, such as slow, oversized, uncompressed or repeated
  requests.
- **[Compare](https://harpeek.dev/guides/comparing/)** two captures, with a
  verdict built only from numbers that are fair to compare, and a warning
  when different cache use makes them unfair.
- **[Scan](https://harpeek.dev/guides/scanning/)** a capture for what it
  would leak if you shared it: tokens, session cookies, API keys and
  personal data, named with their values masked.
- **[Inspect](https://harpeek.dev/guides/inspector/)** it full screen in
  the terminal: requests, a waterfall, findings and exposures, down to a
  single request.

Reports come as text, [Markdown for pull requests, or JSON for
scripts](https://harpeek.dev/guides/reports/). Captures can be piped in on
stdin.

Coding agents can run it too, instead of reading a multi-megabyte HAR
full of secrets: the [Harpeek skill](skills/harpeek/SKILL.md) tells them
how ([setup](https://harpeek.dev/guides/agents/)).

<p align="center">
  <img src="docs/public/demo.svg" alt="Demo: harpeek analyze, inspect, compare and scan on the example captures">
</p>

It is written in [Blood](https://github.com/anomalyco/blood) and is young:
expect changes between 0.x releases (see the [changelog](CHANGELOG.md)).

## Private by default

HAR files often contain URLs with tokens, cookies, headers and response
bodies. Harpeek runs entirely on your machine and never uploads anything.
Its reports identify requests by entry number (`#12`) and never include
URLs, headers, cookies, page titles or bodies; hosts appear only when you
ask. The inspector shows redacted paths (`/api/users/:id/orders`), and
`harpeek scan` names what it finds and masks the values (at most the
first 4 and last 2 characters of a long token). Details are in
[Privacy](https://harpeek.dev/privacy/).

## Install

On a Mac with Apple silicon or on Linux on x86-64, the
[install script](docs/public/install.sh) picks your build, checks it and
puts it in `~/.local/bin`:

```sh
curl -fsSL https://harpeek.dev/install.sh | sh
```

With [Homebrew](https://brew.sh):

```sh
brew install rvanhoepen/tap/harpeek
```

or with [mise](https://mise.jdx.dev):

```sh
mise use -g github:rvanhoepen/harpeek
```

Or download it: each [release](https://github.com/rvanhoepen/harpeek/releases) has a
binary for Linux on x86-64 (glibc 2.34 or newer) and for Macs with Apple
silicon (macOS 14.4 or newer), with checksums and a build provenance attestation. On Linux:

```sh
curl -LO https://github.com/rvanhoepen/harpeek/releases/latest/download/harpeek-linux-x86_64.tar.gz
curl -LO https://github.com/rvanhoepen/harpeek/releases/latest/download/SHA256SUMS
grep linux SHA256SUMS | sha256sum -c
tar -xzf harpeek-linux-x86_64.tar.gz
mkdir -p ~/.local/bin && install harpeek-linux-x86_64/harpeek ~/.local/bin/
```

[Getting started](https://harpeek.dev/start/getting-started/#download)
has the macOS steps and how to verify the attestation. On other systems,
build from source.
Harpeek builds with the Blood compiler and Clang 16 or newer.
The compiler version is pinned in `package.blood`; `blood` switches to it
automatically and offers to download it if needed:

```sh
git clone https://github.com/rvanhoepen/harpeek.git
cd harpeek
blood pkg fetch
blood build harpeek.main -o harpeek
```

See the [Blood repository](https://github.com/anomalyco/blood) for
installing the compiler.

## Quick start

Four synthetic captures of a small shop's front page are in
[`docs/examples/`](docs/examples), and on the website:

```sh
for f in before after warm leaky; do curl -fsSLO "https://harpeek.dev/examples/$f.har"; done

harpeek analyze before.har
harpeek compare before.har after.har
harpeek scan leaky.har
harpeek inspect before.har
```

With no arguments in a terminal, `harpeek` opens a launcher that lists the
`.har` files in the current folder. Every command and option is in the
[command reference](https://harpeek.dev/reference/commands/), and the
inspector's keys are in [Keys](https://harpeek.dev/reference/keys/).

Compare captures taken with the same cache state, or the verdict will say
they aren't comparable: see [Capturing comparable
HARs](https://harpeek.dev/start/capturing/). Only Chrome DevTools exports
record whether each request used the network; how every number is
computed is in [Metrics](https://harpeek.dev/reference/metrics/).

## Development

```sh
blood check   # type and contract checks
blood lint    # style findings
blood test    # unit and headless UI tests
```

[CI](.github/workflows/ci.yml) runs all three, then builds the binary, on
every push to `main` and on every pull request.

The documentation site lives in [`docs/`](docs) (Astro and Starlight);
its examples, CLI output and screenshots are generated from the binary.
[`PLAN.md`](PLAN.md) holds the product scope, architecture, metric
definitions and roadmap. See [`CONTRIBUTING.md`](CONTRIBUTING.md) before
opening a pull request: it covers the checks, the privacy rules every
change keeps, and the Conventional Commits titles that releases are built
from.

## License

[MIT](LICENSE).
