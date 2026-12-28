// Publishes the synthetic captures in docs/examples/ at /examples/*.har, so
// people can try Harpeek without cloning the repository. examples/ stays
// the one copy: the build copies the files, and the dev server serves them.

import { copyFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../examples/', import.meta.url));

function captures() {
	return readdirSync(source).filter((f) => f.endsWith('.har'));
}

/** @returns {import('astro').AstroIntegration} */
export default function exampleCaptures() {
	return {
		name: 'harpeek-example-captures',
		hooks: {
			'astro:server:setup': ({ server }) => {
				server.middlewares.use((req, res, next) => {
					const match = /^\/examples\/([a-z]+\.har)$/.exec(req.url ?? '');
					if (!match || !captures().includes(match[1])) return next();
					res.setHeader('Content-Type', 'application/json');
					res.end(readFileSync(join(source, match[1])));
				});
			},
			'astro:build:done': ({ dir, logger }) => {
				const out = join(fileURLToPath(dir), 'examples');
				mkdirSync(out, { recursive: true });
				for (const f of captures()) copyFileSync(join(source, f), join(out, f));
				logger.info(`copied ${captures().length} example captures to /examples/`);
			},
		},
	};
}
