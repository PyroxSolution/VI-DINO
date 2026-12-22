// Crops, scales and compresses the illustrations of design/art/source into the .webp files the launcher shows
// (launcher/art) and the web page shows (web/public/art).
//
//   node design/art/export.cjs            every picture
//   node design/art/export.cjs servers    only these (names separated by commas)
//
// It needs `sharp` (https://sharp.pixelplumbing.com), which this repository does not install: `npm install sharp`
// anywhere above this folder, or SHARP=<path of an installed sharp>.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const sharp = require(process.env.SHARP || 'sharp');

const ROOT = path.join(__dirname, '..', '..');
const SOURCE = path.join(__dirname, 'source');

// folder: [name, longest side in pixels, how: 'art' (cut out: trimmed to what is drawn) or 'scene' (a whole picture)]
const OUT = {
  'launcher/art': [
    ['servers', 420, 'art'], ['host', 420, 'art'], ['resources', 420, 'art'], ['news', 420, 'art'], ['settings', 420, 'art'],
    ['setup', 420, 'art'], ['join', 420, 'art'], ['empty', 300, 'art'], ['update', 160, 'art'], ['cover', 960, 'scene'],
  ],
  'web/public/art': [
    ['hero', 1100, 'art'], ['servers', 560, 'art'], ['host', 560, 'art'], ['resources', 560, 'art'], ['together', 560, 'art'],
    ['voice', 560, 'art'], ['world', 560, 'art'], ['download', 560, 'art'], ['community', 560, 'art'], ['scripts', 560, 'art'],
    ['security', 420, 'art'], ['update', 420, 'art'], ['join', 560, 'art'], ['cover', 1440, 'scene'],
  ],
};
// The mascot's head (mark) is not here: icons.cjs makes the icon with it.

// The masters have a faint haze in the empty parts: anything almost transparent becomes fully so.
async function clean(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) if (data[i] < 20) data[i] = 0;
  return sharp(data, { raw: info }).png().toBuffer();
}

(async () => {
  const only = (process.argv[2] || '').split(',').filter(Boolean);
  for (const [folder, list] of Object.entries(OUT)) {
    const to = path.join(ROOT, folder);
    fs.mkdirSync(to, { recursive: true });
    for (const [name, side, how] of list) {
      if (only.length && !only.includes(name)) continue;
      const from = ['.png', '.webp'].map((x) => path.join(SOURCE, name + x)).find((f) => fs.existsSync(f));
      if (!from) { console.log(`${folder}/${name}: no source picture`); process.exitCode = 1; continue; }
      const img = how === 'art' ? sharp(await clean(from)).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }) : sharp(from);
      const out = path.join(to, `${name}.webp`);
      const r = await img.resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 86, alphaQuality: 92, effort: 6, smartSubsample: true }).toFile(out);
      console.log(`${folder}/${name}.webp  ${r.width}x${r.height}  ${Math.round(r.size / 1024)} KB`);
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
