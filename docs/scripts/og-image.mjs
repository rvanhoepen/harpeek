// Renders the social sharing image, public/og.png (1200×630), from the brand
// mark and the homepage headline with headless Chrome, so it is generated
// rather than drawn by hand:
//
//   npm run og
//
// Chrome is $CHROME, else google-chrome, chromium or chromium-browser on
// PATH. Run it again when the mark or the headline changes and commit the
// PNG; it is not checked in CI, since Chrome's text rendering varies by
// machine.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const docs = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(docs, 'public', 'og.png');
const mark = readFileSync(join(docs, '..', 'assets', 'harpeek-mark.svg'), 'utf8')
	.replace(/<title[^>]*>.*?<\/title>/s, '')
	.replace('<svg ', '<svg width="300" height="300" ');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
	html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
	body {
		display: flex; align-items: center; gap: 56px; box-sizing: border-box;
		padding: 0 88px 0 64px;
		background: radial-gradient(circle at 20% 30%, #0f2e2b 0%, #0b1214 60%);
		color: #e6f2f0; font-family: 'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
	}
	.mark { flex: none; }
	.name { font-size: 40px; font-weight: 700; color: #2dd4bf; letter-spacing: 0.01em; }
	h1 { margin: 18px 0 22px; font-size: 58px; line-height: 1.12; font-weight: 800; letter-spacing: -0.01em; }
	p { margin: 0; font-size: 27px; line-height: 1.4; color: #9fb7b3; }
	.url { margin-top: 30px; font-size: 24px; color: #2dd4bf; font-family: 'DejaVu Sans Mono', Menlo, monospace; }
</style></head><body>
	<div class="mark">${mark}</div>
	<div>
		<div class="name">Harpeek</div>
		<h1>See what your HAR files say, and whether your change helped.</h1>
		<p>Analyze, compare and scan browser network captures, locally.</p>
		<div class="url">harpeek.dev</div>
	</div>
</body></html>`;

function chrome() {
	const candidates = [process.env.CHROME, 'google-chrome', 'chromium', 'chromium-browser'].filter(Boolean);
	for (const c of candidates) {
		if (spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0) return c;
	}
	console.error('No Chrome found: install Chrome or Chromium, or set CHROME.');
	process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), 'harpeek-og-'));
try {
	const page = join(dir, 'og.html');
	writeFileSync(page, html);
	const run = spawnSync(
		chrome(),
		[
			'--headless=new',
			'--disable-gpu',
			'--no-sandbox',
			'--hide-scrollbars',
			'--force-device-scale-factor=1',
			`--user-data-dir=${join(dir, 'profile')}`,
			'--window-size=1200,630',
			`--screenshot=${out}`,
			pathToFileURL(page).href,
		],
		{ stdio: ['ignore', 'ignore', 'inherit'] },
	);
	if (run.status !== 0) process.exit(run.status ?? 1);
	console.log(`wrote ${out}`);
} finally {
	rmSync(dir, { recursive: true, force: true });
}
