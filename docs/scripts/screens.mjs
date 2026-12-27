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

const docs = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(docs, 'examples');
const outDir = join(docs, 'src', 'assets', 'screens');
const binary = resolve(process.env.HARPEEK ?? join(docs, '..', 'harpeek'));
const check = process.argv.includes('--check');
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));

const COLS = 120;
const ROWS = 34;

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

// A private tmux server with no user config, so nothing of yours is touched
// and nothing of your setup leaks in.
const SOCKET = `harpeek-docs-${process.pid}`;

function tmux(...args) {
	const run = spawnSync('tmux', ['-L', SOCKET, '-f', '/dev/null', ...args], { encoding: 'utf8' });
	if (run.error) throw run.error;
	return run;
}

function sleep(ms) {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function capture() {
	return tmux('capture-pane', '-p', '-e', '-N', '-t', 'shot').stdout;
}

/** Waits until the screen shows `text` and stops changing. */
function settle(text) {
	let last = '';
	for (let i = 0; i < 100; i++) {
		sleep(100);
		const now = capture();
		if (now === last && now.includes(text)) return now;
		last = now;
	}
	throw new Error(`screen never showed "${text}"`);
}

function shoot(scene) {
	const command = [
		'env', '-u', 'NO_COLOR', '-u', 'TMUX_PANE',
		'TERM=xterm-256color', 'COLORTERM=truecolor', 'LANG=C.UTF-8',
		binary, ...scene.args,
	];

	tmux('kill-server');
	const started = tmux('new-session', '-d', '-s', 'shot', '-x', String(COLS), '-y', String(ROWS), '-c', examples, ...command);
	if (started.status !== 0) throw new Error(`tmux: ${started.stderr}`);
	tmux('set-option', '-t', 'shot', 'status', 'off');

	try {
		settle('harpeek');
		for (const key of scene.keys) {
			tmux('send-keys', '-t', 'shot', key);
			sleep(150);
		}
		return settle(scene.expect);
	} finally {
		tmux('kill-server');
	}
}

// ANSI to cells --------------------------------------------------------------

const PALETTE = [
	'#0f1216', '#e8605b', '#4ec98f', '#e6c35c', '#5b9ee8', '#c58af0', '#2dd4bf', '#dee2e7',
	'#5c636b', '#ff7b72', '#7ee2a8', '#f2d77e', '#82b8f5', '#d9a8f7', '#7ae8da', '#ffffff',
];

function color256(n) {
	if (n < 16) return PALETTE[n];
	if (n < 232) {
		const v = [0, 95, 135, 175, 215, 255];
		const i = n - 16;
		return rgb(v[Math.floor(i / 36)], v[Math.floor(i / 6) % 6], v[i % 6]);
	}
	const g = 8 + (n - 232) * 10;
	return rgb(g, g, g);
}

function rgb(r, g, b) {
	return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

const DEFAULT_FG = '#dee2e7';
const DEFAULT_BG = '#080b0f';

/** The screen as rows of { ch, fg, bg, bold, dim, italic, underline }. */
function parse(screen) {
	const rows = [];
	// capture-pane carries attributes from one line to the next and repeats
	// them only after a change, so the pen lives across lines.
	let pen = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false };
	for (const line of screen.split('\n').slice(0, ROWS)) {
		const cells = [];
		for (let i = 0; i < line.length; ) {
			if (line[i] === '\x1b' && line[i + 1] === '[') {
				const end = line.slice(i + 2).search(/[A-Za-z]/);
				const params = line.slice(i + 2, i + 2 + end);
				if (line[i + 2 + end] === 'm') pen = sgr(pen, params);
				i += end + 3;
				continue;
			}
			const cp = line.codePointAt(i);
			const ch = String.fromCodePoint(cp);
			i += ch.length;
			const fg = pen.inverse ? pen.bg ?? DEFAULT_BG : pen.fg ?? DEFAULT_FG;
			const bg = pen.inverse ? pen.fg ?? DEFAULT_FG : pen.bg ?? DEFAULT_BG;
			cells.push({ ch, fg, bg, bold: pen.bold, dim: pen.dim, italic: pen.italic, underline: pen.underline });
		}
		const fill = pen.inverse ? pen.fg ?? DEFAULT_FG : pen.bg ?? DEFAULT_BG;
		while (cells.length < COLS) cells.push({ ch: ' ', fg: DEFAULT_FG, bg: fill });
		rows.push(cells.slice(0, COLS));
	}
	while (rows.length < ROWS) rows.push(Array.from({ length: COLS }, () => ({ ch: ' ', fg: DEFAULT_FG, bg: DEFAULT_BG })));
	return rows;
}

function sgr(pen, params) {
	const p = { ...pen };
	const codes = params === '' ? [0] : params.split(';').map(Number);
	for (let k = 0; k < codes.length; k++) {
		const c = codes[k];
		if (c === 0) Object.assign(p, { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false });
		else if (c === 1) p.bold = true;
		else if (c === 2) p.dim = true;
		else if (c === 3) p.italic = true;
		else if (c === 4) p.underline = true;
		else if (c === 7) p.inverse = true;
		else if (c === 22) Object.assign(p, { bold: false, dim: false });
		else if (c === 23) p.italic = false;
		else if (c === 24) p.underline = false;
		else if (c === 27) p.inverse = false;
		else if (c >= 30 && c <= 37) p.fg = PALETTE[c - 30];
		else if (c >= 90 && c <= 97) p.fg = PALETTE[c - 90 + 8];
		else if (c >= 40 && c <= 47) p.bg = PALETTE[c - 40];
		else if (c >= 100 && c <= 107) p.bg = PALETTE[c - 100 + 8];
		else if (c === 39) p.fg = null;
		else if (c === 49) p.bg = null;
		else if (c === 38 || c === 48) {
			let value = null;
			if (codes[k + 1] === 5) {
				value = color256(codes[k + 2]);
				k += 2;
			} else if (codes[k + 1] === 2) {
				value = rgb(codes[k + 2], codes[k + 3], codes[k + 4]);
				k += 4;
			}
			if (c === 38) p.fg = value;
			else p.bg = value;
		}
	}
	return p;
}

// Cells to SVG ---------------------------------------------------------------

const SHAPES = new Set(['█', '─', '│']);
const CELL_W = 8.4;
const CELL_H = 18;
const FONT = 14;
const PAD = 12;

function escape(text) {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function svg(rows, title) {
	const width = Math.round(COLS * CELL_W + PAD * 2);
	const height = ROWS * CELL_H + PAD * 2;
	const out = [];
	const style = (c) => `${c.fg}|${c.bold ? 'b' : ''}${c.dim ? 'd' : ''}${c.italic ? 'i' : ''}${c.underline ? 'u' : ''}`;

	out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escape(title)}">`);
	out.push(`<title>${escape(title)}</title>`);
	out.push(`<rect width="100%" height="100%" rx="8" fill="${DEFAULT_BG}"/>`);

	// Backgrounds, merged into runs per row.
	rows.forEach((cells, r) => {
		for (let c = 0; c < cells.length; ) {
			const bg = cells[c].bg;
			let e = c;
			while (e < cells.length && cells[e].bg === bg) e++;
			if (bg !== DEFAULT_BG) {
				out.push(`<rect x="${(PAD + c * CELL_W).toFixed(1)}" y="${PAD + r * CELL_H}" width="${((e - c) * CELL_W).toFixed(1)}" height="${CELL_H}" fill="${bg}"/>`);
			}
			c = e;
		}
	});

	// Full blocks and box lines as shapes: glyphs of these never tile
	// exactly, so bars and borders would show seams.
	rows.forEach((cells, r) => {
		const top = PAD + r * CELL_H;
		for (let c = 0; c < cells.length; ) {
			const { ch, fg } = cells[c];
			if (!SHAPES.has(ch)) {
				c++;
				continue;
			}
			let e = c;
			while (e < cells.length && cells[e].ch === ch && cells[e].fg === fg && ch !== '│') e++;
			if (e === c) e = c + 1;
			const x = PAD + c * CELL_W;
			const w = (e - c) * CELL_W;
			if (ch === '█') out.push(`<rect x="${x.toFixed(1)}" y="${top}" width="${w.toFixed(1)}" height="${CELL_H}" fill="${fg}"/>`);
			else if (ch === '─') out.push(`<rect x="${x.toFixed(1)}" y="${top + CELL_H / 2 - 0.5}" width="${w.toFixed(1)}" height="1" fill="${fg}"/>`);
			else out.push(`<rect x="${(x + CELL_W / 2 - 0.5).toFixed(1)}" y="${top}" width="1" height="${CELL_H}" fill="${fg}"/>`);
			c = e;
		}
	});

	out.push(`<g font-family="ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', 'Liberation Mono', monospace" font-size="${FONT}" xml:space="preserve" style="white-space: pre">`);

	// Text, in runs of one style; each run is placed and sized to its cells
	// so fonts of any width keep the columns.
	rows.forEach((cells, r) => {
		const y = PAD + r * CELL_H + CELL_H * 0.75;
		for (let c = 0; c < cells.length; ) {
			const s = style(cells[c]);
			let e = c;
			while (e < cells.length && style(cells[e]) === s) e++;
			const cell = cells[c];
			// Groups of characters split at runs of two or more spaces, each
			// placed at its own column: renderers collapse spaces in <text>.
			const chars = cells.slice(c, e).map((x) => (SHAPES.has(x.ch) ? ' ' : x.ch));
			for (let g = 0; g < chars.length; ) {
				if (chars[g] === ' ') {
					g++;
					continue;
				}
				let h = g;
				while (h < chars.length && !(chars[h] === ' ' && (h + 1 >= chars.length || chars[h + 1] === ' '))) h++;
				const body = chars.slice(g, h).join('');
				const attrs = [
					`x="${(PAD + (c + g) * CELL_W).toFixed(1)}"`,
					`y="${y.toFixed(1)}"`,
					`textLength="${((h - g) * CELL_W).toFixed(1)}"`,
					'lengthAdjust="spacingAndGlyphs"',
					`fill="${cell.fg}"`,
					cell.bold ? 'font-weight="bold"' : '',
					cell.dim ? 'opacity="0.6"' : '',
					cell.italic ? 'font-style="italic"' : '',
					cell.underline ? 'text-decoration="underline"' : '',
				].filter(Boolean);
				out.push(`<text ${attrs.join(' ')}>${escape(body)}</text>`);
				g = h;
			}
			c = e;
		}
	});

	out.push('</g>', '</svg>', '');
	return out.join('\n');
}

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
	const image = svg(parse(shoot(scene)), title);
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
