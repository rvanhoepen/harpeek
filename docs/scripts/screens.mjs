// Screenshots of the inspector and the interactive compare, as SVG text.
// Each scene runs the built binary on docs/examples/ in a private tmux
// server of a fixed size, presses keys, captures the screen with its
// colors and writes src/assets/screens/<name>.svg. Text in an SVG stays
// sharp, is searchable, and is checked like the snippets:
//
//   npm run screens          rewrite src/assets/screens/*.svg
//   npm run screens:check    fail when a screen no longer matches (CI)
//
// Needs tmux. The binary is $HARPEEK, else ../harpeek.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, shoot, svg } from './terminal.mjs';

const docs = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(docs, 'examples');
const outDir = join(docs, 'src', 'assets', 'screens');
const binary = resolve(process.env.HARPEEK ?? join(docs, '..', 'harpeek'));
const check = process.argv.includes('--check');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

/**
 * name: output file; args: harpeek's arguments; keys: tmux key names sent
 * one at a time; expect: text the final screen must show.
 */
const scenes = [
	{ name: 'inspect-overview', args: ['inspect', 'before.har'], keys: [], expect: 'Decoded size by type' },
	{ name: 'inspect-requests', args: ['inspect', 'before.har'], keys: ['2'], expect: 'Request #1' },
	{ name: 'inspect-waterfall', args: ['inspect', 'before.har'], keys: ['3'], expect: 'DCL' },
	{ name: 'inspect-issues', args: ['inspect', 'before.har'], keys: ['4'], expect: 'Recommendation:' },
	{ name: 'inspect-exposure', args: ['inspect', 'leaky.har'], keys: ['5'], expect: 'Not safe to share' },
	{ name: 'compare-overview', args: ['compare', 'before.har', 'after.har', '--interactive'], keys: [], expect: 'Verdict: Faster' },
	{ name: 'compare-endpoints', args: ['compare', 'before.har', 'after.har', '--interactive'], keys: ['2'], expect: '/api/cart' },
	{ name: 'compare-issues', args: ['compare', 'before.har', 'after.har', '--interactive'], keys: ['5'], expect: 'Resolved' },
];

// Main -----------------------------------------------------------------------

if (!existsSync(binary)) {
	console.error(`No harpeek binary at ${binary}. Build it in the repository root with\n  blood build harpeek.main -o harpeek\nor set HARPEEK.`);
	process.exit(2);
}

if (spawnSync('tmux', ['-V']).error) {
	console.error('tmux is needed to take the screenshots.');
	process.exit(2);
}

mkdirSync(outDir, { recursive: true });

const stale = [];
const chosen = scenes.filter((s) => only.length === 0 || only.includes(s.name));

for (const scene of chosen) {
	const title = `harpeek ${scene.args.join(' ')}${scene.keys.length ? ` (keys: ${scene.keys.join(' ')})` : ''}`;
	const image = svg(parse(shoot(scene, binary, examples)), title);
	const file = join(outDir, `${scene.name}.svg`);

	if (check) {
		if (!existsSync(file) || readFileSync(file, 'utf8') !== image) stale.push(scene.name);
	} else {
		writeFileSync(file, image);
		console.log(`wrote src/assets/screens/${scene.name}.svg`);
	}
}

const known = new Set(scenes.map((s) => `${s.name}.svg`));
const orphans = readdirSync(outDir).filter((f) => f.endsWith('.svg') && !known.has(f));

if (check) {
	if (stale.length || orphans.length) {
		for (const name of stale) console.error(`stale: src/assets/screens/${name}.svg`);
		for (const f of orphans) console.error(`not generated: src/assets/screens/${f}`);
		console.error('Run `npm run screens` with a fresh build and commit the result.');
		process.exit(1);
	}
	console.log(`${chosen.length} screens match the binary`);
} else {
	for (const f of orphans) console.warn(`not generated, remove it: src/assets/screens/${f}`);
}
