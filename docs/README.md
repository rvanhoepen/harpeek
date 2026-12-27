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

CI (`.github/workflows/docs.yml`) fails when a snippet no longer matches
(`npm run snippets:check`), then runs `astro check` and the build, which
validates every internal link.

## Deploying

`npm run build` writes `dist/`; `npx wrangler deploy` uploads it as the
`harpeek-docs` Worker's static assets (`wrangler.jsonc`).
