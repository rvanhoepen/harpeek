# Contributing to Harpeek

Thanks for helping. Harpeek is a local CLI for HAR files, written in
[Blood](https://github.com/anomalyco/blood). Bug reports, ideas, fixes and
docs improvements are all welcome.

## Never share a real HAR file

HAR files hold URLs with tokens, cookies, headers and response bodies. Don't
attach one to an issue or pull request, and don't paste one into a comment,
even one a browser calls "sanitized".

To show a problem, describe the capture instead: the browser or tool that
exported it, the number of requests, the commands you ran, and Harpeek's
output, which names requests by number and never prints URLs. If you need
a file to reproduce something, build a small synthetic one, like the
captures in [`docs/examples/`](docs/examples). Run
[`harpeek scan`](https://harpeek.dev/guides/scanning/) on anything before
you share it.

If you find a way Harpeek leaks what it promises to hide (a URL, header,
cookie, body or scanned value in its output), or another security problem,
report it privately with GitHub's
[Report a vulnerability](https://github.com/rvanhoepen/harpeek/security/advisories/new)
form instead of opening an issue.

## Before you start

For anything bigger than a small fix, open an issue first and describe what
you'd like to change. [`PLAN.md`](PLAN.md) defines the product, the
architecture and exactly how every metric is computed, so a change to a
metric's meaning starts there.

## Set up

You need the Blood compiler and Clang 16 or newer. The compiler version is
pinned in `package.blood`; `blood` switches to it and offers to download it.

```sh
git clone https://github.com/rvanhoepen/harpeek.git
cd harpeek
blood pkg fetch
blood build harpeek.main -o harpeek
./harpeek analyze docs/examples/before.har
```

Run `blood guide` for the language, and `blood guide std` for the standard
library.

## Check your change

```sh
blood check   # types, ownership and effects
blood lint    # style
blood test    # unit and headless UI tests
```

CI runs all three on every pull request. Fix what they report rather than
suppressing it.

If you change the CLI's output or the docs, also run the docs checks
(Node from `docs/.nvmrc`; the screenshots need tmux):

```sh
blood build harpeek.main -o harpeek
cd docs
npm ci
npm run snippets:check   # CLI output in the docs matches the binary
npm run screens:check    # so do the screenshots
npm run check
npm run build
```

When output changes on purpose, regenerate with `npm run snippets` and
`npm run screens`. Never type CLI output into the docs by hand; see
[`docs/README.md`](docs/README.md).

## Rules that keep Harpeek private

Every change has to keep these:

- Output never includes URLs, query strings, headers, cookies, page titles,
  request or response bodies, or full local paths. Requests are named by
  their entry number (`#12`) and files by their base name.
- Hosts appear only when the user asks (`--include-hosts`, the export
  dialog's Hosts option, or `H` in the inspector).
- `scan` names what it finds and where, never the value. Values show only
  on screen in the inspector, after `V`.
- Harpeek makes no network requests and starts no other programs. The
  package's `caps` in `package.blood` enforce this; don't widen them.
- Tests and docs use synthetic data only. Build secret-shaped test values
  (API keys, tokens) at runtime from pieces, never as one literal.

Default `analyze` output (text, Markdown and JSON) is meant to stay stable:
say so in the pull request when you change it on purpose.

## Commits and pull requests

Commit messages and pull request titles follow
[Conventional Commits](https://www.conventionalcommits.org), with the
subject in lowercase:

```text
feat: add a waterfall diff to the compare
fix(inspect): keep the selection after a resize
docs: explain the cache mix warning
feat!: rename --slow-ms to --slow
```

Pull requests are squash-merged, and the title becomes the commit, so a
check enforces its format. Releases are built from these titles: `feat` is
a minor release, `fix` a patch, and `!` or a `BREAKING CHANGE:` note in the
description a major one.

In the pull request, say what changed and why, and how you checked it.
Update `PLAN.md` and the docs in the same pull request when behavior or a
metric changes. CodeRabbit reviews each pull request automatically; a
maintainer has the final say.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
