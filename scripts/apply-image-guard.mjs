// Every public page loads /js/image-guard.js, and article photos are not links to the bare image file.
//   node scripts/apply-image-guard.mjs           add what is missing (the version follows the script's content)
//   node scripts/apply-image-guard.mjs --check   fail if a page is missing it
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';

const version = createHash('sha256').update(await readFile('js/image-guard.js')).digest('hex').slice(0, 10);
const tag = `<script src="/js/image-guard.js?v=${version}" defer></script>`;
const pages = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '*.html'], {encoding: 'utf8', maxBuffer: 1 << 26})
  .split('\0').filter(path => path && !/^(TIL|Temp|docs|cloudflare|node_modules)\/|^naver/.test(path));
const changed = [];
for (const path of new Set(pages)) {
  const html = await readFile(path, 'utf8');
  if (/http-equiv=["']?refresh/i.test(html) || !/<\/body>/i.test(html)) continue;
  let next = html.includes('/js/image-guard.js')
    ? html.replace(/<script src="\/js\/image-guard\.js[^"]*" defer><\/script>/g, tag)
    : html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => tag + '\n</body>');
  if (/^(en\/)?archive\/[^/]+\//.test(path))
    next = next.replace(/<a\b[^>]*\bhref="[^"]+\.(?:webp|png|jpe?g|gif|avif)(?:\?[^"]*)?"[^>]*>\s*(<img\b[^>]*>)\s*<\/a>/gi, '$1');
  if (next !== html) { changed.push(path); if (!process.argv.includes('--check')) await writeFile(path, next); }
}
if (process.argv.includes('--check') && changed.length) {
  console.error('이미지 저장 차단이 빠졌거나 오래된 페이지:\n' + changed.join('\n'));
  process.exit(1);
}
console.log(`image guard ${version}: ${changed.length} pages updated`);
