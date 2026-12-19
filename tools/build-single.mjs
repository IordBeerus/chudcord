// Rebuilds Single File ChudCord.html from index.html, css/style.css, the scripts in
// index.html order and the bundled Apple Color Emoji font (inlined as data URIs).
// Usage: node tools/build-single.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const outPath = path.join(root, 'Single File ChudCord.html');
const checkOnly = process.argv.includes('--check');

let html = read('index.html');
const fav = fs.readFileSync(path.join(root, 'assets/favicon.svg'));
let css = read('css/style.css');

// Inline the Apple Color Emoji webfont so the single file works offline.
const fontPath = 'assets/fonts/apple-emoji/AppleColorEmoji.woff2';
const fontB64 = fs.readFileSync(path.join(root, fontPath)).toString('base64');
const fontRef = 'url("../assets/fonts/apple-emoji/AppleColorEmoji.woff2") format("woff2")';
if (!css.includes(fontRef)) throw new Error('emoji font @font-face not found in css/style.css');
css = css.replace(fontRef, () => `url("data:font/woff2;base64,${fontB64}") format("woff2")`);
css = css.replace('font-display:swap}\n:root{', 'font-display:block}\n:root{');

const scripts = [...html.matchAll(/<script src="(js\/[^"?]+)(?:\?[^"]*)?"><\/script>\n?/g)].map((m) => m[1]);
if (scripts[0] !== 'js/config.js') throw new Error('index.html must load js/config.js first');
const files = scripts.map((p) => read(p));
const strip = (t) => t.replace(/^\s*'use strict';\s*\n/, '');
const bundle = files[0].trimEnd() + "\n(() => {\n'use strict';\n\n" + files.slice(1).map(strip).join('\n') + '\n})();\n';
if (bundle.includes('</script')) throw new Error('script bundle contains </script');
new Function(bundle);

const oldDesc = '<meta name="description" content="ChudCord Web: an unofficial, fan-made chat client demo. Works offline; nothing leaves your browser.">';
const newDesc = '<meta name="description" content="ChudCord Web: an unofficial, fan-made, single-file chat client demo. Works offline; nothing leaves your browser.">';
if (!html.includes(oldDesc)) throw new Error('meta description not found in index.html');
html = html.replace(oldDesc, newDesc);
const iconLink = '<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">';
if (!html.includes(iconLink)) throw new Error('favicon link not found in index.html');
html = html.replace(iconLink, () => `<link rel="icon" href="data:image/svg+xml;base64,${fav.toString('base64')}" type="image/svg+xml">`);
const cssLink = /<link rel="stylesheet" href="css\/style\.css(?:\?[^"]*)?">/;
if (!cssLink.test(html)) throw new Error('stylesheet link not found in index.html');
html = html.replace(cssLink, () => `<style>\n${css}\n</style>`);
html = html.replace(/<script src="js\/[^"?]+(?:\?[^"]*)?"><\/script>\n?/g, '');
const marker = '<style id="quickCss"></style>\n';
if (!html.includes(marker)) throw new Error('quickCss marker not found in index.html');
html = html.replace(marker, () => `${marker}<script>\n${bundle}\n</script>\n`);
if (html.includes('src="js/') || html.includes('href="css/') || html.includes(fontPath + '"')) throw new Error('external local reference left in single file');

if (checkOnly) {
  const cur = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
  if (cur === html) { console.log('Single File ChudCord.html is up to date'); process.exit(0); }
  console.error('Single File ChudCord.html is out of date. Run: npm run build:single');
  process.exit(1);
}
fs.writeFileSync(outPath, html);
console.log(`Single File ChudCord.html written: ${html.length} chars, ${scripts.length} scripts, font base64 ${fontB64.length} chars`);
