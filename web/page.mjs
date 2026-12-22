// The web page, written once for every language: build.mjs calls page() with the texts of each one (texts/<code>.json).
// The look is the launcher's: its frame (a side menu and a bar on top), its cards and its colours (public/site.css).

// ---- icons: 24 x 24, drawn with a line, the launcher's own (launcher/index.html) ----
const ICONS = {
  home: '<path d="M3.5 10.5 12 4l8.5 6.500V19a1.500 1.500 0 0 1-1.500 1.500h-4.500v-6h-5v6H5A1.500 1.500 0 0 1 3.500 19z"/>',
  window: '<rect x="3" y="4.500" width="18" height="15" rx="2"/><path d="M3 9h18M6 6.800h.01M8.600 6.800h.01"/>',
  pad: '<rect x="2.500" y="7" width="19" height="10.500" rx="5.200"/><path d="M7.500 10.200v4.200M5.400 12.300h4.200"/><circle cx="15.600" cy="11.200" r=".6" fill="currentColor"/><circle cx="17.800" cy="13.400" r=".6" fill="currentColor"/>',
  play: '<path d="M7.500 4.800v14.400a.8.8 0 0 0 1.200.7l11.400-7.200a.8.8 0 0 0 0-1.400L8.700 4.100a.8.8 0 0 0-1.200.7z" fill="currentColor" stroke="none"/>',
  keys: '<rect x="2.500" y="6" width="19" height="12" rx="2"/><path d="M6.500 10h.01M10 10h.01M14 10h.01M17.500 10h.01M7.500 14h9"/>',
  server: '<rect x="3.500" y="4" width="17" height="7" rx="1.800"/><rect x="3.500" y="13" width="17" height="7" rx="1.800"/><path d="M7.500 7.500h.01M7.500 16.500h.01M11 7.500h5M11 16.500h5"/>',
  box: '<path d="m12 2.800 8.200 4.500v9.400L12 21.200l-8.200-4.500V7.300z"/><path d="M3.800 7.300 12 11.800l8.200-4.500M12 11.800v9.400"/>',
  shield: '<path d="M12 3.200 19.500 6v5.600c0 4.500-3.100 8-7.500 9.400-4.400-1.400-7.500-4.900-7.500-9.400V6z"/><path d="m8.800 12.200 2.200 2.200 4.400-4.500"/>',
  help: '<circle cx="12" cy="12" r="9.200"/><path d="M9.600 9.400a2.500 2.500 0 0 1 4.900.7c0 1.700-2.500 2.200-2.500 3.800"/><circle cx="12" cy="17" r=".7" fill="currentColor" stroke="none"/>',
  users: '<circle cx="9" cy="8.500" r="3.500"/><path d="M2.800 19.500a6.200 6.200 0 0 1 12.400 0M15.800 5.400a3.500 3.500 0 0 1 0 6.200M17.600 14.400a6.200 6.200 0 0 1 3.600 5.100"/>',
  get: '<path d="M12 3.500v11.500M7 10.500l5 5 5-5M4.500 20h15"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13.500 13.500 0 0 1 0 18M12 3a13.500 13.500 0 0 0 0 18"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  right: '<path d="m9 5.500 6.500 6.500L9 18.500"/>',
  down: '<path d="m5.500 9 6.500 6.500L18.500 9"/>',
  out: '<path d="M14 4h6v6M20 4l-8.500 8.500M18 13.500V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.500"/>',
  copy: '<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2"/><path d="M15.500 8.500V6A1.500 1.500 0 0 0 14 4.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>',
  close: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  zoom: '<circle cx="11" cy="11" r="6.800"/><path d="m20 20-4-4M11 8v6M8 11h6"/>',
  wand: '<path d="m12 3.500 1.700 4.900 4.900 1.700-4.900 1.700L12 16.700l-1.700-4.900-4.900-1.700 4.900-1.700z"/><path d="m18.500 15 .7 1.900 1.900.7-1.900.7-.7 1.900-.7-1.900-1.900-.7 1.900-.7z"/>',
  pulse: '<path d="M3 12h3.500l2.500-7 5 14 2.500-7H21"/>',
  chat: '<path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/><path d="M8.500 10h.01M12 10h.01M15.500 10h.01"/>',
  windows: '<path d="M4 5.900 11 4.900v6.500H4zM12.500 4.700 20 3.600v7.800h-7.500zM4 12.900h7v6.500l-7-1zM12.500 12.900H20v7.800l-7.500-1.100z" fill="currentColor" stroke="none"/>',
  github: '<path fill="currentColor" stroke="none" d="M12 .3a12 12 0 0 0-3.800 23.380c.6.120.830-.260.830-.570L9 21.070c-3.340.720-4.040-1.610-4.040-1.610-.550-1.390-1.340-1.760-1.340-1.760-1.080-.740.090-.730.090-.730 1.200.090 1.830 1.240 1.830 1.240 1.080 1.830 2.810 1.300 3.500 1 .1-.780.420-1.310.760-1.610-2.670-.3-5.470-1.330-5.470-5.930 0-1.310.470-2.380 1.240-3.220-.140-.3-.540-1.520.1-3.180 0 0 1.010-.320 3.300 1.230a11.500 11.500 0 0 1 6 0c2.280-1.550 3.290-1.230 3.290-1.230.640 1.660.240 2.880.120 3.180a4.650 4.650 0 0 1 1.230 3.220c0 4.610-2.800 5.620-5.480 5.920.420.360.810 1.100.810 2.220l-.010 3.290c0 .310.2.690.820.570A12 12 0 0 0 12 .3z" transform="translate(1.200 1.200) scale(.9)"/>',
  discord: '<path fill="currentColor" stroke="none" d="M19.600 5.300a16.600 16.600 0 0 0-4.100-1.300l-.5 1a15.400 15.400 0 0 0-4.600 0l-.5-1a16.500 16.500 0 0 0-4.100 1.300C3.200 9.200 2.500 13 2.900 16.800a16.700 16.700 0 0 0 5 2.500l1.100-1.700a10.800 10.800 0 0 1-1.700-.8l.4-.3a11.900 11.900 0 0 0 10.200 0l.4.3c-.5.3-1.100.6-1.700.8l1.100 1.700a16.600 16.600 0 0 0 5-2.500c.5-4.400-.7-8.200-3.100-11.500zM9 14.500c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2zm6 0c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2z"/>',
};
const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const sprite = `<svg class="sprite" aria-hidden="true">${Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('')}</svg>`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- the examples of code ----
// Coloured here, while the page is built: comments, texts, and the first word of a line of server.cfg.
const paint = (code) => esc(code)
  .replace(/^(\s*)((?:#|--).*)$/gm, '$1<i class="c">$2</i>')
  .replace(/(&quot;.*?&quot;|'[^'\n]*')/g, '<i class="s">$1</i>')
  .replace(/^(set|sets|setr|ensure|endpoint_add_udp|endpoint_add_tcp|curl|tar|cd|fx_version|game|server_script|local|end)\b/gm, '<i class="k">$1</i>')
  .replace(/\b(function|return)\b/g, '<i class="k">$1</i>');
const CODE = (version, releases) => ({
  host: [
    ['server.cfg', `# Who can come in: everyone, on port 7788
endpoint_add_udp "0.0.0.0:7788"
endpoint_add_tcp "0.0.0.0:7788"

set sv_hostname "My VI-DINO server"
set sv_maxclients 32
sets tags "freeroam, english"
set vidino_pvp "opt-in"

# What it has
ensure chat
ensure playerlist
ensure playernames
ensure voice
ensure admin`],
    ['Windows', `# The .zip of VI-DINO has an example in server\\
vidino-server --cfg server\\server.cfg --bind 0.0.0.0:7788`],
    ['Linux', `curl -LO ${releases}/download/v${version}/VI-DINO-server-v${version}-linux-x64.tar.gz
tar xzf VI-DINO-server-v${version}-linux-x64.tar.gz
cd VI-DINO-server-v${version}-linux-x64
./start.sh`],
  ],
  resource: [
    ['server.lua', `local function say(to, text)
    TriggerClientEvent('chat:addMessage', to, { args = { 'Server', text } })
end

-- Someone joins: everyone reads it in the chat.
AddEventHandler('playerJoining', function()
    say(-1, GetPlayerName(source) .. ' just arrived')
end)

-- /hello answers only whoever typed it.
RegisterCommand('hello', function(source)
    say(source, 'Hi, ' .. GetPlayerName(source) .. '!')
end)`],
    ['fxmanifest.lua', `fx_version 'cerulean'
game 'common'

server_script 'server.lua'`],
  ],
});
const BASE = ['chat', 'playerlist', 'playernames', 'playerblips', 'voice', 'pvp', 'admin', 'sessionmanager', 'spawnmanager', 'oxmysql', 'mysql-async'];
const KEYS = [['Enter', 'chat'], ['N', 'voice'], ['G', 'passenger'], ['F2', 'menu'], ['F3', 'players'], ['F8', 'console']];
const SHOTS = ['servers', 'host', 'resources', 'settings'];

// t: the texts of this language, by key ({name} filled from its second argument). root: the way to the site's top
// ('' or '../'). langs: [{ code, name, href, on }]. links: site.json's. head: what build.mjs adds to <head>.
export function page({ t, lang, root, langs, links, version, head, languages }) {
  const T = (k, v) => esc(t(k, v));
  const code = CODE(version, links.releases);
  const out = (href, label, cls = '', icon = '') => `<a href="${esc(href)}" class="${cls}" target="_blank" rel="noopener">${icon ? ico(icon) : ''}${label}<span class="sr"> ${T('a11y.newtab')}</span></a>`;
  // A button to the Discord, where there is one (site.json).
  const joinDiscord = T('community.discord');
  const discord = (label, cls = '', icon = '') => (links.discord ? out(links.discord, label, cls, icon) : '');
  const art = (name, w, h, alt = '', extra = '') => `<img src="${root}art/${name}.webp" width="${w}" height="${h}" alt="${esc(alt)}" decoding="async" ${extra || 'loading="lazy"'}>`;
  const eyebrow = (k) => `<p class="eyebrow"><i></i><i></i><span>${T(k)}</span></p>`;
  const heading = (k, id, more = '') => `<header class="head"><div>${eyebrow(`${k}.eyebrow`)}<h2 id="${id}-t">${T(`${k}.title`)}</h2>${t(`${k}.sub`, null, '') ? `<p>${T(`${k}.sub`)}</p>` : ''}</div>${more}</header>`;
  const point = (k) => `<li>${ico('check')}<span>${T(k)}</span></li>`;
  // A window with code: one tab for each file (all of them, one under the other, without JavaScript).
  const codeBox = (tabs, label) => `<div class="code" data-tabs>
      <div class="code-head"><span class="dots"><i></i><i></i><i></i></span><div class="code-tabs" role="tablist" aria-label="${esc(label)}">${tabs.map(([name], i) => `<button type="button" role="tab" aria-selected="${i === 0}" ${i ? 'tabindex="-1"' : ''}>${esc(name)}</button>`).join('')}</div>
        <button type="button" class="copy" data-copy data-done="${T('code.copied')}">${ico('copy')}<span>${T('code.copy')}</span></button></div>
      ${tabs.map(([name, text], i) => `<pre role="tabpanel" aria-label="${esc(name)}" tabindex="0" ${i ? 'data-off' : ''}><code>${paint(text)}</code></pre>`).join('')}
    </div>`;
  const NAV = [
    ['nav.g.about', [['home', 'nav.home', 'home'], ['launcher', 'nav.launcher', 'window'], ['features', 'nav.features', 'pad']]],
    ['nav.g.play', [['start', 'nav.start', 'play'], ['keys', 'nav.keys', 'keys']]],
    ['nav.g.server', [['host', 'nav.host', 'server'], ['resources', 'nav.resources', 'box']]],
    ['nav.g.help', [['security', 'nav.safe', 'shield'], ['questions', 'nav.faq', 'help'], ['community', 'nav.community', 'users']]],
  ];
  // The order of the page is not the menu's: get started comes before what can be done in the game.
  const brand = `<span class="mark"><img src="${root}art/logo.webp" width="38" height="38" alt=""></span><span class="brand-text"><b>VI-<em>DINO</em></b><span>${T('brand.sub')}</span></span>`;
  const switcher = `<div class="langs" role="group" aria-label="${T('a11y.lang')}">${langs.map((l) => `<a href="${l.href}" hreflang="${l.code}" lang="${l.code}" data-lang="${l.code}" ${l.on ? 'aria-current="true"' : ''} title="${esc(l.name)}">${l.code.toUpperCase()}</a>`).join('')}</div>`;

  return `<!doctype html>
<html lang="${lang}">
<head>
${head}
</head>
<body>
${sprite}
<a class="skip" href="#main">${T('a11y.skip')}</a>
<div class="shell" id="shell">

<aside class="side" id="side">
  <div class="brand"><a href="#home" class="brand-link">${brand}</a><span class="ver">v${esc(version)}</span>
    <button type="button" class="ib side-close" data-menu="close" aria-label="${T('a11y.close')}">${ico('close')}</button></div>
  <div class="side-body">
    <a class="get-card" href="${esc(links.download)}" target="_blank" rel="noopener"><span class="av">${ico('get')}</span><span class="get-text"><b>${T('get.full')}</b><span>${T('get.sub')}</span></span>${ico('right')}<span class="sr"> ${T('a11y.newtab')}</span></a>
    <nav aria-label="${T('a11y.nav')}">${NAV.map(([g, items]) => `
      <small>${T(g)}</small>${items.map(([id, k, i]) => `
      <a href="#${id}" data-at="${id}" ${id === 'home' ? 'aria-current="true"' : ''}>${ico(i)}<span>${T(k)}</span></a>`).join('')}`).join('')}
    </nav>
  </div>
  <div class="side-foot">
    <section class="pc" id="pc" aria-label="${T('pc.title')}" hidden data-texts="${esc(JSON.stringify(Object.fromEntries(['windows', 'mac', 'linux', 'phone', 'other', 'phone.name', 'other.name'].map((k) => [k, t(`pc.${k}`)]))))}">
      <div class="pc-head"><span>${T('pc.title')}</span><b id="pc-state"><i></i><span>${T('pc.wait')}</span></b></div>
      <div class="pc-row"><i></i><span>${T('pc.system')}</span><b id="pc-system">–</b></div>
      <div class="pc-row"><i class="own"></i><span>${T('pc.game')}</span><b>${T('pc.game.own')}</b></div>
      <p>${T('pc.note')}</p>
    </section>
    <div class="side-links">${discord('Discord')}${out(links.github, 'GitHub')}${out(links.vimp, 'VI:MP')}</div>
    <p class="fan">${T('fan')}</p>
  </div>
</aside>
<div class="veil" data-menu="close"></div>

<div class="column">
<header class="top">
  <button type="button" class="ib top-menu" data-menu="open" aria-label="${T('a11y.menu')}" aria-controls="side" aria-expanded="false">${ico('menu')}</button>
  <a href="#home" class="top-brand"><img src="${root}art/logo.webp" width="32" height="32" alt="VI-DINO"></a>
  <div class="crumbs" aria-hidden="true"><span class="crumb-ico" id="crumb-ico">${ico('home')}</span><span>VI-DINO</span>${ico('right')}<b id="crumb">${T('nav.home')}</b></div>
  <div class="top-end">${switcher}<span class="sep"></span>
    ${discord('<span class="sr">Discord</span>', 'ib', 'discord')}${out(links.github, '<span class="sr">GitHub</span>', 'ib', 'github')}
    ${out(links.download, `<span>${T('get')}</span>`, 'btn primary small', 'get')}</div>
</header>

<main id="main">

<section class="hero" id="home" data-section aria-labelledby="home-t">
  <div class="hero-text">
    ${eyebrow('hero.eyebrow')}
    <h1 id="home-t">${T('hero.title')} <em>${T('hero.accent')}</em></h1>
    <p class="hero-sub">${T('hero.sub')}</p>
    <ul class="chips"><li class="ok">${ico('check')}${T('hero.free')}</li><li>${ico('windows')}${T('hero.windows')}</li><li class="warn">${ico('pulse')}${T('hero.early')}</li></ul>
    <div class="btns">${out(links.download, `<span>${T('get.full')}</span>`, 'btn primary big shine', 'get')}<a class="btn ghost big" href="#start"><span>${T('hero.start')}</span>${ico('right')}</a></div>
  </div>
  <div class="hero-art">${art('hero', 1100, 773, t('meta.image'), 'fetchpriority="high"')}</div>
</section>

<ul class="facts">
  <li data-in><b>${languages}</b><span>${T('facts.languages')}</span></li>
  <li data-in style="--i:1"><b>3</b><span>${T('facts.scripts')}</span></li>
  <li data-in style="--i:2"><b>1</b><span>${T('facts.port')}</span></li>
  <li data-in style="--i:3"><b>0</b><span>${T('facts.saves')}</span></li>
</ul>

<section id="launcher" data-section aria-labelledby="launcher-t">
  ${heading('launcher', 'launcher')}
  <div class="show" data-show>
    <div class="show-bar"><div class="seg" role="tablist" aria-label="${T('launcher.tabs')}">${SHOTS.map((s, i) => `<a href="${root}shots/${s}.${lang}.webp" role="tab" id="tab-${s}" aria-controls="shot" aria-selected="${i === 0}" ${i ? 'tabindex="-1"' : ''} data-text="${T(`shot.${s}.d`)}">${T(`shot.${s}`)}</a>`).join('')}</div></div>
    <figure id="shot" role="tabpanel" aria-labelledby="tab-servers" data-in>
      <a class="frame" href="${root}shots/servers.${lang}.webp" data-zoom aria-label="${T('launcher.zoom')}"><img src="${root}shots/servers.${lang}.webp" width="2160" height="1290" alt="${T('shot.servers')}. ${T('shot.servers.d')}" loading="lazy" decoding="async"><span class="frame-zoom">${ico('zoom')}</span></a>
      <figcaption aria-live="polite"><b>${T('shot.servers')}</b><span>${T('shot.servers.d')}</span></figcaption>
    </figure>
  </div>
</section>

<section id="start" data-section aria-labelledby="start-t">
  ${heading('start', 'start', out(links.playing, `<span>${T('need.guide')}</span>`, 'btn ghost small', 'out'))}
  <ol class="grid three">
    ${[['download', 508, 560, 'windows'], ['resources', 460, 560, 'wand'], ['join', 560, 522, 'play']].map(([a, w, h, i], n) => `<li class="card step" data-in style="--i:${n}"><div class="mini">${art(a, w, h)}</div>
      <h3><small>${T('start.step', { n: n + 1 })}</small>${T(`start.${n + 1}`)}</h3><p>${T(`start.${n + 1}.d`)}</p><ul class="chips"><li>${ico(i)}${T(`start.${n + 1}.chip`)}</li></ul></li>`).join('\n    ')}
  </ol>
  <div class="card needs" data-in>
    <div class="card-head"><span class="card-ico">${ico('check')}</span><div><h3>${T('need.title')}</h3><p>${T('need.sub')}</p></div></div>
    <ul>${[['game', 'pad'], ['build', 'box'], ['windows', 'windows']].map(([k, i]) => `<li><span class="round">${ico(i)}</span><div><b>${T(`need.${k}`)}</b><span>${T(`need.${k}.d`)}</span></div></li>`).join('')}</ul>
  </div>
</section>

<section id="features" data-section aria-labelledby="features-t">
  ${heading('features', 'features')}
  <ul class="grid three">
    ${[['together', 'together', 560, 375], ['voice', 'voice', 560, 481], ['cars', 'servers', 560, 534], ['servers', 'world', 457, 560], ['scripts', 'scripts', 555, 560], ['update', 'update', 418, 420]].map(([k, a, w, h], n) => `<li class="card feature" data-in style="--i:${n % 3}"><div class="mini">${art(a, w, h)}</div><h3>${T(`f.${k}`)}</h3><p>${T(`f.${k}.d`)}</p></li>`).join('\n    ')}
  </ul>
  <div class="card keys" id="keys" data-section data-in>
    <div class="card-head"><span class="card-ico">${ico('keys')}</span><div><h3>${T('keys.title')}</h3><p>${T('keys.sub')}</p></div></div>
    <dl>${KEYS.map(([key, k]) => `<div><dt><kbd>${key}</kbd></dt><dd>${T(`keys.${k}`)}</dd></div>`).join('')}</dl>
  </div>
</section>

<section id="host" data-section aria-labelledby="host-t">
  ${heading('host', 'host', out(links.host, `<span>${T('host.guide')}</span>`, 'btn ghost small', 'out'))}
  <div class="split">
    <div class="card glow" data-in>
      <div class="mini big">${art('host', 490, 560)}</div>
      <h3>${T('host.easy')}</h3><p>${T('host.easy.d')}</p>
      <ul class="points">${['host.p1', 'host.p2', 'host.p3', 'host.p4'].map(point).join('')}</ul>
    </div>
    <div class="stack" data-in style="--i:1">
      ${codeBox(code.host, t('host.code'))}
      <div class="card row-card"><span class="card-ico">${ico('server')}</span><div><h3>${T('host.always')}</h3><p>${T('host.always.d')}</p></div></div>
    </div>
  </div>
</section>

<section id="resources" data-section aria-labelledby="resources-t">
  ${heading('resources', 'resources', out(links.scripting, `<span>${T('resources.guide')}</span>`, 'btn ghost small', 'out'))}
  <div class="split flip">
    <div class="stack" data-in style="--i:1">${codeBox(code.resource, t('resources.code'))}
      <div class="card chat"><h3>${ico('chat')}${T('resources.chat')}</h3><ul><li><b>Server</b>Ana just arrived</li><li class="typed">/hello</li><li><b>Server</b>Hi, Ana!</li></ul></div></div>
    <div class="card glow" data-in>
      <div class="mini big">${art('resources', 460, 560)}</div>
      <h3>${T('resources.base')}</h3><p>${T('resources.base.d')}</p>
      <ul class="tags">${BASE.map((b) => `<li>${b}</li>`).join('')}</ul>
      <div class="btns">${out(links.resources, `<span>${T('resources.hub')}</span>`, 'btn ink', 'box')}</div>
    </div>
  </div>
</section>

<section id="security" data-section aria-labelledby="security-t">
  <div class="band" data-in>
    <div class="band-text">${eyebrow('safe.eyebrow')}<h2 id="security-t">${T('safe.title')}</h2><p>${T('safe.sub')}</p>
      <ul class="four">${[['rights', 'ok'], ['sha', 'ok'], ['story', 'ok'], ['warn', 'warn']].map(([k, tone]) => `<li class="${tone}">${ico(tone === 'ok' ? 'check' : 'windows')}<div><b>${T(`safe.${k}`)}</b><span>${T(`safe.${k}.d`)}</span></div></li>`).join('')}</ul>
      <div class="btns">${out(links.security, `<span>${T('safe.more')}</span>`, 'btn ghost', 'shield')}</div></div>
    <div class="band-art">${art('security', 420, 417)}</div>
  </div>
</section>

<section id="questions" data-section aria-labelledby="questions-t">
  ${heading('faq', 'questions')}
  <div class="faq" data-in>${Array.from({ length: 9 }, (_, i) => `
    <details name="faq" ${i ? '' : 'open'}><summary><span>${T(`faq.${i + 1}`)}</span>${ico('down')}</summary><div><p>${t(`faq.${i + 1}.a`, { compat: links.compat, vimp: links.vimp })}</p></div></details>`).join('')}
  </div>
</section>

<section id="community" data-section aria-labelledby="community-t">
  <div class="band night" data-in>
    <div class="band-text">${eyebrow('community.eyebrow')}<h2 id="community-t">${T('community.title')}</h2><p>${T('community.sub')}</p>
      <div class="btns">${discord(`<span>${joinDiscord}</span>`, 'btn ink big', 'discord')}${out(links.github, '<span>GitHub</span>', `btn ${links.discord ? 'glass' : 'ink'} big`, 'github')}${out(links.issues, `<span>${T('foot.bug')}</span>`, 'btn glass big', 'chat')}</div></div>
    <div class="band-art">${art('community', 553, 560)}</div>
  </div>
</section>

</main>

<div class="dock">
  <div class="dock-what"><span class="light"></span><div><b>${T('dock.version', { version })}</b><small>${T('get.sub')}</small></div></div>
  <dl><div><dt>${T('dock.size')}</dt><dd>${T('dock.size.v')}</dd></div><div><dt>${T('dock.price')}</dt><dd>${T('dock.price.v')}</dd></div><div><dt>${T('dock.license')}</dt><dd>GPL-3.0</dd></div></dl>
  <div class="dock-btns">${discord('<span>Discord</span>', 'btn glass', 'discord')}${out(links.download, `<span>${T('get')}</span>`, 'btn primary', 'get')}</div>
</div>

<footer class="foot">
  <div class="foot-about"><a href="#home" class="brand-link">${brand}</a><p>${T('foot.about')}</p></div>
  <div><h2>VI-DINO</h2><ul><li><a href="#launcher">${T('nav.launcher')}</a></li><li><a href="#start">${T('nav.start')}</a></li><li><a href="#questions">${T('nav.faq')}</a></li><li>${out(links.releases, T('foot.releases'))}</li></ul></div>
  <div><h2>${T('foot.guides')}</h2><ul><li>${out(links.playing, T('foot.play'))}</li><li>${out(links.host, T('nav.host'))}</li><li>${out(links.scripting, T('foot.write'))}</li><li>${out(links.security, T('nav.safe'))}</li></ul></div>
  <div><h2>${T('nav.community')}</h2><ul>${links.discord ? `<li>${discord('Discord')}</li>` : ''}<li>${out(links.github, 'GitHub')}</li><li>${out(links.issues, T('foot.bug'))}</li><li>${out(links.vimp, 'VI:MP')}</li></ul></div>
  <div class="foot-legal"><p>${T('foot.legal')}</p><p>${T('foot.license')}</p></div>
</footer>
</div>
</div>

<dialog class="zoom" id="zoom" aria-label="${T('launcher.zoom')}"><button type="button" class="ib" data-close aria-label="${T('a11y.close')}">${ico('close')}</button><img alt="" width="2160" height="1290"></dialog>
</body>
</html>
`;
}

// What an address that is not there shows (404.html), in every language at once: the server cannot tell which.
export function lost({ texts, head, base }) {
  return `<!doctype html>
<html lang="en">
<head>
${head}
</head>
<body class="lost">
<main><img src="${base}/art/join.webp" width="560" height="522" alt="">
${Object.entries(texts).map(([code, t]) => `<div lang="${code}"><h1>${esc(t['lost.title'])}</h1><p>${esc(t['lost.sub'])}</p><a class="btn ${code === 'en' ? 'primary' : 'ghost'}" href="${base}/${code === 'en' ? '' : `${code}/`}">${esc(t['lost.back'])}</a></div>`).join('\n')}
</main>
</body>
</html>
`;
}
