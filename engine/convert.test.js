// mp-publisher/engine/convert.test.js  (node:test)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { convert, convertWithMeta, extractTitle, extractDigest, inlineImages } = require('./convert');

function tmpFixture(name, content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpconv-'));
  const f = path.join(dir, name);
  fs.writeFileSync(f, content, 'utf8');
  return { dir, f };
}

test('basic blocks get inline styles', () => {
  const { f } = tmpFixture('a.md', '# 标题\n\n段落一 **加粗** 文字。\n\n> 引用块\n');
  const html = convert(f);
  assert.ok(/<h1[^>]*style=/.test(html), 'h1 has inline style');
  assert.ok(/<p[^>]*style=/.test(html), 'p has inline style');
  assert.ok(/<blockquote[^>]*style=/.test(html), 'blockquote has inline style');
  assert.ok(/letter-spacing/.test(html), 'letter-spacing applied');
});

test('code block gets highlighted tokens and pre style', () => {
  const { f } = tmpFixture('a.md', '```python\ndef check(name):\n    return "ok " + name\n```\n');
  const html = convert(f);
  assert.ok(/<pre[^>]*style=/.test(html), 'pre has style');
  assert.ok(/hljs-keyword/.test(html), 'keyword token present');
  assert.ok(/hljs-string/.test(html), 'string token present');
});

test('local image becomes data uri, remote untouched, alt becomes figcaption', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mpconv-'));
  const png = path.join(dir, 'pic.png');
  // 1x1 red png
  fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const md = '![说明文字](pic.png)\n\n![远程](https://example.com/x.png)\n';
  const src = inlineImages(md, dir);
  assert.ok(src.includes('data:image/png;base64,'), 'local image inlined');
  assert.ok(src.includes('https://example.com/x.png'), 'remote untouched');
  const { f } = tmpFixture('a.md', md);
  const html = convert(f);
  assert.ok(/<figcaption[^>]*>说明文字<\/figcaption>/.test(html), 'figcaption from alt');
});

test('table renders with borders, no width on table', () => {
  const { f } = tmpFixture('a.md', '| a | b |\n|---|---|\n| 1 | 2 |\n');
  const html = convert(f);
  assert.ok(/<table[^>]*style=/.test(html), 'table styled');
  assert.ok(!/width:\s*100%/.test(html), 'no width 100% on table (mp overflow warning)');
});

test('metadata extraction', () => {
  const { f } = tmpFixture('a.md', '# 系列名·第一篇：主题——副标题\n\n这是第一段摘要候选内容，超过二十个字的样子，用来测试摘要截取逻辑是否正确工作。\n\n# 第二个标题\n\n正文继续。\n');
  const m = convertWithMeta(f);
  assert.strictEqual(m.title, '系列名·第一篇：主题——副标题');
  assert.ok(m.digest.startsWith('这是第一段摘要候选内容'), 'digest from first para');
  assert.ok(m.digest.length <= 100, 'digest capped');
});
