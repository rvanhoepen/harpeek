## Harpeek docs

- Examples come only from the synthetic captures in `examples/`
  (`scripts/make-examples.mjs`). Never copy anything from a real capture,
  including timings, entry numbers or names, into the docs.
- CLI output is generated: add a snippet to `scripts/snippets.mjs`, run
  `npm run snippets` with a fresh `../harpeek` build, and show it with
  `<Output name="…" />`. Never paste output by hand.
- Screenshots are generated too: add a scene to `scripts/screens.mjs` and
  run `npm run screens` (needs tmux). Never add a screenshot of a real
  capture. The demo (`public/demo.svg` and `demo.gif`) is recorded the
  same way: edit the script in `scripts/demo.mjs` and run `npm run demo`
  (the GIF also needs Chrome and ImageMagick).
- Every page also ships as Markdown (`integrations/markdown-pages.mjs`).
  New pages go in the `sidebar` constant in `astro.config.mjs`, which
  feeds both the navigation and `llms.txt`.
- Run `npm run snippets:check`, `npm run screens:check`,
  `npm run demo:check`, `npm run check`
  and `npm run build` after edits.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
