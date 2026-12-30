// mp-publisher/engine/convert.js
// md -> WeChat-compatible inline-styled HTML (normal theme) + metadata extraction
const fs = require('fs');
const path = require('path');
const MarkdownIt = require('markdown-it');
const juice = require('juice').default || require('juice');
const hljs = require('highlight.js');

const md = new MarkdownIt({
  html: true,
  linkify: false,
  highlight(str, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return hljs.highlight(str, { language: lang }).value;
      } catch (e) { /* fall through */ }
    }
    return ''; // use external default escaping
  },
});

// figure + figcaption for images with alt text (mdnice behavior)
md.renderer.rules.image = (tokens, idx) => {
  const t = tokens[idx];
  const src = t.attrGet('src') || '';
  const alt = t.content || t.attrGet('alt') || '';
  const img = `<img src="${src}" alt="${alt}">`;
  return alt ? `<figure>${img}<figcaption>${alt}</figcaption></figure>` : img;
};

const CSS = fs.readFileSync(path.join(__dirname, 'theme-normal.css'), 'utf8');

/** Available themes: every engine/theme-*.css file (name = filename without prefix/suffix). */
function listThemes() {
  return fs
    .readdirSync(__dirname)
    .filter((f) => /^theme-[a-z0-9-]+\.css$/i.test(f))
    .map((f) => f.replace(/^theme-/, '').replace(/\.css$/, ''));
}

function themeCss(theme) {
  const name = /^[a-z0-9-]+$/i.test(theme || '') ? theme : 'normal';
  const file = path.join(__dirname, `theme-${name}.css`);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : CSS;
}

function imgToDataUri(dir, src) {
  if (!/\.(png|jpe?g|gif|webp)$/i.test(src)) return null;
  const p = path.resolve(dir, src);
  if (!fs.existsSync(p)) return null;
  const ext = path.extname(p).slice(1).toLowerCase();
  const mime = ext === 'jpg' ? 'jpeg' : ext;
  return `data:image/${mime};base64,${fs.readFileSync(p).toString('base64')}`;
}

function inlineImages(src, dir) {
  return src.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m, alt, target) => {
    const t = target.trim().split(/\s+/)[0];
    const uri = imgToDataUri(dir, t);
    return uri ? `![${alt}](${uri})` : m;
  });
}

function extractTitle(src) {
  const m = /^#\s+(.+)$/m.exec(src);
  return m ? m[1].trim() : '';
}

function extractDigest(src) {
  // first non-heading, non-image, non-quote paragraph, plain text, <=100 chars
  const lines = src.split(/\r?\n/);
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (/^#{1,6}\s/.test(t)) continue;
    if (/^>/.test(t)) continue;
    if (/^!\[/.test(t)) continue;
    if (/^([-*_])\s*\1\s*\1/.test(t) && t.length < 10) continue; // hr
    const plain = t.replace(/[*_`~]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    if (plain.length > 20) return plain.slice(0, 100);
  }
  return '';
}

function convert(mdPath, theme) {
  const dir = path.dirname(mdPath);
  const raw = fs.readFileSync(mdPath, 'utf8');
  const src = inlineImages(raw, dir);
  const body = md.render(src);
  return juice.inlineContent(body, themeCss(theme));
}

function convertWithMeta(mdPath, theme) {
  const raw = fs.readFileSync(mdPath, 'utf8');
  return {
    html: convert(mdPath, theme),
    title: extractTitle(raw),
    digest: extractDigest(raw),
    author: '',
  };
}

module.exports = { convert, convertWithMeta, extractTitle, extractDigest, inlineImages, imgToDataUri, listThemes };

if (require.main === module) {
  const [, , inPath, outPath, themeArg] = process.argv;
  if (!inPath || !outPath) {
    console.error('usage: node convert.js <in.md> <out.html> [theme]   (metadata printed to stdout as JSON)');
    process.exit(1);
  }
  const meta = convertWithMeta(inPath, themeArg);
  fs.writeFileSync(outPath, meta.html, 'utf8');
  console.log(JSON.stringify({ title: meta.title, digest: meta.digest, out: outPath }));
}
