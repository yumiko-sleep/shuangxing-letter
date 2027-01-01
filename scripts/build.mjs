/**
 * 把 css/fonts.css + css/style.css 内联进 index.html（关键渲染路径 CSS 零请求）。
 * 修改 CSS 后运行：node scripts/build.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexPath = path.join(root, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const fonts = fs
  .readFileSync(path.join(root, 'css', 'fonts.css'), 'utf8')
  .replace(/\.\.\/vendor\/fonts\//g, './vendor/fonts/');
const style = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

const pattern = /<!-- INLINE_CSS_START -->[\s\S]*?<!-- INLINE_CSS_END -->/;
if (!pattern.test(html)) throw new Error('index.html 缺少 INLINE_CSS markers');

const block = [
  '<!-- INLINE_CSS_START -->',
  '  <!-- 内联自 css/fonts.css + css/style.css（由 scripts/build.mjs 生成） -->',
  '  <style>',
  fonts.trim(),
  '',
  style.trim(),
  '  </style>',
  '  <!-- INLINE_CSS_END -->',
].join('\n');

html = html.replace(pattern, block);
fs.writeFileSync(indexPath, html);
console.log(`[build] inline CSS ok · index.html ${Buffer.byteLength(html)} bytes · style ${Buffer.byteLength(style)} bytes`);
