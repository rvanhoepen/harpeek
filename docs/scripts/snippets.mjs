// Generates the CLI output shown in the docs by running the built binary on
// the synthetic captures in docs/examples/, so no output in the docs is
// typed by hand.
//
//   npm run snippets          rewrite src/snippets/*.txt
//   npm run snippets:check    fail when a snippet no longer matches (CI)
//
// The binary is $HARPEEK, else ../harpeek (`blood build harpeek.main -o
// harpeek` in the repository root).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(docs, 'examples');
const outDir = join(docs, 'src', 'snippets');
const binary = resolve(process.env.HARPEEK ?? join(docs, '..', 'harpeek'));
const check = process.argv.includes('--check');

/** Lines from the one starting with `from` up to (not including) the next starting with `to`. */
function section(from, to) {
	return (text) => {
		const lines = text.split('\n');
		const start = lines.findIndex((l) => l.startsWith(from));
		if (start < 0) throw new Error(`no line starting with "${from}"`);
		const rest = lines.slice(start + 1).findIndex((l) => to !== undefined && l.startsWith(to));
		const end = rest < 0 ? lines.length : start + 1 + rest;
		return `${lines.slice(start, end).join('\n').trimEnd()}\n`;
	};
}

/** The first finding of a text report, with the command's Findings heading left out. */
function firstFinding(text) {
	const lines = text.split('\n');
	const heading = lines.findIndex((l) => l === 'Findings');
	if (heading < 0) throw new Error('no Findings section');
	const start = heading + 2;
	const end = lines.findIndex((l, i) => i > start && l.trim() === '');
	return `${lines.slice(start, end < 0 ? lines.length : end).join('\n').trimEnd()}\n`;
}

/** The first `n` lines. */
function head(n) {
	return (text) => `${text.split('\n').slice(0, n).join('\n').trimEnd()}\n`;
}

/** Lines `from` to the next line that is exactly `close`, dedented by `indent` spaces. */
function block(lines, from, close, indent) {
	const end = lines.findIndex((l, i) => i > from && l === close);
	if (end < 0) throw new Error(`no "${close}" after line ${from + 1}`);
	return lines.slice(from, end + 1).map((l) => l.slice(indent));
}

/** One top-level member of the binary's JSON, as it printed it, inside braces. */
function member(key) {
	return (text) => {
		const lines = text.split('\n');
		const start = lines.findIndex((l) => l.startsWith(`  "${key}": `));
		if (start < 0) throw new Error(`no member "${key}"`);
		const opener = lines[start].trimEnd().slice(-1);
		const close = opener === '{' ? '  }' : opener === '[' ? '  ]' : null;
		const body = close ? block(lines, start, close, 0) : [lines[start].replace(/,$/, '')];
		return `{\n${body.join('\n').replace(/,$/, '')}\n}\n`;
	};
}

/** One metric of a comparison's JSON, as the binary printed it. */
function metric(key) {
	return (text) => {
		const lines = text.split('\n');
		const at = lines.findIndex((l) => l === `      "key": "${key}",`);
		if (at < 0) throw new Error(`no metric "${key}"`);
		const start = lines.lastIndexOf('    {', at);
		return `${block(lines, start, '    },', 4).join('\n').replace(/,$/, '')}\n`;
	};
}

const snippets = [
	{ name: 'help', args: ['--help'], show: 'harpeek --help' },
	{ name: 'analyze', args: ['analyze', 'before.har'] },
	{ name: 'analyze-summary', args: ['analyze', 'before.har'], pick: head(22) },
	{ name: 'analyze-findings', args: ['analyze', 'before.har'], pick: section('Findings') },
	{ name: 'analyze-finding', args: ['analyze', 'before.har'], pick: firstFinding },
	{ name: 'analyze-cache', args: ['analyze', 'before.har'], pick: section('Cache', 'Pages') },
	{ name: 'compare', args: ['compare', 'before.har', 'after.har'] },
	{ name: 'compare-verdict', args: ['compare', 'before.har', 'after.har'], pick: head(5) },
	{ name: 'compare-warm', args: ['compare', 'before.har', 'warm.har'] },
	{ name: 'compare-markdown', args: ['compare', 'before.har', 'after.har', '--format', 'markdown'] },
	{ name: 'compare-json-verdict', args: ['compare', 'before.har', 'after.har', '--format', 'json'], pick: member('verdict'), lang: 'json' },
	{ name: 'compare-json-metric', args: ['compare', 'before.har', 'after.har', '--format', 'json'], pick: metric('median_latency_ms'), lang: 'json' },
	{ name: 'compare-hosts', args: ['compare', 'before.har', 'after.har', '--include-hosts'], pick: section('Hosts') },
	{ name: 'scan-leaky', args: ['scan', 'leaky.har'] },
	{ name: 'scan-clean', args: ['scan', 'after.har'] },
];

if (!existsSync(binary)) {
	console.error(`No harpeek binary at ${binary}. Build it in the repository root with\n  blood build harpeek.main -o harpeek\nor set HARPEEK.`);
	process.exit(2);
}

mkdirSync(outDir, { recursive: true });

const stale = [];
const known = new Set();

for (const s of snippets) {
	const run = spawnSync(binary, s.args, {
		cwd: examples,
		encoding: 'utf8',
		env: { PATH: process.env.PATH ?? '', NO_COLOR: '1', TERM: 'dumb', LANG: 'C.UTF-8' },
	});

	if (run.error) throw run.error;

	const output = s.pick ? s.pick(run.stdout) : run.stdout;
	const shown = s.show ?? `harpeek ${s.args.join(' ')}`;
	// JSON snippets stay valid JSON; text ones start with the command.
	const text = s.lang === 'json' ? output : `$ ${shown}\n${output}${run.status ? `$ echo $?\n${run.status}\n` : ''}`;
	const file = join(outDir, `${s.name}.txt`);

	known.add(`${s.name}.txt`);

	if (check) {
		if (!existsSync(file) || readFileSync(file, 'utf8') !== text) stale.push(s.name);
	} else {
		writeFileSync(file, text);
	}
}

const orphans = readdirSync(outDir).filter((f) => f.endsWith('.txt') && !known.has(f));

if (check) {
	if (stale.length || orphans.length) {
		for (const name of stale) console.error(`stale: src/snippets/${name}.txt`);
		for (const f of orphans) console.error(`not generated: src/snippets/${f}`);
		console.error('Run `npm run snippets` with a fresh build and commit the result.');
		process.exit(1);
	}
	console.log(`${snippets.length} snippets match the binary`);
} else {
	for (const f of orphans) console.warn(`not generated, remove it: src/snippets/${f}`);
	console.log(`wrote ${snippets.length} snippets to src/snippets/`);
}
