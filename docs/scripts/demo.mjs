// The animated demo: a shell in a private tmux server types harpeek
// commands on the captures in docs/examples/, a screen is captured after
// each step, and the screens become public/demo.svg (one SVG, shown in turn
// by CSS, typing drawn as a moving cursor) and public/demo.gif (the same
// frames through headless Chrome and ImageMagick):
//
//   npm run demo          rewrite public/demo.svg and public/demo.gif
//   npm run demo:check    fail when demo.svg no longer matches (CI)
//
// Needs tmux; the GIF also needs Chrome ($CHROME, google-chrome, chromium)
// and ImageMagick's convert. The GIF is not checked: Chrome draws text a
// little differently on each machine. The binary is $HARPEEK, else
// ../harpeek.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
	CELL_H,
	CELL_W,
	COLS,
	DEFAULT_BG,
	HEIGHT,
	PAD,
	ROWS,
	WIDTH,
	capture,
	escape,
	parse,
	screenElements,
	sleep,
	tmux,
} from './terminal.mjs';

const docs = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(docs, 'examples');
const svgOut = join(docs, 'public', 'demo.svg');
const gifOut = join(docs, 'public', 'demo.gif');
const binary = resolve(process.env.HARPEEK ?? join(docs, '..', 'harpeek'));
const check = process.argv.includes('--check');

const TITLE = 'Harpeek demo: analyze a capture and read its findings, explore it in the inspector, compare two captures and scan one before sharing it';
const CURSOR = '#2dd4bf';
/** Seconds per typed character, and the pause after a command is typed. */
const TYPE_S = 0.045;
const TYPED_HOLD_S = 0.5;

/**
 * The script. `run` types a command and presses Enter (`fullscreen` when
 * it does not return to the prompt); `key` presses one key, `type` types
 * text and presses Enter, in a full-screen program. `expect` is text the
 * screen must show before it is captured, `hold` how long it stays, in
 * seconds; `quiet` steps are not captured. `scroll` captures the
 * scrollback instead, one screen starting at each line that begins with
 * the given text, as if scrolled back up (`hold` then has one per screen).
 */
const script = [
	// Longer than the screen: shown as if scrolled back to the command, then
	// to the findings.
	{ run: 'harpeek analyze before.har --color', expect: 'Large uncompressed resource', scroll: ['$ harpeek analyze', 'Findings'], hold: [3.5, 5] },
	{ run: 'harpeek inspect before.har', fullscreen: true, expect: 'Decoded size by type', hold: 2.5 },
	{ key: '4', expect: 'Recommendation:', hold: 3 },
	{ key: 'Down', expect: 'High confidence · Failed requests', hold: 2.5 },
	{ key: '2', expect: 'Request #1', hold: 3 },
	{ key: 'q', quiet: true },
	{ run: 'harpeek compare before.har after.har', expect: 'Verdict: Faster', hold: 5.5 },
	{ run: 'harpeek scan leaky.har', expect: 'Values are masked', hold: 4.5 },
];

// Recording ------------------------------------------------------------------

/** Waits until the screen shows `text` (and, after a command, a fresh prompt) and stops changing. */
function settle(text, prompt = false) {
	let last = '';
	for (let i = 0; i < 150; i++) {
		sleep(100);
		const now = capture();
		const ready = now.includes(text) && (!prompt || /\n\$ *\n*$/.test(now.replace(/\x1b\[[0-9;]*m/g, '').trimEnd() + '\n'));
		if (now === last && ready) return now;
		last = now;
	}
	throw new Error(`screen never showed "${text}"`);
}

/** One screen of the scrollback, from the last line that begins with `start`. */
function scrolledTo(start) {
	const lines = tmux('capture-pane', '-p', '-e', '-N', '-S', '-', '-E', '-', '-t', 'shot').stdout.split('\n');
	const plain = lines.map((l) => l.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''));
	let at = -1;
	plain.forEach((l, i) => {
		if (l.startsWith(start)) at = i;
	});
	if (at < 0) throw new Error(`no line starting with "${start}" in the scrollback`);
	return lines.slice(at, at + ROWS).join('\n');
}

