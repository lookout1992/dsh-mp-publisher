/**
 * Host half of `@local/mp-publisher` — 公众号发布.
 *
 * One Loader row owns three pieces:
 *   scan    the article library (YYYY-MM-DD-* directories, one main md each)
 *   engine  md -> WeChat inline-styled HTML, reused as-is from engine/convert.js
 *   routes  GET  /api/local/mp-publisher/articles   list (date-descending)
 *           POST /api/local/mp-publisher/convert    convert + write out/<basename>.html
 *
 * The panel and the publish hand-off live in client.js: the panel calls
 * these routes, and each publish button submits the request as a queued
 * user prompt to the current session agent.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
// Reuse the finished conversion engine unchanged (CommonJS; its
// markdown-it / juice / highlight.js live in engine/node_modules).
const { convertWithMeta, listThemes } = require('./engine/convert.js');

/** Host services this plugin cannot work without. */
export const inject = ['webServer'];

const PACKAGE_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * Row configuration defaults (`cordis.patch.yml` may override every field).
 *
 * Deliberately no schemastery `Config` export: a package installed from a
 * local directory cannot resolve `@deepseek-ai/schemastery` from its real
 * path (it only lives inside the app.asar), and importing it aborts
 * activation with ERR_MODULE_NOT_FOUND. `apply` validates each value and
 * falls back to these defaults, so a bad config degrades to defaults
 * instead of failing the whole row.
 */
export const CONFIG_DEFAULTS = Object.freeze({
	// Release default is empty on purpose: the user MUST point this at their
	// own article library (see README). The panel shows a clear error until
	// articlesRoot is configured in cordis.patch.yml.
	articlesRoot: '',
	outDir: '',
	theme: 'techblue',
});

// v2: a failed activation leaked the v1 "articles" exact route into the
// webServer registry (host hot-reload does not dispose old registrations),
// so any re-apply collides. Distinct paths sidestep the stale entry.
const ROUTE_ARTICLES = '/api/local/mp-publisher/v2/articles';
const ROUTE_CONVERT = '/api/local/mp-publisher/v2/convert';
const TRUST_HEADER = 'x-mp-publisher';

/** Directory names that carry one article: YYYY-MM-DD-<title>. */
const ARTICLE_DIR = /^\d{4}-\d{2}-\d{2}-.+/;

// ---- request trust (copied from the proven @local/vault-browser model) ----

function header(request, name) {
	const value = request.headers?.[name];
	return Array.isArray(value) ? value[0] : value;
}

function isLoopbackAddress(value) {
	const address = value?.toLowerCase().replace(/^\[|\]$/g, '');
	return (
		address === 'localhost' ||
		address === 'localhost.' ||
		address === '::1' ||
		address?.startsWith('127.') === true ||
		address?.startsWith('::ffff:127.') === true
	);
}

function isTrustedRequest(request) {
	if (header(request, TRUST_HEADER) !== '1') return false;
	if (!isLoopbackAddress(request.socket?.remoteAddress)) return false;
	const site = header(request, 'sec-fetch-site');
	if (site !== undefined && site !== 'same-origin') return false;
	const host = header(request, 'host');
	if (host === undefined || host === '') return false;
	const origin = header(request, 'origin');
	if (origin === undefined || origin === '') {
		try {
			return isLoopbackAddress(new URL(`http://${host}`).hostname);
		} catch {
			return false;
		}
	}
	try {
		const url = new URL(origin);
		return (
			(url.protocol === 'http:' || url.protocol === 'https:') &&
			isLoopbackAddress(url.hostname) &&
			url.host === host
		);
	} catch {
		return false;
	}
}

function json(response, statusCode, value) {
	response.writeHead(statusCode, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
	});
	response.end(JSON.stringify(value));
}

/** Map route error codes to HTTP statuses and JSON bodies. */
function respondError(ctx, response, route, error) {
	const code = error?.code;
	const message = error instanceof Error ? error.message : String(error);
	ctx.logger?.warn?.(`mp-publisher: ${route} failed: ${message}`);
	if (code === 'outside-root') json(response, 403, { error: 'outside-root', message });
	else if (code === 'not-found') json(response, 404, { error: 'not-found', message });
	else if (code === 'bad-request') json(response, 400, { error: 'bad-request', message });
	else if (code === 'directory-failed') json(response, 503, { error: 'directory-failed', message });
	else json(response, 500, { error: 'failed', message });
}

async function readJsonBody(request) {
	const chunks = [];
	let size = 0;
	for await (const chunk of request) {
		size += chunk.length;
		if (size > 1024 * 1024) {
			throw Object.assign(new Error('request body too large'), { code: 'bad-request' });
		}
		chunks.push(chunk);
	}
	if (chunks.length === 0) return {};
	try {
		return JSON.parse(Buffer.concat(chunks).toString('utf8'));
	} catch {
		throw Object.assign(new Error('request body is not valid JSON'), { code: 'bad-request' });
	}
}

// ---- article operations ----

