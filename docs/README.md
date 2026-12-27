# Harpeek docs

The documentation site, built with [Astro](https://astro.build) and
[Starlight](https://starlight.astro.build) and served as static files
from Cloudflare Workers. Pages are in `src/content/docs/`.

```sh
nvm use            # Node from .nvmrc
npm ci
npm run dev        # http://localhost:4321
```

## Examples and snippets

Every example comes from the synthetic captures in `examples/`, written
by `scripts/make-examples.mjs` (`npm run examples`). Real captures never
enter the repository.

CLI output is never typed by hand. `scripts/snippets.mjs` runs the
binary on `examples/` and writes `src/snippets/*.txt`, which pages show
with `<Output name="…" />`. After a change to the CLI, rebuild the binary
in the repository root and regenerate:

```sh
(cd .. && blood build harpeek.main -o harpeek)
npm run snippets
```

Screenshots work the same way. `scripts/screens.mjs` runs the inspector
and the interactive compare on `examples/` in a private tmux server
(120×34, its own socket, no user config), presses keys, captures each
screen with its colors and writes `src/assets/screens/*.svg` as text:

```sh
npm run screens                    # all of them
npm run screens inspect-requests   # one scene
```

CI (`.github/workflows/docs.yml`) fails when a snippet or a screenshot no
longer matches (`npm run snippets:check`, `npm run screens:check`), then
runs `astro check` and the build, which validates every internal link.

## Markdown for agents

After the build, `integrations/markdown-pages.mjs` converts every rendered
page to Markdown, so the generated output and screenshots are included:
`/<page>.md` (`/index.md` for the landing page), `/llms.txt` (an index,
see https://llmstxt.org) and `/llms-full.txt` (every page in sidebar
order). Each HTML page links its Markdown version from `<head>`.

## Deploying

The site is https://harpeek.dev. `npm run build` writes `dist/`;
`npx wrangler deploy` uploads it as the `harpeek-docs` Worker's static
assets on the harpeek.dev custom domain (`wrangler.jsonc`). CI deploys
every push to `main` that passes the checks, using the repository secrets
`CLOUDFLARE_API_TOKEN` (an "Edit Cloudflare Workers" token) and
`CLOUDFLARE_ACCOUNT_ID`. To deploy by hand: `npx wrangler login`, then
`npm run build && npx wrangler deploy`.
