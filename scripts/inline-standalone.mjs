// מכניס את קובץ ה־JS וקובץ ה־CSS של build-standalone לתוך index.html אחד: standalone/index.html.
// בלי הפניה לקבצים חיצוניים: האייקון מוטמע כ־data:, וה־manifest מוסר (קובץ יחיד לא מותקן כ־PWA).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const src = join(root, 'build-standalone');
const outDir = join(root, 'standalone');
let html = readFileSync(join(src, 'index.html'), 'utf8');
const assets = readdirSync(join(src, 'assets'));
const js = assets.filter((f) => f.endsWith('.js'));
const css = assets.filter((f) => f.endsWith('.css'));
if (js.length !== 1 || css.length !== 1) throw new Error(`expected one js and one css, got ${assets.join(', ')}`);

const code = readFileSync(join(src, 'assets', js[0]), 'utf8').replace(/<\/script/gi, '<\\/script');
const style = readFileSync(join(src, 'assets', css[0]), 'utf8').replace(/<\/style/gi, '<\\/style');
const scriptHash = createHash('sha256').update(code).digest('base64');
const icon = `data:image/svg+xml;base64,${readFileSync(join(root, 'public/icons/icon.svg')).toString('base64')}`;
const csp = `default-src 'none'; connect-src 'none'; img-src data: blob:; font-src data:; media-src data: blob:; style-src 'unsafe-inline'; script-src 'sha256-${scriptHash}'; base-uri 'none'; form-action 'none'`;

const scriptTag = /<script type="module" crossorigin src="\.\/assets\/[^"]+\.js"><\/script>\s*/;
const styleTag = /<link rel="stylesheet" crossorigin href="\.\/assets\/[^"]+\.css">\s*/;
if (!scriptTag.test(html) || !styleTag.test(html)) throw new Error('script or stylesheet tag not found in index.html');
html = html
  .replace(scriptTag, '')
  .replace(styleTag, '')
  .replace(/\s*<link rel="manifest"[^>]*>/, '')
  .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
  .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/svg+xml" href="${icon}" />`)
  .replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`)
  ;
// בדיקה: לא נשארה שום הפניה לקובץ חיצוני – במעטפת ה־HTML, ב־CSS (url) ובקוד (import דינמי)
const refs = [...html.matchAll(/(?:src|href)="(?!data:|#)([^"]+)"/g)].map((m) => m[1]);
const urls = [...style.matchAll(/url\((?!["']?(?:data:|#))([^)]+)\)/g)].map((m) => m[1]);
const imports = [...code.matchAll(/\bimport\(\s*["'`]([^"'`]+)/g)].map((m) => m[1]);
if (refs.length || urls.length || imports.length) throw new Error(`external references left: ${[...refs, ...urls, ...imports].join(', ')}`);
html = html
  .replace('</head>', () => `    <style>${style}</style>\n  </head>`)
  .replace('</body>', () => `    <script type="module">${code}</script>\n  </body>`);

// הפונטים מוטמעים בקובץ, ולכן גם רישיונות ה־OFL שלהם נכנסים אליו (כהערה)
const licenses = ['Heebo-OFL.txt', 'JetBrainsMono-OFL.txt'].map((f) => readFileSync(join(root, 'public/licenses', f), 'utf8').replace(/--/g, '- -')).join('\n\n');
html = html.replace('</html>', () => `<!--\nFonts: Heebo and JetBrains Mono, embedded under the SIL Open Font License 1.1:\n\n${licenses}\n-->\n</html>`);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'index.html'), html);
console.log(`standalone/index.html – ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
