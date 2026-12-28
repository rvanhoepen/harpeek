// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
import exampleCaptures from './integrations/example-captures.mjs';
import markdownPages from './integrations/markdown-pages.mjs';

import { readFileSync } from 'node:fs';

const site = 'https://harpeek.dev';

// The released version, shown in the header. release-please writes the
// manifest only when a release is merged, so unreleased work on main never
// shows up here.
const manifest = JSON.parse(readFileSync(new URL('../.release-please-manifest.json', import.meta.url), 'utf8'));
const version = manifest['.'];
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`unexpected version in .release-please-manifest.json: ${version}`);
const title = 'Harpeek';
const description = 'A fast, local CLI for HAR files: analyze, compare and scan browser network captures.';

const sidebar = [
	{
		label: 'Start here',
		items: [
			{ label: 'Getting started', slug: 'start/getting-started' },
			{ label: 'Capturing comparable HARs', slug: 'start/capturing' },
		],
	},
	{
		label: 'Guides',
		items: [
			{ label: 'Analyzing a capture', slug: 'guides/analyzing' },
			{ label: 'Comparing captures', slug: 'guides/comparing' },
			{ label: 'Scanning before you share', slug: 'guides/scanning' },
			{ label: 'The inspector', slug: 'guides/inspector' },
			{ label: 'Interactive compare', slug: 'guides/interactive-compare' },
			{ label: 'Reports for PRs and CI', slug: 'guides/reports' },
			{ label: 'Using with coding agents', slug: 'guides/agents' },
		],
	},
	{
		label: 'Reference',
		items: [
			{ label: 'Commands and options', slug: 'reference/commands' },
			{ label: 'Keys', slug: 'reference/keys' },
			{ label: 'Metrics', slug: 'reference/metrics' },
			{ label: 'Findings', slug: 'reference/findings' },
			{ label: 'JSON output', slug: 'reference/json' },
		],
	},
	{
		label: 'About',
		items: [
			{ label: 'Privacy', slug: 'privacy' },
			{ label: 'Limitations and FAQ', slug: 'faq' },
			{ label: 'Changelog', link: 'https://github.com/rvanhoepen/harpeek/releases', attrs: { rel: 'noopener' } },
		],
	},
];

// A static site: no adapter, no on-demand rendering, no analytics or
// third-party scripts. Cloudflare serves dist/ (see wrangler.jsonc).
export default defineConfig({
	site,
	vite: { define: { __HARPEEK_VERSION__: JSON.stringify(version) } },
	integrations: [
		starlight({
			title,
			description,
			// The site name follows the mark, so the mark itself is decorative.
			logo: { src: './src/assets/harpeek-mark.svg', alt: '' },
			favicon: '/favicon.svg',
			// public/og.png, from `npm run og` (scripts/og-image.mjs).
			head: [
				{ tag: 'meta', attrs: { property: 'og:image', content: `${site}/og.png` } },
				{ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
				{ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
				{
					tag: 'meta',
					attrs: { property: 'og:image:alt', content: 'Harpeek: see what your HAR files say, and whether your change helped.' },
				},
				{ tag: 'meta', attrs: { name: 'twitter:image', content: `${site}/og.png` } },
			],
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/rvanhoepen/harpeek' }],
			customCss: ['./src/styles/brand.css'],
			components: {
				Head: './src/components/Head.astro',
				Hero: './src/components/Hero.astro',
				Footer: './src/components/Footer.astro',
				SocialIcons: './src/components/SocialIcons.astro',
			},
			lastUpdated: false,
			// llms.txt and llms-full.txt are written after the build
			// (integrations/markdown-pages.mjs), and the example captures are copied
			// in (integrations/example-captures.mjs), so the validator can't see them.
			plugins: [starlightLinksValidator({ exclude: ['/llms.txt', '/llms-full.txt', '/examples/*.har'] })],
			sidebar,
		}),
		exampleCaptures(),
		markdownPages({
			site,
			sidebar,
			title,
			description,
			details:
				'Harpeek runs on your machine and reads HAR files (browser network exports). Every example comes from synthetic captures; reports name requests by entry number and never print URLs, headers or bodies.',
		}),
	],
});
