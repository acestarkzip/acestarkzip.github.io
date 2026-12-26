// Stamp archive photos with the gallery watermark (same lockup, 80% opacity, 200% scale), into the public files themselves.
//   npm install --no-save sharp && node scripts/watermark-archive.mjs   stamp every photo that is not in the manifest yet
//   node scripts/watermark-archive.mjs --check                          fail if an unstamped photo is about to be published (no dependencies)
// The "Protect archive photos" workflow runs this for every push, so new articles need no manual step.
// To leave a photo unstamped (someone else's work, or our name is already printed on it), add it to "exempt" with the reason
// in the same commit as the photo. "legacy" lists the photos published before 2026-12-19, which stay as they were.
// To choose the spot yourself, add the photo to "place" as [x, y], the centre of the mark from 0 to 1.
// A photo whose content differs from the recorded hash counts as a new original and is stamped again, so never edit a stamped file.
import {createHash} from 'node:crypto';
import {readFile, writeFile, readdir} from 'node:fs/promises';
import {basename, join} from 'node:path';

const ROOT = 'images/articles', MANIFEST = 'data/archive-watermark.json', LOCKUP = 'scripts/assets/watermark-lockup.png';
const OPACITY = 0.8, SCALE = 2;
const LOGO_RATIO = 180 / 501; // logo height ÷ lockup width in LOCKUP
const manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
const sha = buffer => createHash('sha256').update(buffer).digest('hex').slice(0, 32);

const files = [];
for (const dir of (await readdir(ROOT, {withFileTypes: true})).filter(d => d.isDirectory()).map(d => d.name).sort())
  for (const name of (await readdir(join(ROOT, dir))).sort())
    if (/\.(webp|png|jpe?g|gif|avif)$/i.test(name)) files.push(dir + '/' + name);
const present = new Set(files);
// "photo-480.webp" is a small copy of "photo.webp" only when that larger file exists.
const masterOf = file => {
  const master = file.replace(/-\d{3,4}(\.\w+)$/, '$1');
  return master !== file && present.has(master) ? master : file;
};

const skipped = new Set([...Object.keys(manifest.exempt), ...manifest.legacy]);
const pending = new Set();
for (const file of files) {
  const master = masterOf(file);
  if (skipped.has(master)) continue;
  if (manifest.stamped[file] !== sha(await readFile(join(ROOT, file)))) pending.add(master);
}
const stale = [...Object.keys(manifest.stamped), ...skipped].filter(file => !present.has(file));

