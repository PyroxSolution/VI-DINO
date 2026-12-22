// Builds the web page: node web/build.mjs
//
// It writes public/index.html (English), public/<code>/index.html (every other language of texts/), public/404.html,
// public/robots.txt, public/_headers and, once site.json has the site's address, public/sitemap.xml. Everything else
// in public/ (site.css, site.js, art, fonts, shots) is edited or made in its place. Nothing to install: Node alone.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lost, page } from './page.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const PUBLIC = join(HERE, 'public');
const read = (...p) => readFileSync(join(...p), 'utf8');
const site = JSON.parse(read(HERE, 'site.json'));
const url = (process.env.SITE_URL || site.url || '').replace(/\/+$/, '');
const base = url ? new URL(url).pathname.replace(/\/+$/, '') : ''; // a site in a folder of another one
const version = /^version = "(.+?)"/m.exec(read(ROOT, 'cli', 'Cargo.toml'))[1];
const languages = JSON.parse(read(ROOT, 'launcher', 'locales', 'languages.json')).length;

// ---- the texts: English is the source, and a language needs every key of it ----
const NAMES = { en: 'English', es: 'Español' };
const texts = Object.fromEntries(readdirSync(join(HERE, 'texts')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(read(HERE, 'texts', f))]));
const codes = ['en', ...Object.keys(texts).filter((c) => c !== 'en').sort()];
const wrong = [];
for (const c of codes) {
  for (const k of Object.keys(texts.en)) {
    if (!texts[c][k]) wrong.push(`texts/${c}.json has no "${k}"`);
    else if ((texts.en[k].match(/\{\w+\}/g) || []).sort().join() !== (texts[c][k].match(/\{\w+\}/g) || []).sort().join()) wrong.push(`texts/${c}.json: "${k}" does not keep the {names} of the English text`);
  }
  for (const k of Object.keys(texts[c])) if (!(k in texts.en)) wrong.push(`texts/${c}.json: "${k}" is not in en.json`);
}
const used = new Set();
const reader = (c) => (k, v, otherwise) => {
  used.add(k);
  const s = texts[c][k];
  if (s == null) { if (otherwise == null) wrong.push(`The page asks for "${k}", which texts/${c}.json does not have`); return otherwise ?? ''; }
  return v ? s.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m) : s;
};

// ---- <head> ----
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const hash = (...p) => createHash('sha256').update(read(...p).replaceAll('\r\n', '\n')).digest('hex').slice(0, 10);
const V = { css: hash(PUBLIC, 'site.css'), js: hash(PUBLIC, 'site.js') }; // a change of the file is a new address
// Before anything is painted: the page knows there is JavaScript, and the first visit goes to its own language. Only
// from the top address, and never again once the visitor picks one with the switch.
const others = codes.filter((c) => c !== 'en');
const first = `document.documentElement.classList.add('js');`;
const choose = `try{var l=localStorage.getItem('vidino-lang')||(navigator.languages||[navigator.language])[0].slice(0,2).toLowerCase();if(${JSON.stringify(others)}.indexOf(l)>=0)location.replace(l+'/'+(/^http/.test(location.protocol)?'':'index.html')+location.hash)}catch(e){}`;
const inline = { en: first + choose, other: first };
const file = (c) => (c === 'en' ? '' : `${c}/`);

function head(c, t) {
  const root = c === 'en' ? '' : '../';
  const title = esc(t('meta.title')), desc = esc(t('meta.desc'));
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}">`,
    '<meta name="color-scheme" content="dark">',
    '<meta name="theme-color" content="#1f1e1d">',
    url && `<link rel="canonical" href="${url}/${file(c)}">`,
    ...(url ? codes.map((x) => `<link rel="alternate" hreflang="${x}" href="${url}/${file(x)}">`) : []),
    url && `<link rel="alternate" hreflang="x-default" href="${url}/">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="VI-DINO">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:locale" content="${{ en: 'en_US', es: 'es_ES' }[c] || c}">`,
    url && `<meta property="og:url" content="${url}/${file(c)}">`,
    url && `<meta property="og:image" content="${url}/share.${c}.jpg">`,
    url && '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
    url && `<meta property="og:image:alt" content="${esc(t('meta.image'))}">`,
    url && '<meta name="twitter:card" content="summary_large_image">',
    `<link rel="icon" href="${root}icon-32.png" sizes="32x32" type="image/png">`,
    `<link rel="icon" href="${root}icon-192.png" sizes="192x192" type="image/png">`,
    `<link rel="apple-touch-icon" href="${root}icon-180.png">`,
    `<link rel="preload" href="${root}fonts/figtree-800.ttf" as="font" type="font/ttf" crossorigin>`,
    `<link rel="preload" href="${root}fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>`,
    `<script>${c === 'en' ? inline.en : inline.other}</script>`,
    `<link rel="stylesheet" href="${root}site.css?v=${V.css}">`,
    `<script src="${root}site.js?v=${V.js}" defer></script>`,
  ].filter(Boolean).join('\n');
}

