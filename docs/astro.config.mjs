// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';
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
			logo: { src: './src/assets/harpeek-mark.svg', alt: 'Harpeek' },
			favicon: '/favicon.svg',
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/rvanhoepen/harpeek' }],
			customCss: ['./src/styles/brand.css'],
			components: {
				Head: './src/components/Head.astro',
				Footer: './src/components/Footer.astro',
				SocialIcons: './src/components/SocialIcons.astro',
			},
			lastUpdated: false,
			plugins: [starlightLinksValidator()],
			sidebar,
		}),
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
