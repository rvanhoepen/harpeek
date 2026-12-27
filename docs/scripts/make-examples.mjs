// Writes the synthetic HAR captures in docs/examples/ that every example,
// snippet and screenshot in the docs comes from. Nothing here comes from a
// real capture: hosts use the reserved .example domain, and the planted
// "secrets" in leaky.har are made up and shaped so no secret scanner takes
// them for a real provider key.
//
//   node scripts/make-examples.mjs
//
// The output is deterministic, so rerunning it changes nothing unless this
// file changed.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples');
const KIB = 1024;

/** One request. Times in ms; sizes in bytes. */
function entry(spec, clock) {
	const {
		path,
		host = 'shop.example',
		method = 'GET',
		status = 200,
		mime = 'text/html',
		size = 2 * KIB,
		transfer,
		encoding = 'br',
		cache, // "memory" | "disk"
		wait = 40,
		receive = 10,
		connect = -1,
		dns = -1,
		blocked = 2,
		at, // start offset from the page start
		requestHeaders = [],
		responseHeaders = [],
		cookies = [],
		postData,
		body,
	} = spec;

	const fromCache = cache !== undefined;
	const phases = fromCache
		? { blocked: 0.2, dns: -1, connect: -1, ssl: -1, send: 0, wait: 0.5, receive: 0.3 }
		: { blocked, dns, connect, ssl: -1, send: 0.2, wait, receive };
	const time = [phases.blocked, phases.dns, phases.connect, phases.send, phases.wait, phases.receive]
		.filter((x) => x > 0)
		.reduce((a, b) => a + b, 0);
	const transferred = fromCache ? 0 : (transfer ?? (encoding ? Math.round(size * 0.3) : size) + 300);
	const headers = [
		{ name: 'content-type', value: mime },
		...(encoding && !fromCache ? [{ name: 'content-encoding', value: encoding }] : []),
		{ name: 'cache-control', value: mime.startsWith('text/html') || mime.includes('json') ? 'no-cache' : 'public, max-age=31536000, immutable' },
		...responseHeaders,
	];
	const started = new Date(clock.base + (at ?? clock.next)).toISOString();

	clock.next = (at ?? clock.next) + 5;

	const e = {
		pageref: 'page_1',
		startedDateTime: started,
		time: Math.round(time * 1000) / 1000,
		request: {
			method,
			url: `https://${host}${path}`,
			httpVersion: 'h2',
			headers: [{ name: 'accept', value: '*/*' }, ...requestHeaders],
			queryString: [],
			cookies,
			headersSize: -1,
			bodySize: postData ? postData.text.length : 0,
			...(postData ? { postData } : {}),
		},
		response: {
			status,
			statusText: '',
			httpVersion: 'h2',
			headers,
			cookies: [],
			content: { size, mimeType: mime, ...(body ? { text: body } : {}) },
			redirectURL: '',
			headersSize: -1,
			bodySize: fromCache ? 0 : transferred - 300,
			_transferSize: transferred,
			_error: null,
		},
		cache: {},
		timings: phases,
		_priority: 'High',
		_resourceType: resourceType(mime),
		...(fromCache ? { _fromCache: cache } : {}),
	};

	return e;
}

/** What Chrome writes as `_resourceType` for a MIME type. */
function resourceType(mime) {
	if (mime.includes('html')) return 'document';
	if (mime.includes('javascript')) return 'script';
	if (mime === 'text/css') return 'stylesheet';
	if (mime.startsWith('image/')) return 'image';
	if (mime.startsWith('font/')) return 'font';
	return 'fetch';
}

function capture(name, page, specs) {
	const clock = { base: Date.parse('2026-03-02T09:30:00.000Z'), next: 0 };
	const entries = specs.map((s) => entry(s, clock));

	return {
		log: {
			version: '1.2',
			creator: { name: 'WebInspector', version: '537.36' },
			pages: [
				{
					startedDateTime: new Date(clock.base).toISOString(),
					id: 'page_1',
					title: 'https://shop.example/',
					pageTimings: page,
				},
			],
			entries,
			comment: `Synthetic capture for the Harpeek docs (${name}). Not from a real site.`,
		},
	};
}

const IMAGE_CACHE = ['/img/thumb-1.webp', '/img/thumb-2.webp', '/img/thumb-3.webp', '/img/thumb-4.webp'];

