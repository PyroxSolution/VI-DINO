// The pictures of the launcher's window: design/screenshots/launcher.png (the README's), design/previews/join.png (what is
// seen between Connect and the game) and the ones of the web page (web/public/shots), in each of its languages; and
// "share", what a chat shows for a link to the page (web/public/share.<language>.jpg). The window's are taken from the real page (launcher/) with the sample servers
// below, in Edge or Chrome without a window, so they can be made again after any change of its look:
//
//   node design/shots.mjs              every picture
//   node design/shots.mjs servers,host only these views
//
// Needs Node 22 or newer, and Edge or Chrome (BROWSER=<path> for another place). Nothing is installed, and nothing
// is asked to the internet: the page is served from this folder, and every other address is blocked.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'web', 'public', 'shots');
const VERSION = /^version = "(.+?)"/m.exec(readFileSync(join(ROOT, 'cli', 'Cargo.toml'), 'utf8'))[1];
const WIDTH = 1440, HEIGHT = 860;
const only = (process.argv[2] || '').split(',').filter(Boolean);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the page, from this folder ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  if (req.url.startsWith('/share/')) { res.writeHead(200, { 'Content-Type': TYPES['.html'] }).end(share(req.url.slice(7))); return; }
  const file = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || !extname(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const HOST = `http://127.0.0.1:${server.address().port}`;

// ---- the browser, over its debugging protocol ----
const browser = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
if (!browser) throw new Error('No Edge or Chrome found: BROWSER=<path> node design/shots.mjs');
const profile = mkdtempSync(join(tmpdir(), 'vidino-shots-'));
const child = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars',
  '--force-color-profile=srgb', `--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const endpoint = await new Promise((resolve, reject) => {
  let text = '';
  child.stderr.on('data', (d) => { text += d; const m = /DevTools listening on (ws:\S+)/.exec(text); if (m) resolve(m[1]); });
  child.on('exit', () => reject(new Error(`The browser closed: ${text.slice(-400)}`)));
});
const ws = new WebSocket(endpoint);
await new Promise((r) => { ws.onopen = r; });
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data), w = waiting.get(m.id);
  if (w) { waiting.delete(m.id); if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result); }
};
const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  waiting.set(++id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});
const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
const page = (method, params) => call(method, params, sessionId);
const run = async (js) => {
  const r = await page('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
await page('Page.enable');

// ---- what the window shows ----
const art = (name) => `${HOST}/web/public/art/${name}.webp`;
const TEXT = {
  en: { desc: 'Roleplay for everyone: jobs, houses and proximity voice. Bring your character or make one when you arrive.', night: 'races every night · leaderboard', beach: 'free cars · events every hour', friends: 'ours, at home', swamp: 'swamp · survival', town: 'serious roleplay', mine: 'Alex and friends' },
  es: { desc: 'Roleplay para todos: trabajos, casas y voz por proximidad. Trae tu personaje o créalo al llegar.', night: 'carreras cada noche · clasificación', beach: 'autos gratis · eventos cada hora', friends: 'el nuestro, en casa', swamp: 'pantano · supervivencia', town: 'roleplay serio', mine: 'Alex y amigos' },
};
// The addresses are the ones kept for documentation (RFC 5737): no real server.
const servers = (t) => {
  const s = (o) => ({ public: true, from: 'public', version: VERSION, otherVersion: false, who: [], resources: [], ...o });
  const cars = (n) => Array(n).fill('x');
  return [
    s({ id: 'sunset', name: 'Sunset Roleplay', official: false, region: 'ES', icon: art('servers'), banner: 'x', photo: art('cover'), addr: '203.0.113.7:7788', sub: '203.0.113.7:7788 · internet', mode: 'rp', players: 86, slots: 128, ping: 24, fav: true, recent: true, description: t.desc,
      resources: ['chat', 'voice', 'oxmysql', 'jobs', 'garages', ...cars(18)], who: [{ name: 'Alex', ping: 18 }, { name: 'Lucia', ping: 24 }, { name: 'Mateo', ping: 31 }, { name: 'Sofia', ping: 40 }] }),
    s({ id: 'drift', name: 'Night Drift Club', region: 'MX', icon: art('join'), banner: 'x', photo: art('cover'), addr: '203.0.113.21:7788', sub: t.night, mode: 'races', players: 41, slots: 64, ping: 38 }),
    s({ id: 'beach', name: 'Freeroam Beach', region: 'BR', icon: art('together'), addr: '203.0.113.9:7788', sub: t.beach, mode: 'free', players: 32, slots: 32, ping: 57 }),
    s({ id: 'friends', name: 'Friends Only', region: 'AR', icon: art('community'), addr: '198.51.100.4:7788', sub: t.friends, mode: 'free', players: 6, slots: 16, ping: 12, locked: true, fav: true, manual: '198.51.100.4:7788' }),
    s({ id: 'swamp', name: 'Grassland Survival', region: 'US', icon: art('world'), addr: '198.51.100.2:7788', sub: t.swamp, mode: 'Survival', players: 18, slots: 40, ping: 96 }),
    s({ id: 'town', name: 'Harbor Town', region: 'DE', icon: art('voice'), addr: '198.51.100.31:7788', sub: t.town, mode: 'rp', players: 27, slots: 64, ping: 121 }),
    s({ id: 'local', public: false, name: t.mine, addr: '127.0.0.1:7788', sub: '127.0.0.1:7788', mode: 'free', players: 3, slots: 32, ping: 0, local: true, from: 'scan' }),
  ];
};
const hosting = (t) => ({ running: true, name: t.mine, addr: '0.0.0.0:7788', port: 7788, uptime: 5072, log: [`VI-DINO server "${t.mine}" ${VERSION} on 0.0.0.0:7788`, 'started resource chat', 'started resource playerlist', 'started resource playernames', 'started resource playerblips', 'started resource voice', 'Lucia joined (1/32)', 'Mateo joined (2/32)', 'Sofia joined (3/32)'] });
const hub = () => {
  const cover = (name) => `/${name}.webp`; // from `base`, below
  const r = (x) => ({ kind: 'server', personal: false, official: false, downloads: 0, tags: [], dependencies: [], minVimp: '', installed: null, own: false, ensured: false, size: 120000, ...x });
  return [
    r({ name: 'speedometer', title: 'Speedometer', summary: { en: 'A sports car speedometer: speed, revs, gear and the car\'s health.', es: 'Un velocímetro deportivo: velocidad, revoluciones, marcha y estado del auto.' }, official: true, downloads: 412, tags: ['hud'], version: '1.0.5', installed: '1.0.5', ensured: true, cover: cover('scripts') }),
    r({ name: 'oxmysql', title: 'oxmysql', summary: { en: 'Resources save their data without a MySQL server.', es: 'Los recursos guardan sus datos sin un servidor MySQL.' }, official: true, downloads: 380, tags: ['database'], version: '2.0.0-vidino', installed: '2.0.0-vidino', ensured: true, cover: cover('host') }),
    r({ name: 'trainer', title: 'Trainer', summary: { en: 'Spawn cars, change the weather and teleport: for your own test server.', es: 'Crea autos, cambia el clima y teletranspórtate: para tu servidor de pruebas.' }, official: true, downloads: 290, version: '1.1.0', cover: cover('servers') }),
    r({ name: 'car-dealer', title: 'Car Dealer', summary: { en: 'Buy and sell cars at the city\'s dealerships.', es: 'Compra y vende autos en los concesionarios de la ciudad.' }, downloads: 57, tags: ['economy'], version: '0.4.1', dependencies: ['oxmysql'], cover: cover('join') }),
    r({ name: 'radio', title: 'Radio', summary: { en: 'Talk with your crew on a private channel.', es: 'Habla con tu grupo en un canal privado.' }, downloads: 33, tags: ['voice'], version: '0.9.0', cover: cover('voice') }),
    r({ name: 'sunset-theme', title: 'Sunset', kind: 'theme', personal: true, summary: { en: 'Warm orange colours for VI-DINO\'s chat and lists.', es: 'Colores naranjas para el chat y las listas de VI-DINO.' }, downloads: 12, version: '1.0.0', cover: cover('cover') }),
  ];
};

// Opens the window in a language, with the data above and no version waiting.
async function open(lang) {
  const t = TEXT[lang];
  await page('Page.navigate', { url: `${HOST}/launcher/index.html?lang=${lang}` });
  await wait(900);
  await run(`(async () => {
    document.head.insertAdjacentHTML('beforeend', '<style>*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}</style>');
    // The page's own sample, taken once and kept, with these servers in it; what the page asks for later is not answered.
    const state = window.vidino.state; let base = null;
    window.vidino.state = (e) => { base = e; };
    await new Promise((r) => setTimeout(r, 400));
    document.querySelector('#btn-refresh').click(); await new Promise((r) => setTimeout(r, 500));
    window.__shot = (more = {}) => state({ ...base, clientVersion: '${VERSION}', servers: ${JSON.stringify(servers(t))}, publicList: { open: true, tried: true, count: 6, error: null },
      host: { ...base.host, name: ${JSON.stringify(t.mine)}, lan: true, ensure: ['chat', 'playerlist', 'playernames', 'playerblips', 'voice', 'pvp'], available: ['admin', 'chat', 'playerblips', 'playerlist', 'playernames', 'pvp', 'spawnmanager', 'voice'] }, ...more });
    window.__shot();
    window.vidino.update({ status: 'current', current: '${VERSION}', latest: '${VERSION}', mode: 'auto', channel: 'stable' });
    window.vidino.news({ off: false, tried: true, error: null, items: [] });
    document.querySelector('#rows tr[data-id="sunset"]').click();
  })()`);
}
const VIEWS = {
  servers: async () => run(`document.querySelector('#nav a[data-view="all"]').click()`),
  host: async (t) => {
    await run(`document.querySelector('#nav a[data-view="host"]').click(); window.__shot({ hosting: ${JSON.stringify(hosting(t))} })`);
  },
  resources: async (t, lang) => {
    const list = hub().map((r) => ({ ...r, summary: r.summary[lang] }));
    await run(`document.querySelector('#nav a[data-view="resources"]').click()`);
    await wait(500);
    await run(`window.vidino.hub({ base: '${HOST}/web/public/art', tried: true, error: null, busy: false, current: '${VERSION}', resdir: '', personal: '', resources: ${JSON.stringify(list)} })`);
  },
  settings: async () => {
    await run(`document.querySelector('#nav a[data-view="settings"]').click()`);
  },
};
// The page's own title and picture, on a card of 1200 x 630.
function share(lang) {
  const t = JSON.parse(readFileSync(join(ROOT, 'web', 'texts', `${lang}.json`), 'utf8')), pub = `${HOST}/web/public`;
  return `<!doctype html><html lang="${lang}"><meta charset="utf-8"><link rel="stylesheet" href="${pub}/site.css"><style>
    body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: radial-gradient(760px 620px at 84% 52%, rgba(255, 94, 6, .34), transparent 72%), linear-gradient(180deg, #32322f, #232321); }
    .art { position: absolute; right: -26px; top: 72px; width: 660px; } .text { position: absolute; left: 68px; top: 0; bottom: 0; width: 600px; display: flex; flex-direction: column; justify-content: center; gap: 24px; }
    .logo { display: flex; align-items: center; gap: 18px; font: 800 40px var(--title); } .logo img { width: 76px; height: 76px; } .logo em { font-style: normal; color: var(--accent); } h1 { font-size: 74px; } .eyebrow { font-size: 17px; } .eyebrow i { width: 8px; height: 18px; }
  </style><img class="art" src="${pub}/art/hero.webp" alt=""><div class="text"><div class="logo"><img src="${pub}/art/logo.webp" alt=""><span>VI-<em>DINO</em></span></div>
    <h1>${t['hero.title']}<em>${t['hero.accent']}</em></h1><p class="eyebrow"><i></i><i></i><span>${t['hero.free']}</span></p></div></html>`;
}
async function shot(file, format, quality) {
  // The pictures the view asks for, and the fonts, are there before the camera.
  await run(`(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); })()`);
  await wait(500);
  const { data } = await page('Page.captureScreenshot', { format, quality, captureBeyondViewport: false });
  const bytes = Buffer.from(data, 'base64');
  writeFileSync(file, bytes);
  console.log(`${file.slice(ROOT.length + 1).replaceAll(sep, '/')}  ${Math.round(bytes.length / 1024)} KB`);
}
const size = (width, height, scale) => page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });

try {
  mkdirSync(OUT, { recursive: true });
  for (const lang of Object.keys(TEXT)) {
    for (const [name, view] of Object.entries(VIEWS)) {
      if (only.length && !only.includes(name)) continue;
      await size(WIDTH, HEIGHT, 1.5);
      await open(lang);
      await view(TEXT[lang], lang);
      await shot(join(OUT, `${name}.${lang}.webp`), 'webp', 84);
    }
  }
  if (!only.length || only.includes('share')) {
    for (const lang of Object.keys(TEXT)) {
      await size(1200, 630, 1);
      await page('Page.navigate', { url: `${HOST}/share/${lang}` });
      await wait(900);
      await shot(join(ROOT, 'web', 'public', `share.${lang}.jpg`), 'jpeg', 88);
    }
  }
  if (!only.length || only.includes('launcher')) {
    await size(1600, 1000, 1);
    await open('en');
    await VIEWS.servers();
    await shot(join(ROOT, 'design', 'screenshots', 'launcher.png'), 'png');
  }
  if (!only.length || only.includes('join')) {
    await size(1600, 1000, 1);
    await open('en');
    await VIEWS.servers();
    // The page's own sample ends the screen 2.6 s after Connect: the picture is taken before.
    await run(`document.querySelector('.connect').click();
      window.vidino.join({ active: true, step: 'Downloading resources', sub: 'Fetching resource garages', progress: 0.62,
        log: ['Connecting to 203.0.113.7:7788', 'Server: Sunset Roleplay', 'Downloading chat/…', 'Downloading voice/…', 'Downloading jobs/…', 'Downloading garages/…'] })`);
    await shot(join(ROOT, 'design', 'previews', 'join.png'), 'png');
  }
} finally {
  await call('Browser.close').catch(() => {});
  server.close();
  await wait(700);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser still holds a file: Windows clears its temporary folder */ }
}
