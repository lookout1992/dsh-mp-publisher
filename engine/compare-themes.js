// mp-publisher/engine/compare-themes.js
// Render one article in every theme and assemble a single self-contained comparison page.
const fs = require('fs');
const path = require('path');
const MarkdownIt = require('markdown-it');
const juice = require('juice').default || require('juice');
const { inlineImages, listThemes } = require('./convert');

const md = new MarkdownIt({ html: true });
const THEMES = [
  { name: 'techblue', label: '方案 A · 科技蓝 TechBlue', note: '全栈蓝风格：蓝色标题竖线、蓝调代码块与表格——技术文章主流，冷静专业' },
  { name: 'geekblack', label: '方案 B · 极客黑 GeekBlack', note: '黑白灰极简：黑底表头、下划线大标题——程序员受众，硬核克制' },
  { name: 'orangeheart', label: '方案 C · 橙心 OrangeHeart', note: '暖橙活力：橙色下划线标题、暖色引用——阅读轻松，亲和力强' },
  { name: 'normal', label: '方案 D · 微信绿 WeGreen（当前默认）', note: 'mdnice 默认主题风格：绿标标题竖线——微信原生感，最不违和' },
  { name: 'nightpurple', label: '方案 E · 凝夜紫 NightPurple', note: '深邃紫调：紫色强调——深度分析感，适合长文硬核内容' },
];

const article = process.argv[2];
const outPath = process.argv[3] || path.join(__dirname, 'themes-preview.html');
const raw = fs.readFileSync(article, 'utf8');
const src = inlineImages(raw, path.dirname(article));
const body = md.render(src);

const sections = THEMES.map((t) => {
  const css = fs.readFileSync(path.join(__dirname, `theme-${t.name}.css`), 'utf8');
  const html = juice.inlineContent(body, css);
  return `<section class="theme-block" id="${t.name}">
<div class="theme-head"><h2>${t.label}</h2><p>${t.note}</p></div>
<div class="theme-body">${html}</div>
</section>`;
}).join('\n');

const page = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>排版主题对比预览</title>
<style>
body { margin: 0; background: #f0f0f0; font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
.topbar { position: sticky; top: 0; z-index: 9; background: #ffffff; border-bottom: 1px solid #ddd; padding: 10px 16px; }
.topbar h1 { font-size: 16px; margin: 0 0 6px; color: #333; }
.topbar nav a { display: inline-block; margin: 2px 10px 2px 0; padding: 4px 12px; border-radius: 14px; background: #eef; color: #356; text-decoration: none; font-size: 13px; }
.topbar nav a:hover { background: #dde; }
.note { font-size: 12px; color: #888; }
.theme-block { max-width: 720px; margin: 24px auto; background: #fff; border-radius: 10px; box-shadow: 0 1px 6px rgba(0,0,0,.08); overflow: hidden; }
.theme-head { padding: 14px 20px 10px; border-bottom: 1px dashed #ccc; }
.theme-head h2 { margin: 0 0 4px; font-size: 17px; color: #222; }
.theme-head p { margin: 0; font-size: 13px; color: #777; }
.theme-body { padding: 10px 20px 24px; }
img { max-width: 100%; }
pre { overflow-x: auto; }
</style></head><body>
<div class="topbar">
<h1>公众号排版主题对比预览（同一篇文章 · 5 个方向）</h1>
<nav>${THEMES.map((t) => `<a href="#${t.name}">${t.label.split(' ')[0]}${t.label.split(' ')[1] || ''}</a>`).join('')}</nav>
<p class="note">每节 = 同一篇《Clock Skew 双面观》用该主题渲染的真实效果（与公众号最终一致的内联样式）。往下滚动对比，点顶部跳转。</p>
</div>
${sections}
</body></html>`;

fs.writeFileSync(outPath, page, 'utf8');
console.log('written: ' + outPath);
console.log('themes: ' + listThemes().join(', '));