function record() {
	// harpeek on PATH, and nothing else of the user's environment.
	const bin = mkdtempSync(join(tmpdir(), 'harpeek-demo-'));
	symlinkSync(binary, join(bin, 'harpeek'));

	const shell = [
		'env', '-i', `PATH=${bin}:/usr/bin:/bin`, 'HOME=/nonexistent', 'TERM=xterm-256color',
		'COLORTERM=truecolor', 'LANG=C.UTF-8', 'PS1=$ ', 'sh',
	];
	const frames = [];

	tmux('kill-server');
	try {
		const started = tmux('new-session', '-d', '-s', 'shot', '-x', String(COLS), '-y', String(ROWS), '-c', examples, ...shell);
		if (started.status !== 0) throw new Error(`tmux: ${started.stderr}`);
		tmux('set-option', '-t', 'shot', 'status', 'off');
		settle('$');

		for (const step of script) {
			if (step.run) {
				tmux('send-keys', '-t', 'shot', 'clear', 'Enter');
				settle('$');
				tmux('send-keys', '-t', 'shot', '-l', step.run);
				const typed = settle(step.run);
				frames.push({ screen: typed, typing: step.run, hold: step.run.length * TYPE_S + TYPED_HOLD_S });
				tmux('send-keys', '-t', 'shot', 'Enter');
				const screen = settle(step.expect, !step.fullscreen);
				if (step.scroll) {
					step.scroll.forEach((start, k) => frames.push({ screen: scrolledTo(start), hold: step.hold[k] }));
				} else {
					frames.push({ screen, hold: step.hold });
				}
			} else if (step.type) {
				tmux('send-keys', '-t', 'shot', '-l', step.type);
				tmux('send-keys', '-t', 'shot', 'Enter');
				frames.push({ screen: settle(step.expect), hold: step.hold });
			} else {
				tmux('send-keys', '-t', 'shot', step.key);
				if (step.quiet) {
					settle('$');
					continue;
				}
				frames.push({ screen: settle(step.expect), hold: step.hold });
			}
		}
	} finally {
		tmux('kill-server');
		rmSync(bin, { recursive: true, force: true });
	}
	return frames.map((f) => ({ ...f, rows: parse(f.screen) }));
}

/** Where the typed command sits: the row with "$ command", and its first column. */
function commandAt(rows, command) {
	for (let r = rows.length - 1; r >= 0; r--) {
		const line = rows[r].map((c) => c.ch).join('');
		const at = line.indexOf(`$ ${command}`);
		if (at >= 0) return { row: r, col: at + 2 };
	}
	throw new Error(`no prompt with "${command}"`);
}

/** A cursor and a cover over the command, moved right by `typed` characters. */
function typingCover(rows, command, id, typed) {
	const { row, col } = commandAt(rows, command);
	const x = PAD + col * CELL_W;
	const y = PAD + row * CELL_H;
	const shift = typed === undefined ? '' : ` transform="translate(${(typed * CELL_W).toFixed(1)} 0)"`;
	return [
		`<g${id ? ` class="${id}"` : ''}${shift}>`,
		`<rect x="${x.toFixed(1)}" y="${y}" width="${CELL_W}" height="${CELL_H}" fill="${CURSOR}" opacity="0.85"/>`,
		`<rect x="${(x + CELL_W).toFixed(1)}" y="${y}" width="${((command.length + 1) * CELL_W).toFixed(1)}" height="${CELL_H}" fill="${DEFAULT_BG}"/>`,
		'</g>',
	];
}

// The animated SVG -----------------------------------------------------------

const pct = (x) => `${(x * 100).toFixed(3)}%`;