if (process.argv.includes('--check')) {
  for (const file of pending) console.error('워터마크 없음: ' + file);
  for (const file of stale) console.error('목록에만 있고 파일이 없음: ' + file);
  if (pending.size || stale.length) process.exit(1);
  console.log(`archive watermark: ${Object.keys(manifest.stamped).length} files stamped, ${skipped.size} photos left as they are`);
} else {
  const sharp = (await import('sharp')).default;

  // Same proportions as drawWatermark() in cloudflare/admin-worker.js.
  const place = (W, H) => {
    const short = Math.min(W, H);
    let logo = Math.max(14, short * 0.06) * SCALE;
    logo *= Math.min(1, W * 0.42 / (logo / LOGO_RATIO), H * 0.22 / logo);
    return {width: Math.round(logo / LOGO_RATIO), height: Math.round(logo * 184 / 180), margin: Math.round(Math.max(8, short * 0.035))};
  };
  // The gallery always uses the top-left corner. Article photos carry text the reader needs,
  // so move to another corner when it is clearly emptier.
  const corner = async (master, W, H, box) => {
    const w = Math.min(640, W), k = w / W, h = Math.round(H * k);
    const px = await sharp(master).resize(w, h, {fit: 'fill'}).flatten({background: '#000'}).greyscale().raw().toBuffer();
    const bw = Math.round(box.width * k), bh = Math.round(box.height * k), m = Math.round(box.margin * k);
    let best = null;
    for (const [name, x0, y0, weight] of [['tl', m, m, 0.8], ['br', w - m - bw, h - m - bh, 1], ['tr', w - m - bw, m, 1], ['bl', m, h - m - bh, 1]]) {
      let sum = 0, n = 0;
      for (let y = Math.max(0, y0); y < Math.min(h - 1, y0 + bh); y++)
        for (let x = Math.max(0, x0); x < Math.min(w - 1, x0 + bw); x++, n++)
          sum += Math.abs(px[y * w + x] - px[y * w + x + 1]) + Math.abs(px[y * w + x] - px[(y + 1) * w + x]);
      const score = (sum / Math.max(1, n) + 0.5) * weight;
      if (!best || score < best.score) best = {name, score};
    }
    return best.name;
  };

  // Saved after every photo, so an interrupted run never stamps one twice. Lines of deleted photos are dropped.
  const save = () => {
    const live = object => Object.fromEntries(Object.entries(object).filter(([file]) => present.has(file)).sort(([a], [b]) => a < b ? -1 : 1));
    return writeFile(MANIFEST, JSON.stringify({place: live(manifest.place), exempt: live(manifest.exempt), legacy: manifest.legacy.filter(file => present.has(file)), stamped: live(manifest.stamped)}, null, 1) + '\n');
  };

  for (const master of [...pending].sort()) {
    const path = join(ROOT, master);
    let source = await readFile(path);
    if ((await sharp(source).metadata()).orientation > 1) source = await sharp(source).autoOrient().toBuffer(); // phone photos
    const family = files.filter(file => masterOf(file) === master);
    const animated = /\.gif$/i.test(master);
    const meta = await sharp(source, {animated}).metadata();
    const W = meta.width, H = meta.pageHeight ?? meta.height, box = place(W, H), spot = manifest.place[master], at = spot ? 'set' : await corner(source, W, H, box);
    const lockup = await sharp(LOCKUP).resize(box.width, box.height, {fit: 'fill'}).ensureAlpha().linear([1, 1, 1, OPACITY], [0, 0, 0, 0]).png().toBuffer();
    const left = spot ? Math.round(W * spot[0] - box.width / 2) : at[1] === 'l' ? box.margin : W - box.margin - box.width;
    const top = spot ? Math.round(H * spot[1] - box.height / 2) : at[0] === 't' ? box.margin : H - box.margin - box.height;
    if (animated) {
      const page = await sharp({create: {width: W, height: H, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}}}).composite([{input: lockup, left, top}]).png().toBuffer();
      await writeFile(path, await sharp(source, {animated}).composite([{input: page, tile: true, left: 0, top: 0}]).gif({effort: 10, loop: meta.loop, delay: meta.delay, interFrameMaxError: 4}).toBuffer());
    } else {
      // Already stamped, only a smaller copy is new: rebuild the copies from the stamped photo.
      const done = manifest.stamped[master] === sha(source);
      const stamped = done ? source : await sharp(source).keepIccProfile().composite([{input: lockup, left, top}]).png().toBuffer();
      for (const file of family) {
        if (done && file === master) continue;
        const target = join(ROOT, file), {width, height, format} = await sharp(await readFile(target)).metadata();
        let image = sharp(stamped).keepIccProfile();
        if (width !== W) image = image.resize(width, height, {fit: 'fill'});
        image = format === 'png' ? image.png({compressionLevel: 9, palette: true, quality: 95})
          : format === 'jpeg' ? image.jpeg({quality: 86, mozjpeg: true}) : image.webp({quality: width >= 1200 ? 88 : 84, effort: 6});
        await writeFile(target, await image.toBuffer());
      }
    }
    for (const file of family) manifest.stamped[file] = sha(await readFile(join(ROOT, file)));
    console.log(at, basename(master), family.length);
    await save();
  }
  await save();
}
