// אריזת המסירה (סעיף 14) לתיקיית release:
//   aluf-hakefel-source.zip  – פרויקט המקור (בלי node_modules ובלי תוצרי בנייה)
//   aluf-hakefel-netlify.zip – תוכן dist, עם index.html בשורש
//   standalone/index.html    – הקובץ היחיד
//   parent-guide.html        – הוראות להורים
//   final-report.md          – דוח הסיום
// דורש את הפקודה zip (קיימת במק ובלינוקס). לא מפרסם שום דבר.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'release');
for (const need of ['dist/index.html', 'dist/sw.js', 'standalone/index.html']) {
  if (!existsSync(join(root, need))) throw new Error(`${need} missing – run npm run build and npm run build:standalone first`);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'standalone'), { recursive: true });

const zip = (cwd, file, args) => execFileSync('zip', ['-q', '-r', '-X', file, ...args], { cwd, stdio: 'inherit' });

zip(join(root, 'dist'), join(out, 'aluf-hakefel-netlify.zip'), ['.']);

const exclude = ['node_modules/*', 'dist/*', 'standalone/*', 'build-standalone/*', 'release/*', 'test-results/*', 'playwright-report/*', '.git/*', '*.zip', '*.tsbuildinfo', '.DS_Store'];
zip(root, join(out, 'aluf-hakefel-source.zip'), ['.', '-x', ...exclude]);

copyFileSync(join(root, 'standalone/index.html'), join(out, 'standalone/index.html'));
copyFileSync(join(root, 'docs/parent-guide.html'), join(out, 'parent-guide.html'));
copyFileSync(join(root, 'docs/final-report.md'), join(out, 'final-report.md'));

for (const f of ['aluf-hakefel-source.zip', 'aluf-hakefel-netlify.zip', 'standalone/index.html', 'parent-guide.html', 'final-report.md']) {
  console.log(`release/${f} – ${(statSync(join(out, f)).size / 1024).toFixed(0)} KB`);
}
