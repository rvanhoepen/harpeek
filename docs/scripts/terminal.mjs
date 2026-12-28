// Terminal capture shared by screens.mjs and demo.mjs: a private tmux
// server of a fixed size, its screen parsed from ANSI into cells, and cells
// drawn as SVG text and shapes.

import { spawnSync } from 'node:child_process';

export const COLS = 120;
export const ROWS = 34;

// A private tmux server with no user config, so nothing of yours is touched
// and nothing of your setup leaks in.
export const SOCKET = `harpeek-docs-${process.pid}`;

export function tmux(...args) {
	const run = spawnSync('tmux', ['-L', SOCKET, '-f', '/dev/null', ...args], { encoding: 'utf8' });
	if (run.error) throw run.error;
	return run;
}

export function sleep(ms) {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function capture() {
	return tmux('capture-pane', '-p', '-e', '-N', '-t', 'shot').stdout;
}

/** Waits until the screen shows `text` and stops changing. */
export function settle(text) {
	let last = '';
	for (let i = 0; i < 100; i++) {
		sleep(100);
		const now = capture();
		if (now === last && now.includes(text)) return now;
		last = now;
	}
	throw new Error(`screen never showed "${text}"`);
}

/** Runs `binary` with `scene.args` in `cwd`, presses `scene.keys` and returns the settled screen. */
export function shoot(scene, binary, cwd) {
	const command = [
		'env', '-u', 'NO_COLOR', '-u', 'TMUX_PANE',
		'TERM=xterm-256color', 'COLORTERM=truecolor', 'LANG=C.UTF-8',
		binary, ...scene.args,
	];

	tmux('kill-server');
	const started = tmux('new-session', '-d', '-s', 'shot', '-x', String(COLS), '-y', String(ROWS), '-c', cwd, ...command);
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

export const DEFAULT_FG = '#dee2e7';
export const DEFAULT_BG = '#080b0f';

/** The screen as rows of { ch, fg, bg, bold, dim, italic, underline }. */
export function parse(screen) {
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
export const CELL_W = 8.4;
export const CELL_H = 18;
export const FONT = 14;
export const PAD = 12;

export function escape(text) {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const WIDTH = Math.round(COLS * CELL_W + PAD * 2);
export const HEIGHT = ROWS * CELL_H + PAD * 2;

/** A screen as an SVG document. */
export function svg(rows, title) {
	const out = [];

	out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="${escape(title)}">`);
	out.push(`<title>${escape(title)}</title>`);
	out.push(`<rect width="100%" height="100%" rx="8" fill="${DEFAULT_BG}"/>`);
	out.push(...screenElements(rows));
	out.push('</svg>', '');
	return out.join('\n');
}

/** A screen's backgrounds, shapes and text, without the document around them. */
export function screenElements(rows) {
	const out = [];
	const style = (c) => `${c.fg}|${c.bold ? 'b' : ''}${c.dim ? 'd' : ''}${c.italic ? 'i' : ''}${c.underline ? 'u' : ''}`;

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

	out.push('</g>');
	return out;
}

