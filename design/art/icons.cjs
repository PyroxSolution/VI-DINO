// The icon in every size and place it is used, drawn from the mascot's head (design/art/source/mark.webp):
//
//   node design/art/icons.cjs
//
//   cli/vidino.ico                    vidino.exe, its window, the taskbar and the installer (16 to 256 px)
//   launcher/art/logo.webp            the launcher's side menu
//   web/public/icon-*.png, art/logo.webp   the page's tab, a phone's home screen and the page's side menu
//   design/screenshots/icon.png       to look at
//
// It needs `sharp`, like export.cjs beside it. The tile is a sunset in four flat bands; up to 40 px the head is bigger,
// so the sunglasses still read in a taskbar.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sharp = require(process.env.SHARP || 'sharp');

const ROOT = path.join(__dirname, '..', '..');
const SIDE = 1024;
// [colour, where the band ends, in parts of a hundred]
const BANDS = [['#ffe6cb', 36], ['#ffc897', 60], ['#ff9d57', 80], ['#d9581a', 100]];
const EDGE = '#fff0de';

// `whole`: to the corners and without an edge, for the systems that round it themselves.
const tile = (whole) => {
  let top = 0;
  const bands = BANDS.map(([colour, end]) => {
    const y = top * SIDE / 100, h = (end - top) * SIDE / 100 + 1; // one pixel over the next: no seam between them
    top = end;
    return `<rect x="0" y="${y}" width="${SIDE}" height="${h}" fill="${colour}"/>`;
  }).join('');
  const shape = whole ? bands : `<clipPath id="tile"><rect x="4" y="4" width="${SIDE - 8}" height="${SIDE - 8}" rx="232"/></clipPath>
    <g clip-path="url(#tile)">${bands}</g>
    <rect x="10" y="10" width="${SIDE - 20}" height="${SIDE - 20}" rx="226" fill="none" stroke="${EDGE}" stroke-width="12"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}">${shape}</svg>`);
};

// The whole icon at 1024 px: `head` is the head's width, `down` how far under the middle it sits.
async function icon(head, down, whole = false) {
  const mark = await sharp(path.join(__dirname, 'source', 'mark.webp')).resize(head, head, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  return sharp(tile(whole)).composite([{ input: mark.data, left: Math.round((SIDE - mark.info.width) / 2), top: Math.round((SIDE - mark.info.height) / 2) + down }]).png().toBuffer();
}

// An .ico whose pictures are PNG files, as Windows has taken them since Vista.
function ico(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(pictures.length, 4);
  let at = head.length;
  pictures.forEach(({ side, png }, i) => {
    const o = 6 + 16 * i;
    head[o] = head[o + 1] = side === 256 ? 0 : side;
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(at, o + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...pictures.map((p) => p.png)]);
}

(async () => {
  const big = await icon(880, 26), small = await icon(980, 30);
  const at = (side) => sharp(side > 40 ? big : small).resize(side, side, { kernel: 'lanczos3' });
  const write = (file, bytes) => { fs.writeFileSync(path.join(ROOT, file), bytes); console.log(`${file}  ${(bytes.length / 1024).toFixed(1)} KB`); };
  const png = (side) => at(side).png({ compressionLevel: 9 }).toBuffer(); // full colour with alpha: what an .ico takes
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  write('cli/vidino.ico', ico(await Promise.all(sizes.map(async (side) => ({ side, png: await png(side) })))));
  const logo = await at(128).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer();
  write('launcher/art/logo.webp', logo);
  write('web/public/art/logo.webp', logo);
  write('web/public/icon-32.png', await png(32));
  write('web/public/icon-180.png', await sharp(await icon(860, 26, true)).resize(180, 180).png({ compressionLevel: 9 }).toBuffer()); // iOS rounds it
  write('web/public/icon-192.png', await png(192));
  write('design/screenshots/icon.png', await png(512));
})().catch((e) => { console.error(e); process.exit(1); });