/**
 * Scan the library: every YYYY-MM-DD-* directory holding a same-named
 * main .md file. Title comes from the first H1, date from the directory
 * name; newest first.
 */
function listArticles(root) {
	let entries;
	try {
		entries = fs.readdirSync(root, { withFileTypes: true });
	} catch (error) {
		throw Object.assign(new Error(`cannot read article root: ${error.message}`), { code: 'directory-failed' });
	}
	const articles = [];
	for (const entry of entries) {
		if (!entry.isDirectory() || !ARTICLE_DIR.test(entry.name)) continue;
		const mdPath = path.join(root, entry.name, `${entry.name}.md`);
		if (!fs.existsSync(mdPath)) continue;
		let title = entry.name;
		try {
			const raw = fs.readFileSync(mdPath, 'utf8');
			const match = /^#\s+(.+)$/m.exec(raw);
			if (match !== null) title = match[1].trim();
		} catch {
			// fall back to the directory name
		}
		articles.push({ dir: entry.name, mdPath, title, date: entry.name.slice(0, 10) });
	}
	articles.sort((a, b) => (a.dir < b.dir ? 1 : a.dir > b.dir ? -1 : 0));
	return articles;
}

/** CJK characters + ASCII/latin words of the tag-stripped HTML. */
function countWords(html) {
	const plain = html.replace(/<[^>]+>/g, ' ');
	const cjk = (plain.match(/[\u4e00-\u9fff]/g) ?? []).length;
	const words = (plain.match(/[A-Za-z0-9]+/g) ?? []).length;
	return cjk + words;
}

/**
 * Convert one article through the engine and write the HTML to
 * <outDir>/<basename>.html. Returns the metadata the panel edits.
 */
function convertArticle(config, mdPath, theme) {
	const root = path.resolve(config.articlesRoot);
	const resolved = path.resolve(mdPath);
	if (resolved !== root && !resolved.startsWith(root + path.sep)) {
		throw Object.assign(new Error('mdPath must live inside the configured article root'), { code: 'outside-root' });
	}
	if (!/\.md$/i.test(resolved) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
		throw Object.assign(new Error(`article not found: ${mdPath}`), { code: 'not-found' });
	}
	const themes = listThemes();
	const themeName = typeof theme === 'string' && theme !== '' ? theme : config.theme;
	if (!themes.includes(themeName)) {
		throw Object.assign(new Error(`unknown theme: ${themeName}`), { code: 'bad-request' });
	}
	const meta = convertWithMeta(resolved, themeName);
	const outDir = config.outDir === '' ? path.join(PACKAGE_DIR, 'out') : config.outDir;
	fs.mkdirSync(outDir, { recursive: true });
	const base = path.basename(resolved).replace(/\.md$/i, '');
	const htmlPath = path.join(outDir, `${base}.html`);
	fs.writeFileSync(htmlPath, meta.html, 'utf8');
	return {
		htmlPath,
		title: meta.title,
		digest: meta.digest,
		author: meta.author,
		wordCount: countWords(meta.html),
		html: meta.html,
	};
}

/** Coerce one config value with a default fallback. */
function conf(value, fallback) {
	return typeof value === 'string' && value !== '' ? value : fallback;
}

export function apply(ctx, rowConfig) {
	const config = {
		articlesRoot: conf(rowConfig?.articlesRoot, CONFIG_DEFAULTS.articlesRoot),
		outDir: conf(rowConfig?.outDir, CONFIG_DEFAULTS.outDir),
		theme: conf(rowConfig?.theme, CONFIG_DEFAULTS.theme),
	};
	const articlesRoute = ctx.webServer.register({
		kind: 'exact',
		path: ROUTE_ARTICLES,
		handler: async (request, response) => {
			try {
				if (!isTrustedRequest(request)) return json(response, 403, { error: 'forbidden' });
				if (request.method !== 'GET' && request.method !== 'HEAD') {
					response.writeHead(405, { allow: 'GET, HEAD' });
					response.end();
					return;
				}
				json(response, 200, {
					articles: listArticles(config.articlesRoot),
					themes: listThemes(),
					defaultTheme: config.theme,
				});
			} catch (error) {
				respondError(ctx, response, 'articles', error);
			}
		},
	});
	const convertRoute = ctx.webServer.register({
		kind: 'exact',
		path: ROUTE_CONVERT,
		handler: async (request, response) => {
			try {
				if (!isTrustedRequest(request)) return json(response, 403, { error: 'forbidden' });
				if (request.method !== 'POST') {
					response.writeHead(405, { allow: 'POST' });
					response.end();
					return;
				}
				const body = await readJsonBody(request);
				if (typeof body?.mdPath !== 'string' || body.mdPath === '') {
					throw Object.assign(new Error('mdPath is required'), { code: 'bad-request' });
				}
							json(response, 200, convertArticle(config, body.mdPath, body.theme));
			} catch (error) {
				respondError(ctx, response, 'convert', error);
			}
		},
	});
	return () => {
		articlesRoute();
		convertRoute();
	};
}
