// Markdown versions of the docs for agents and other tools, written after
// the build from the rendered pages, so generated snippets and screenshots
// are in them:
//
// - /<page>.md for every page (/index.md for the landing page)
// - /llms.txt: what Harpeek is and where each page is (https://llmstxt.org)
// - /llms-full.txt: every page in one file, in sidebar order
//
// Each HTML page links its Markdown version (src/components/Head.astro).

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { matches, select, selectAll } from 'hast-util-select';
import rehypeParse from 'rehype-parse';
import rehypeRemark from 'rehype-remark';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';
import { remove } from 'unist-util-remove';

/** The Markdown URL of a page slug ("" is the landing page). */
export function markdownPath(slug) {
	return slug === '' ? '/index.md' : `/${slug.replace(/\/$/, '')}.md`;
}

/** Slugs in sidebar order. */
function sidebarSlugs(items) {
	return items.flatMap((item) => (item.items ? sidebarSlugs(item.items) : item.slug !== undefined ? [item.slug] : []));
}

/** Labels and slugs per sidebar group, for llms.txt. */
function sidebarGroups(items) {
	return items.filter((g) => g.items).map((g) => ({ label: g.label, pages: g.items.filter((i) => i.slug !== undefined) }));
}

const toMarkdown = unified()
	.use(rehypeParse, { fragment: true })
	.use(() => (tree) => {
		// Heading anchor links and their "Section titled" labels.
		remove(tree, (node) => matches('.sl-anchor-link, .sr-only, .copy, script, style', node));

		// Expressive Code: keep the code with its language, drop the frame.
		for (const block of selectAll('.expressive-code', tree)) {
			const pre = select('pre', block);
			const code = select('code', block);
			if (pre && code) {
				const lang = pre.properties.dataLanguage;
				code.properties.className = lang && lang !== 'plaintext' && lang !== 'text' ? [`language-${lang}`] : [];
				block.tagName = 'div';
				block.properties = {};
				block.children = [pre];
			}
		}

		// The landing page's feature tabs: a list of features with their
		// screenshots, since there is nothing to click.
		for (const tabs of selectAll('feature-tabs', tree)) {
			const cards = selectAll('[role="tab"]', tabs);
			const panels = selectAll('[role="tabpanel"]', tabs);
			tabs.tagName = 'ul';
			tabs.properties = {};
			tabs.children = cards.map((card, i) => {
				const title = select('.title', card);
				const text = select('.text', card);
				return {
					type: 'element',
					tagName: 'li',
					properties: {},
					children: [
						{ type: 'element', tagName: 'p', properties: {}, children: [{ type: 'element', tagName: 'strong', properties: {}, children: title ? title.children : [] }, { type: 'text', value: ': ' }, ...(text ? text.children : [])] },
						...(panels[i] ? panels[i].children : []),
					],
				};
			});
		}
		// Starlight tabs: each panel in turn, under its tab's label.
		for (const tabs of selectAll('starlight-tabs', tree)) {
			const labels = selectAll('[role="tab"]', tabs).map((tab) => textOf(tab).trim());
			const panels = selectAll('[role="tabpanel"]', tabs);
			tabs.tagName = 'div';
			tabs.properties = {};
			tabs.children = panels.flatMap((panel, i) => [
				{ type: 'element', tagName: 'p', properties: {}, children: [{ type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: `${labels[i] ?? `Option ${i + 1}`}:` }] }] },
				...panel.children,
			]);
		}

		// Asides: a quoted note that starts with its kind and title.
		for (const aside of selectAll('aside.starlight-aside', tree)) {
			const kind = String(aside.properties.className.find((c) => String(c).startsWith('starlight-aside--'))).slice('starlight-aside--'.length);
			const title = textOf(select('.starlight-aside__title', aside)).trim();
			const content = select('.starlight-aside__content', aside)?.children ?? [];
			const label = kind.charAt(0).toUpperCase() + kind.slice(1);
			const heading = title && title.toLowerCase() !== kind ? `${label}: ${title}.` : `${label}:`;
			const first = content.find((n) => n.type === 'element' && n.tagName === 'p');
			if (first) first.children.unshift({ type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: heading }] }, { type: 'text', value: ' ' });
			aside.tagName = 'blockquote';
			aside.properties = {};
			aside.children = first ? content : [{ type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: heading }] }, ...content];
		}

		// Links between pages go to their Markdown versions.
		for (const link of selectAll('a[href^="/"]', tree)) {
			const [path, hash] = String(link.properties.href).split('#');
			if (path.startsWith('/_astro/') || /\.[a-z]+$/.test(path)) continue;
			link.properties.href = markdownPath(path.replace(/^\//, '')) + (hash ? `#${hash}` : '');
		}
		remove(tree, ({ type }) => type === 'comment');
	})
	.use(rehypeRemark)
	.use(remarkGfm)
	.use(remarkStringify, { bullet: '-', fences: true, rule: '-' });

const parseDocument = unified().use(rehypeParse);

function attribute(tree, selector, name) {
	return select(selector, tree)?.properties?.[name];
}

function textOf(node) {
	if (!node) return '';
	if (node.type === 'text') return node.value;
	return (node.children ?? []).map(textOf).join('');
}

/** One built page as Markdown: title, description, then the content. */
function pageMarkdown(html) {
	const doc = parseDocument.parse(html);
	const title = textOf(select('h1', doc)).trim();
	const description = attribute(doc, 'meta[name="description"]', 'content') ?? '';
	const tagline = textOf(select('.hero .tagline', doc)).trim();
	const content = select('.sl-markdown-content', doc);
	const body = content ? String(toMarkdown.stringify(toMarkdown.runSync({ type: 'root', children: content.children }))) : '';
	const intro = tagline || description;
	return `# ${title}\n\n${intro ? `> ${intro}\n\n` : ''}${body.trim()}\n`;
}

/**
 * @param {{ site: string, sidebar: any[], title: string, description: string, details?: string }} options
 */
export default function markdownPages(options) {
	return {
		name: 'harpeek-markdown-pages',
		hooks: {
			'astro:build:done': ({ dir, logger }) => {
				const root = fileURLToPath(dir);
				const slugs = ['', ...sidebarSlugs(options.sidebar)];
				const pages = new Map();

				for (const slug of slugs) {
					const html = readFileSync(join(root, slug, 'index.html'), 'utf8');
					const markdown = pageMarkdown(html);
					pages.set(slug, markdown);
					writeFileSync(join(root, markdownPath(slug).slice(1)), markdown);
				}

				// llms.txt is often fetched on its own, so its links are absolute.
				const url = (path) => new URL(path, options.site).href;
				const index = [
					`# ${options.title}`,
					'',
					`> ${options.description}`,
					'',
					...(options.details ? [options.details, ''] : []),
					`- [Overview](${url(markdownPath(''))}): what Harpeek does, in short`,
					`- [Everything in one file](${url('/llms-full.txt')}): every page below, in this order`,
					'',
					...sidebarGroups(options.sidebar).flatMap((group) => [
						`## ${group.label}`,
						'',
						...group.pages.map((p) => {
							const description = pages.get(p.slug)?.match(/^> (.*)$/m)?.[1];
							return `- [${p.label}](${url(markdownPath(p.slug))})${description ? `: ${description}` : ''}`;
						}),
						'',
					]),
				].join('\n');

				writeFileSync(join(root, 'llms.txt'), index);
				writeFileSync(join(root, 'llms-full.txt'), slugs.map((s) => pages.get(s)).join('\n---\n\n'));
				logger.info(`wrote ${pages.size} Markdown pages, llms.txt and llms-full.txt`);
			},
		},
	};
}
