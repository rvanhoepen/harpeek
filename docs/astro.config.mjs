// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

// A static site: no adapter, no on-demand rendering, no analytics or
// third-party scripts. Cloudflare serves dist/ (see wrangler.jsonc).
export default defineConfig({
	integrations: [
		starlight({
			title: 'Harpeek',
			description: 'A fast, local CLI for HAR files: analyze, compare and scan browser network captures.',
			logo: { src: './src/assets/harpeek-mark.svg', alt: 'Harpeek' },
			favicon: '/favicon.svg',
			social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/rvanhoepen/harpeek' }],
			editLink: { baseUrl: 'https://github.com/rvanhoepen/harpeek/edit/main/docs/' },
			customCss: ['./src/styles/brand.css'],
			lastUpdated: false,
			plugins: [starlightLinksValidator()],
			sidebar: [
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
			],
		}),
	],
});