// The name has a hyphen, where a browser may end the line: in the page's text it goes in an element that keeps it whole.
// Not in <head>, nor in the examples of code.
const whole = (html) => {
  const at = html.indexOf('<body');
  return html.slice(0, at) + html.slice(at).split(/(<pre[^]*?<\/pre>)/).map((part, i) => (i % 2 ? part
    : part.replace(/>[^<]+/g, (text) => text.replaceAll('VI-DINO', '<bdi class="nb">VI-DINO</bdi>')))).join('');
};

// GitHub's "latest release" is never a beta, and `main` has the guides of the latest one: the page of a beta links to that
// beta's own release and guides.
const links = !version.includes('-') ? site.links : {
  ...Object.fromEntries(Object.entries(site.links).map(([k, v]) => [k, v.replace('/blob/main/', `/blob/v${version}/`)])),
  download: `${site.links.releases}/tag/v${version}`,
};

const made = {};
for (const c of codes) {
  const t = reader(c);
  const root = c === 'en' ? '' : '../';
  made[`${file(c)}index.html`] = whole(page({
    t, lang: c, root, version, languages, links, head: head(c, t),
    langs: codes.map((x) => ({ code: x, name: NAMES[x] || x, on: x === c, href: x === c ? '#home' : `${root}${file(x)}` || './' })),
  }));
}
made['404.html'] = lost({
  texts, base,
  head: `<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>VI-DINO</title>\n<meta name="robots" content="noindex">\n<link rel="icon" href="${base}/icon-32.png" sizes="32x32" type="image/png">\n<link rel="stylesheet" href="${base}/site.css?v=${V.css}">`,
});
['lost.title', 'lost.sub', 'lost.back'].forEach((k) => used.add(k));
for (const k of Object.keys(texts.en)) if (!used.has(k)) wrong.push(`Nothing uses "${k}"`);

// Every file of the site the pages name is there.
for (const [name, html] of Object.entries(made)) {
  for (const [, link] of html.matchAll(/(?:href|src)="([^"#]+?)(?:\?[^"]*)?"/g)) {
    if (/^(https?:|mailto:|data:)/.test(link)) continue;
    const way = link.startsWith('/') ? link.slice(base.length) : link;
    const to = join(PUBLIC, link.startsWith('/') ? '' : dirname(name), way, way.endsWith('/') ? 'index.html' : '');
    const rel = to.slice(PUBLIC.length + 1).replaceAll('\\', '/');
    if (!(rel in made) && !existsSync(to)) wrong.push(`${name} names ${link}, which is not in public/`);
  }
}
if (url) for (const c of codes) if (!existsSync(join(PUBLIC, `share.${c}.jpg`))) wrong.push(`public/share.${c}.jpg is missing: node design/shots.mjs share`);
if (wrong.length) { console.error(`${[...new Set(wrong)].join('\n')}\nNothing was written.`); process.exit(1); }

// ---- for the server ----
const sha = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
made['robots.txt'] = `User-agent: *\nAllow: /\n${url ? `\nSitemap: ${url}/sitemap.xml\n` : ''}`;
if (url) {
  made['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${codes.map((c) => `  <url><loc>${url}/${file(c)}</loc>${codes.map((x) => `<xhtml:link rel="alternate" hreflang="${x}" href="${url}/${file(x)}"/>`).join('')}</url>`).join('\n')}\n</urlset>\n`;
} else rmSync(join(PUBLIC, 'sitemap.xml'), { force: true });
// Read by Cloudflare Pages and Netlify; other servers ignore it. The page asks nothing from any other address.
made['_headers'] = `/*
  Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' ${sha(inline.en)} ${sha(inline.other)}; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/art/*
  Cache-Control: public, max-age=86400

/shots/*
  Cache-Control: public, max-age=86400
`;

for (const [name, text] of Object.entries(made)) {
  mkdirSync(dirname(join(PUBLIC, name)), { recursive: true });
  writeFileSync(join(PUBLIC, name), text);
  console.log(`public/${name}  ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`);
}
console.log(`VI-DINO v${version}, ${codes.join(' + ')}${url ? `, for ${url}` : '. No address yet: put it in site.json before publishing ("url")'}`);