function animatedSvg(frames) {
	const total = frames.reduce((s, f) => s + f.hold, 0);
	const css = [];
	const body = [];
	// Without animation (reduced motion), the comparison stays on screen.
	const still = frames.findIndex((f) => f.screen.includes('Verdict: Faster') && !f.typing);
	let t = 0;

	frames.forEach((f, i) => {
		const start = t / total;
		const end = (t + f.hold) / total;
		css.push(
			`.f${i}{animation:f${i} ${total.toFixed(2)}s step-end infinite}`,
			`@keyframes f${i}{0%{opacity:${start === 0 ? 1 : 0}}${start > 0 ? `${pct(start)}{opacity:1}` : ''}${pct(end)}{opacity:0}100%{opacity:0}}`,
		);
		body.push(`<g class="f f${i}">`, ...screenElements(f.rows));
		if (f.typing) {
			const n = f.typing.length;
			const typedAt = (t + n * TYPE_S) / total;
			css.push(
				`.t${i}{animation:t${i} ${total.toFixed(2)}s linear infinite}`,
				`@keyframes t${i}{0%{transform:translateX(0)}${pct(start)}{transform:translateX(0);animation-timing-function:steps(${n},end)}${pct(typedAt)}{transform:translateX(${(n * CELL_W).toFixed(1)}px)}100%{transform:translateX(${(n * CELL_W).toFixed(1)}px)}}`,
			);
			body.push(...typingCover(f.rows, f.typing, `t t${i}`));
		}
		body.push('</g>');
		t += f.hold;
	});

	css.push(
		'.f{opacity:0}',
		`@media (prefers-reduced-motion: reduce){.f,.t{animation:none}.f${still}{opacity:1}}`,
	);

	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-label="${escape(TITLE)}">`,
		`<title>${escape(TITLE)}</title>`,
		`<style>${css.join('\n')}</style>`,
		`<rect width="100%" height="100%" rx="8" fill="${DEFAULT_BG}"/>`,
		...body,
		'</svg>',
		'',
	].join('\n');
}

// The GIF ----------------------------------------------------------------------

function findTool(candidates) {
	for (const c of candidates.filter(Boolean)) {
		if (spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0) return c;
	}
	return null;
}

function gif(frames) {
	const chrome = findTool([process.env.CHROME, 'google-chrome', 'chromium', 'chromium-browser']);
	const convert = findTool(['convert', 'magick']);
	if (!chrome || !convert) {
		console.warn('Skipping demo.gif: it needs Chrome (or $CHROME) and ImageMagick.');
		return;
	}

	const dir = mkdtempSync(join(tmpdir(), 'harpeek-gif-'));
	try {
		// Each still: a frame, and for typed commands a few typing stages.
		const stills = [];
		for (const f of frames) {
			if (!f.typing) {
				stills.push({ rows: f.rows, delay: f.hold });
				continue;
			}
			const n = f.typing.length;
			const stages = 6;
			for (let s = 0; s <= stages; s++) {
				const typed = Math.round((n * s) / stages);
				const delay = s === stages ? TYPED_HOLD_S : (n * TYPE_S) / stages;
				stills.push({ rows: f.rows, cover: [f.typing, typed], delay });
			}
		}

		const args = ['-loop', '0'];
		stills.forEach((s, i) => {
			const elements = screenElements(s.rows);
			if (s.cover) elements.push(...typingCover(s.rows, s.cover[0], '', s.cover[1]));
			const page = join(dir, `${i}.html`);
			const png = join(dir, `${String(i).padStart(3, '0')}.png`);
			writeFileSync(
				page,
				`<!doctype html><html><body style="margin:0;background:${DEFAULT_BG}"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}"><rect width="100%" height="100%" fill="${DEFAULT_BG}"/>${elements.join('')}</svg></body></html>`,
			);
			const shot = spawnSync(
				chrome,
				[
					'--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=1',
					`--user-data-dir=${join(dir, 'profile')}`, `--window-size=${WIDTH},${HEIGHT}`, `--screenshot=${png}`,
					pathToFileURL(page).href,
				],
				{ stdio: 'ignore' },
			);
			if (shot.status !== 0) throw new Error('Chrome could not render a frame');
			args.push('-delay', String(Math.max(2, Math.round(s.delay * 100))), png);
		});

		args.push('-layers', 'Optimize', gifOut);
		const made = spawnSync(convert, args, { stdio: ['ignore', 'ignore', 'inherit'] });
		if (made.status !== 0) throw new Error('ImageMagick could not write the GIF');
		console.log(`wrote public/demo.gif (${stills.length} frames)`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

// Main -------------------------------------------------------------------------

if (!existsSync(binary)) {
	console.error(`No harpeek binary at ${binary}. Build it in the repository root with\n  blood build harpeek.main -o harpeek\nor set HARPEEK.`);
	process.exit(2);
}
if (spawnSync('tmux', ['-V']).error) {
	console.error('tmux is needed to record the demo.');
	process.exit(2);
}

const frames = record();
const image = animatedSvg(frames);

if (check) {
	if (!existsSync(svgOut) || readFileSync(svgOut, 'utf8') !== image) {
		console.error('stale: public/demo.svg\nRun `npm run demo` with a fresh build and commit the result.');
		process.exit(1);
	}
	console.log('demo.svg matches the binary');
} else {
	writeFileSync(svgOut, image);
	console.log(`wrote public/demo.svg (${frames.length} frames, ${Math.round(image.length / 1024)} KiB)`);
	gif(frames);
}