/** The shop's front page; `fixed` applies the changes the "after" capture has. */
function shop(fixed) {
	return [
		{ path: '/', at: 0, wait: fixed ? 180 : 640, receive: 18, dns: 12, connect: 34, size: 48 * KIB },
		{ path: '/assets/app.js', at: 700, mime: 'application/javascript', size: 910 * KIB, wait: 60, receive: 120 },
		{
			path: '/assets/app.css',
			at: 702,
			mime: 'text/css',
			size: 150 * KIB,
			encoding: fixed ? 'br' : '',
			wait: 45,
			receive: fixed ? 20 : 70,
		},
		{ path: '/fonts/inter.woff2', at: 710, mime: 'font/woff2', size: 96 * KIB, encoding: '', cache: 'memory' },
		{ path: '/api/products?page=1', at: 1000, mime: 'application/json', size: 22 * KIB, wait: fixed ? 120 : 310, receive: 12 },
		{ path: '/api/products/1842/reviews', at: fixed ? 1005 : 1330, mime: 'application/json', size: 8 * KIB, wait: 160, receive: 8 },
		{ path: '/api/cart', at: 905, mime: 'application/json', size: 1 * KIB, wait: 95, receive: 3 },
		...(fixed ? [] : [{ path: '/api/cart', at: 910, mime: 'application/json', size: 1 * KIB, wait: 98, receive: 3 }]),
		{ path: '/img/hero.avif', at: 720, mime: 'image/avif', size: 380 * KIB, encoding: '', wait: 70, receive: 160 },
		...IMAGE_CACHE.map((p, i) => ({ path: p, at: 730 + i, mime: 'image/webp', size: 24 * KIB, encoding: '', cache: 'disk' })),
		...(fixed
			? []
			: [{ path: '/api/recommendations', at: 1505, method: 'POST', mime: 'application/json', size: 120, status: 500, wait: 420, receive: 2 }]),
		{ path: '/favicon.ico', at: 1400, mime: 'image/x-icon', size: 4 * KIB, encoding: '', cache: 'memory' },
	];
}

/** The fixed page again with a warm cache: what makes captures unfair to compare. */
function warm() {
	return shop(true).map((s, i) =>
		i === 0 || s.path.startsWith('/api/') ? s : { ...s, cache: s.cache ?? 'memory' },
	);
}

// Fake values only. The token is a JWT-shaped string with a made-up
// payload; nothing here is a real key format.
const SESSION = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJkb2NzLWV4YW1wbGUifQ.ZmFrZS1zaWduYXR1cmUtZm9yLWRvY3M';
const COOKIE = 'sid=7f3c2a9e1b8d4f60a5e2c7b9d1f3a8e6';

function leaky() {
	return [
		{
			path: '/account',
			at: 0,
			wait: 150,
			size: 12 * KIB,
			requestHeaders: [{ name: 'cookie', value: COOKIE }],
			cookies: [{ name: 'sid', value: COOKIE.slice(4) }],
		},
		{
			path: '/api/login',
			at: 200,
			method: 'POST',
			mime: 'application/json',
			size: 300,
			postData: { mimeType: 'application/json', text: '{"email":"sam@shop.example","password":"correct-horse-battery"}' },
			responseHeaders: [{ name: 'set-cookie', value: `${COOKIE}; Path=/; HttpOnly; Secure` }],
			body: `{"ok":true,"token":"${SESSION}"}`,
		},
		{
			path: '/api/me',
			at: 400,
			mime: 'application/json',
			size: 400,
			requestHeaders: [{ name: 'authorization', value: `Bearer ${SESSION}` }],
			body: '{"name":"Sam Example","email":"sam@shop.example","plan":"pro"}',
		},
		{ path: '/assets/app.js', at: 120, mime: 'application/javascript', size: 300 * KIB, cache: 'disk' },
	];
}

mkdirSync(out, { recursive: true });

const files = {
	'before.har': capture('before', { onContentLoad: 1480, onLoad: 1810 }, shop(false)),
	'after.har': capture('after', { onContentLoad: 760, onLoad: 1120 }, shop(true)),
	'warm.har': capture('warm', { onContentLoad: 420, onLoad: 510 }, warm()),
	'leaky.har': capture('leaky', { onContentLoad: 380, onLoad: 450 }, leaky()),
};

for (const [name, doc] of Object.entries(files)) {
	writeFileSync(join(out, name), `${JSON.stringify(doc, null, 2)}\n`);
}

console.log(`wrote ${Object.keys(files).join(', ')} to docs/examples/`);
