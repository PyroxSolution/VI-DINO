// The VI-DINO window. It knows nothing about the game: it asks `host` for everything, the program that shows it
// (vidino.exe with a WebView). Without a host (opened in a browser) it uses sample data, for design work.
//
// Contract with the host (docs/IDENTITY.md):
//   host -> window:  window.vidino.state({ profile, game, client, vicehook, clientParts: [{ name, state }], servers: [...] })
//                    clientParts: vidino.asi, ViceHook, loader as ready|missing|other|changed|absent (the footer's word)
//                    window.vidino.server({ id, ...fields })        one server that changed (ping, players)
//                    window.vidino.notice({ kind: 'ok'|'bad'|'info', text, key, vars, lines })   a short notice, top right;
//                      lines: [{ key, vars, text }], when it is several sentences
//                    A line of the host's (a notice, a check of the quick setup, a step of the join screen) that has
//                    `key` is worded here, from launcher/locales with `vars` filled in; `text` is the same in English
//   window -> host:  { cmd: 'play', id } | { cmd: 'direct', addr } | { cmd: 'fav', id, on, name }
//                    { cmd: 'copy', text } | { cmd: 'win', what: 'min'|'max'|'close'|'drag' }
//                    { cmd: 'copy_invite', addr } copies the server's invite link (JOIN_PAGE in cli/src/discord.rs, a
//                    page that opens VI-DINO on it); an address only reachable on this PC or network has none, and
//                    the host says so
//                    { cmd: 'open', link: 'site'|'discord'|'github'|'vimp' } opens one of the footer's links in the
//                    browser, by name: the host has the addresses and opens nothing else
//                    { cmd: 'host_save', name, port, lan, max, password, spawn, resources, ensure, convars, tickHz, range, start }
//                    (ensure: one resource a line; convars: one key=value a line) | { cmd: 'host_stop' }
//                    { cmd: 'play', id, password }: password only for a locked server
//                    { cmd: 'manual', host, port, name } adds a server by hand | { cmd: 'manual', addr, on: false } removes it
//                    { cmd: 'manual_clear' } removes every server added by hand
//                    { cmd: 'recent_remove', addr } takes one out of Recent | { cmd: 'recent_remove', all: true } empties it
//                    (state.servers[].manual: the address it was added as, or null)
//   servers[].description is the server's own words; .about, the launcher's when it has none: { key, vars, text }.
//   Where a server comes from (Servers' tabs): servers[].public (on the masterlist), .manual, .local (this PC),
//                    .lan (local network), .fav, .recent, and .from: fav|manual|public|scan|recent, the first of them.
//                    state.publicList: { open, tried, count, error } how the last masterlist fetch went
//                    { cmd: 'public', on } the page shows Servers > Public (or left it): only then does the host
//                    fetch the masterlist (on opening the tab, every minute while open, and on Refresh) and ask
//                    its servers; meanwhile state.servers has none of them and publicList.count is the last count
//   vidino:// links: window.vidino.link({ addr }) a link named that server (cli/src/link.rs): a public server with no
//                    password, room and a version no newer than ours is joined at once; any other is shown with its
//                    Connect button.
//                    The page answers { cmd: 'link_seen' }; the host repeats it until then
//                    { cmd: 'refresh' } | { cmd: 'ready' } | { cmd: 'settings', language, name, larp, runtime, game, base_save, auto_update, update_channel, <in-game keys> }
//                    { cmd: 'profile', name, remove } | { cmd: 'browse', what: 'larp'|'game'|'resources' }
//   state.host: the Host server screen's server.cfg; state.hosting: the server this window runs (or null)
//   host -> window:  window.vidino.picked({ what, path })   the file picked after 'browse'
//   Microphone and speakers (Settings): { cmd: 'audio_devices' } -> window.vidino.audio({ inputs, outputs: [{ id, name, default }] })
//                    { cmd: 'mic_test', on, input, output, monitor, gain } -> window.vidino.level(0..1) 25 times a second (-1: failed)
//                    { cmd: 'sound_test', output }   a two-note chime on those speakers
//   Diagnostics (Settings): { cmd: 'diag' } puts VI-DINO's logs and a summary in a .zip beside config.ini and shows
//                    it in Explorer (cli/src/diag.rs), with notices as it goes | { cmd: 'logs_open' } opens that folder
//   The game Connect started -> window.vidino.session({ stage, addr, name }) or (null) once it is gone.
//                    stage: starting (`vidino play` returned, the game's .exe is not open yet: Connect waits) |
//                    ingame (the game's .exe is open) | running (older hosts: it runs, the server does not say).
//   Updates (GitHub releases): { cmd: 'update_check' } | { cmd: 'update_install' } | { cmd: 'update_restart' }
//                    | { cmd: 'update_resume' }   (a pinned version: the pin goes and updates are back on)
//                    -> window.vidino.update({ status, current, latest, beta, page, notes, progress, error, mode, channel, checkHealth })
//                    status: checking|current|available|pinned|downloading|installing|restarting|updated|error|off|dev
//                    (updated: the new files are in place but it could not restart by itself: Restart now)
//                    (pin: the version picked to stay on, or null; pinned: a newer one is out, but it stays)
//   Versions (Settings > Updates > Version to play, and a server that runs another version):
//                    { cmd: 'versions', force } -> window.vidino.versions({ current, channel, pin, dev, stable, staging,
//                    list: [{ v, beta, date, page }], error })   stable/staging: what each would install
//                    { cmd: 'version_use', to: 'stable'|'staging'|'<version>' }: installs it, older ones too, and
//                    restarts. stable/staging follow that channel from then on; a version stays (pin) until the next pick
//   Quick setup (first run): state.setup is true until it is finished or skipped, while there is no game folder.
//                    { cmd: 'setup_check', seq, larp, game, runtime, name } -> window.vidino.setupCheck({ seq,
//                      layer: { ok, text, family, label, root, mods, other }, game: { ok, text, path, auto, warn },
//                      client: { ok, text }, name: { ok, text, value } })   nothing is saved; each may have key, vars
//                    { cmd: 'setup_scan' } -> window.vidino.setupFound([{ family, label, root, exe }])   builds on this PC
//                    Save: { cmd: 'settings', larp, game, runtime, name, setup: 'done' } | Skip: { cmd: 'setup_done' }
//                    { cmd: 'browse', what, runtime }: runtime narrows the picker to that build's program
//   Resources (resources.vimp.app): { cmd: 'hub', force } -> window.vidino.hub({ base, tried, error, busy, current, resdir,
//                    personal, resources: [{ name, title, kind, personal, summary, official, downloads, tags, version, size,
//                    minVimp, dependencies, installed, own, ensured }] })   installed: the version the hub put here, or null;
//                    own: a folder of that name the hub did not put there (never replaced); ensured: in server.cfg's start list
//                    { cmd: 'hub_install', name } (what it needs too, then ensured) | { cmd: 'hub_remove', name } (to a backup)
//                    { cmd: 'hub_info', name } -> window.vidino.hubInfo({ name, error, readme, cover, screenshots, homepage }):
//                    a resource's README and pictures, for its window. Pictures are paths on the hub, shown from `base`.
//                    -> window.vidino.hubJob({ name, key, vars, text, busy }) while it works, then a notice and window.vidino.hub(...)
//                    { cmd: 'hub_open', name } opens its page on the hub (no name: the hub itself)
//   News (launcher/news.json in VI-DINO's repository, cli/src/news.rs): { cmd: 'news', force } -> window.vidino.news({ off, tried, error,
//                    items: [{ id, date, until, kind, pinned, title: { <lang>: text }, text: { ... }, link }] })
//                    off: news = off in config.ini (the tab hides); link: whether it has one, opened by
//                    { cmd: 'news_open', id } (the host has the address, checked when it read the feed)
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // One of index.html's icons (<symbol id="i-<name>">).
  const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  // The head of a page: a few words over the title, the title, what the page is (HTML) and its picture (launcher/art).
  const hero = (art, over, title, lead, more = '') => `<div class="hero"><div class="hero-text"><div class="eyebrow">${esc(over)}</div><h1>${esc(title)}</h1>
      ${lead ? `<p class="hero-sub">${lead}</p>` : ''}${more}</div><div class="hero-art" style="--art:url('art/${art}.webp')"></div></div>`;
  // A group of settings: its icon, its title, a line under it (escaped here), and its rows (HTML).
  const card = (icon, title, rows, sub = '', cls = '') => `<section class="card ${cls}"><header class="card-head"><i class="card-ico">${ico(icon)}</i>
      <div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div></header><div class="rows">${rows}</div></section>`;
  // A row of a card, all HTML: its label and what goes under it on the left, its controls on the right, and what
  // takes the whole width below both.
  const row = (label, controls, under = '', id = '', below = '') => `<div class="row"><div class="row-text"><label${id ? ` for="${id}"` : ''}>${label}</label>${under}</div>
      <div class="row-ctl">${controls}</div>${below}</div>`;
  const hintLine = (html) => (html ? `<div class="hint">${html}</div>` : '');
  // A list with nothing in it: its picture, its title and a line under it (HTML).
  const nothing = (title, line = '') => `<i class="empty-art" aria-hidden="true"></i><b>${title}</b>${line ? `<span>${line}</span>` : ''}`;
  const webview = window.chrome && window.chrome.webview;
  const mac = window.vidinoPlatform === 'macos';
  if (mac) document.documentElement.classList.add('macos');
  const send = (m) => (window.ipc ? window.ipc.postMessage(JSON.stringify(m)) : webview ? webview.postMessage(m) : sample(m));

  // ---- languages ----
  // Every text the page shows is a key in launcher/locales/en.json; t(<key>) gives it in the language picked in
  // Settings (config.ini language=, empty: Windows' own), and in English when that language does not have it yet.
  // {name} in a text is filled from t's second argument. Plurals: key.one, key.other (and key.few, key.many...
  // where a language has them, Intl.PluralRules' names), through tn(<key>, n). How to add a language:
  // docs/TRANSLATING.md.
  const I18N = { en: {}, cur: {}, code: 'en', pref: null, list: [], plural: null };
  const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)) : s);
  // The name has a hyphen, and a line may end after one: a WORD JOINER, which has no width and is not drawn, keeps it
  // whole. Only in what is read, the page's texts and the host's messages: a path or a server's name stays as it is.
  const whole = (s) => s.replaceAll('VI-DINO', 'VI-\u2060DINO');
  const t = (k, v) => fill(whole(I18N.cur[k] ?? I18N.en[k] ?? k), v);
  // The same, with every {value} made safe for innerHTML (names, addresses and errors come from servers).
  const th = (k, v) => t(k, v && Object.fromEntries(Object.entries(v).map(([a, b]) => [a, esc(b)])));
  // An error made deep in the host, or by `vidino play`, comes as its English text. The same text is in en.json under
  // `err.`: found by it, with what fills its {placeholders}, it is said in the player's language. One that is not there
  // stays as it came.
  let errors = [];
  const findError = (text) => {
    // The one with the most words of its own first: "{path} not found" fits more than it should.
    if (!errors.length) errors = Object.keys(I18N.en).filter((k) => k.startsWith('err.')).map((k) => {
      const parts = I18N.en[k].split(/\{(\w+)\}/);
      const rx = parts.map((p, i) => (i % 2 ? `(?<${p}>[^]*?)` : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
      return { k, size: parts.filter((p, i) => i % 2 === 0).join('').length, rx: new RegExp(`^${rx}$`) };
    }).sort((x, y) => y.size - x.size);
    for (const { k, rx } of errors) { const m = rx.exec(text); if (m) return { k, vars: m.groups }; }
    return null;
  };
  // `alone`: it is the whole notice, so it starts with a capital, unless it starts with a program's or a file's name.
  const errorText = (s, alone = false) => {
    const text = String(s ?? ''), list = text.split('; ');
    // Several of them joined ("removed a; removed b"): each on its own, before one of them takes the rest for its value.
    const found = list.length > 1 && list.every(findError) ? null : findError(text);
    if (!found) return list.length > 1 ? list.map((x) => errorText(x)).join('; ') : whole(text);
    const line = t(found.k, inWords(found.vars)), first = I18N.cur[found.k] ?? I18N.en[found.k];
    return alone && /^\p{Ll}[\p{L}']*[ ,]/u.test(first) && !first.startsWith('vidino') ? line[0].toUpperCase() + line.slice(1) : line;
  };
  // What fills a line of the host's, with the error (or the list of them) in it worded too.
  const inWords = (v) => v && Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'error' || k === 'list' ? errorText(x) : x]));
  // A line of the host's: in the player's language when it has a key (a plural goes by vars.n), else it is an error, or
  // stays as it came (English).
  const hasKey = (k) => !!k && (k in I18N.en || `${k}.other` in I18N.en);
  const said = (m, alone = false) => {
    if (m && hasKey(m.key)) return m.key in I18N.en ? t(m.key, inWords(m.vars)) : tn(m.key, +m.vars.n, inWords(m.vars));
    return errorText(typeof m === 'string' ? m : (m && m.text) || '', alone);
  };
  const tn = (k, n, v) => {
    const f = `${k}.${(I18N.plural || (I18N.plural = new Intl.PluralRules(I18N.code))).select(n)}`;
    return t(f in I18N.cur || f in I18N.en ? f : `${k}.other`, { n, ...v });
  };
  // Which file: the one picked, else the first of Windows' languages (navigator.languages) that has one; pt-PT
  // takes pt-BR when there is no pt-PT, and the other way round.
  const pickLang = (pref) => {
    const codes = I18N.list.map((x) => x.code), low = codes.map((c) => c.toLowerCase());
    for (const w of (pref ? [pref] : [...(navigator.languages || []), navigator.language]).filter(Boolean)) {
      const i = low.indexOf(w.toLowerCase());
      if (i >= 0) return codes[i];
      const base = w.toLowerCase().split('-')[0], j = low.findIndex((c) => c.split('-')[0] === base);
      if (j >= 0) return codes[j];
    }
    return 'en';
  };
  const getJson = (f) => mac ? Promise.resolve(window.vidinoLocales[f] || {}) : fetch(`locales/${f}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  async function loadLang(pref) {
    I18N.pref = pref || '';
    if (!I18N.list.length) { const l = await getJson('languages'); I18N.list = Array.isArray(l) && l.length ? l : [{ code: 'en', name: 'English' }]; }
    if (!Object.keys(I18N.en).length) I18N.en = await getJson('en');
    const code = pickLang(I18N.pref);
    I18N.cur = code === 'en' ? I18N.en : await getJson(code);
    I18N.code = code; I18N.plural = null;
    document.documentElement.lang = code;
    // index.html's own texts: data-i18n (the text), data-i18n-title, data-i18n-placeholder.
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    if (mac) {
      $('#search + kbd').textContent = '⌘ K';
      document.querySelectorAll('#nav a[data-view="host"], #nav a[data-view="resources"], #nav a[data-view="news"]').forEach((el) => {
        el.setAttribute('aria-disabled', 'true'); el.title = t('mac.windows');
      });
    }
  }

  // Under the side menu: [name sent in 'open', label, address shown on hover]. VI:MP is the project VI-DINO is based on.
  // The host keeps the same list (LINKS in cli/src/window.rs).
  const LINKS = [['site', 'Web', 'dinolauncher.lat/vi-dino/'], ['discord', 'Discord', 'discord.gg/KKd2qZfa9u'], ['github', 'GitHub', 'github.com/PyroxSolution/VI-DINO'], ['vimp', 'VI:MP', 'vimp.app']];
  // A server's icon (load_server_icon in its server.cfg), first in its row: `s.icon` is the address the host gives
  // the picture at, once it has it (cli/src/window.rs). The same space without one, so the names line up.
  const icon = (s) =>
    s.icon
      ? `<span class="sicon" style="background-image:url('${esc(s.icon)}')"></span>`
      : `<span class="sicon none" aria-hidden="true">${esc((Array.from((s.name || '').trim())[0] || '·').toUpperCase())}</span>`;
  // An icon for the design sample (the page opened in a browser, with no host): two letters on a colour.
  const sampleBanner = (from, to) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="1280" height="400" fill="url(#g)"/><circle cx="980" cy="150" r="90" fill="#ffd27a" opacity=".85"/><path d="M0 330 L160 250 300 300 470 210 640 300 800 240 960 310 1120 260 1280 320 V400 H0z" fill="#0b0914" opacity=".55"/></svg>`);
  const sampleIcon = (colour, text) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="${colour}"/><text x="48" y="62" font-family="Arial" font-weight="700" font-size="40" text-anchor="middle" fill="#fff">${text}</text></svg>`);
  // ---- flags: a server's region (sets region "UK") as a small flag before its name --------------------------
  // Drawn here, 30 x 20: Windows has no flag emoji, and the launcher carries no picture files for them. Flags of
  // plain bands are a line each; the others are drawn by hand, simplified (no coats of arms, few stars). A region
  // with no drawing shows its two letters.
  const FLAG_BANDS = {
    DE: 'h:#000,#D00,#FFCE00', FR: 'v:#0055A4,#FFF,#EF4135', IT: 'v:#009246,#FFF,#CE2B37', IE: 'v:#169B62,#FFF,#FF883E',
    BE: 'v:#000,#FAE042,#ED2939', RO: 'v:#002B7F,#FCD116,#CE1126', NL: 'h:#AE1C28,#FFF,#21468B', RU: 'h:#FFF,#0039A6,#D52B1E',
    LU: 'h:#ED2939,#FFF,#00A1DE', HU: 'h:#CE2939,#FFF,#477050', BG: 'h:#FFF,#00966E,#D62612', LT: 'h:#FDB913,#006A44,#C1272D',
    EE: 'h:#0072CE,#000,#FFF', AT: 'h:#ED2939,#FFF,#ED2939', PL: 'h:#FFF,#DC143C', UA: 'h:#0057B7,#FFD700', ID: 'h:#CE1126,#FFF',
    NG: 'v:#008751,#FFF,#008751', PE: 'v:#D91023,#FFF,#D91023', CO: 'h:#FCD116,#FCD116,#003893,#CE1126',
    ES: 'h:#AA151B,#F1BF00,#F1BF00,#AA151B', LV: 'h:#9E3039,#9E3039,#FFF,#9E3039,#9E3039', AR: 'h:#74ACDF,#FFF,#74ACDF',
    TH: 'h:#A51931,#F4F5F8,#2D2A4A,#2D2A4A,#F4F5F8,#A51931', MX: 'v:#006847,#FFF,#CE1126', EG: 'h:#CE1126,#FFF,#000',
  };
  const star = (cx, cy, r, fill) => {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2, d = i % 2 ? r * 0.4 : r;
      p.push(`${(cx + d * Math.cos(a)).toFixed(2)},${(cy + d * Math.sin(a)).toFixed(2)}`);
    }
    return `<polygon points="${p.join(' ')}" fill="${fill}"/>`;
  };
  const bg = (c) => `<rect width="30" height="20" fill="${c}"/>`;
  const cross = (x, y, w, c) => `<path d="M${x - w / 2} 0h${w}v20h${-w}zM0 ${y - w / 2}h30v${w}H0z" fill="${c}"/>`;
  const FLAG_DRAWN = {
    GB: () => `${bg('#012169')}<path d="M0 0L30 20M30 0L0 20" stroke="#FFF" stroke-width="4"/><path d="M0 0L30 20M30 0L0 20" stroke="#C8102E" stroke-width="1.6"/>${cross(15, 10, 6, '#FFF')}${cross(15, 10, 3.6, '#C8102E')}`,
    US: () => `${bg('#B22234')}<path d="M0 1.54h30v1.54H0zM0 4.62h30v1.54H0zM0 7.7h30v1.54H0zM0 10.78h30v1.54H0zM0 13.86h30v1.54H0zM0 16.94h30v1.54H0z" fill="#FFF"/><rect width="12" height="10.78" fill="#3C3B6E"/>${[2, 6, 10].map((x) => [2, 5.4, 8.8].map((y) => `<circle cx="${x}" cy="${y}" r=".8" fill="#FFF"/>`).join('')).join('')}`,
    CA: () => `${bg('#FFF')}<path d="M0 0h7.5v20H0zM22.5 0H30v20h-7.5z" fill="#D80621"/><path d="M15 4l1.2 2.4 1.6-.6-.5 3 2-.9-.4 1.6 1.6.5-2.9 2.4.4 1.2-2.6-.4v3h-.8v-3l-2.6.4.4-1.2-2.9-2.4 1.6-.5-.4-1.6 2 .9-.5-3 1.6.6z" fill="#D80621"/>`,
    SE: () => `${bg('#006AA7')}${cross(11, 10, 4, '#FECC00')}`,
    DK: () => `${bg('#C8102E')}${cross(10.5, 10, 3, '#FFF')}`,
    FI: () => `${bg('#FFF')}${cross(10.5, 10, 5, '#003580')}`,
    NO: () => `${bg('#BA0C2F')}${cross(11, 10, 6, '#FFF')}${cross(11, 10, 3, '#00205B')}`,
    IS: () => `${bg('#02529C')}${cross(11, 10, 6, '#FFF')}${cross(11, 10, 3, '#DC1E35')}`,
    CH: () => `${bg('#DA291C')}<path d="M12.5 4h5v12h-5zM9 7.5h12v5H9z" fill="#FFF"/>`,
    JP: () => `${bg('#FFF')}<circle cx="15" cy="10" r="6" fill="#BC002D"/>`,
    BR: () => `${bg('#009B3A')}<path d="M15 2.5L27 10 15 17.5 3 10z" fill="#FEDF00"/><circle cx="15" cy="10" r="4.2" fill="#002776"/>`,
    TR: () => `${bg('#E30A17')}<circle cx="11" cy="10" r="5" fill="#FFF"/><circle cx="12.3" cy="10" r="4" fill="#E30A17"/>${star(17, 10, 2.4, '#FFF')}`,
    IL: () => `${bg('#FFF')}<path d="M0 2.5h30V5H0zM0 15h30v2.5H0z" fill="#0038B8"/><path d="M15 6.2l3.3 5.7h-6.6zM15 13.8l-3.3-5.7h6.6z" fill="none" stroke="#0038B8" stroke-width=".8"/>`,
    CN: () => `${bg('#DE2910')}${star(6, 6, 3.4, '#FFDE00')}`,
    VN: () => `${bg('#DA251D')}${star(15, 10, 5.4, '#FF0')}`,
    PT: () => `${bg('#F00')}<rect width="12" height="20" fill="#060"/><circle cx="12" cy="10" r="3.4" fill="#FF0"/>`,
    GR: () => `${bg('#0D5EAF')}<path d="M0 2.22h30v2.22H0zM0 6.67h30v2.22H0zM0 11.11h30v2.22H0zM0 15.56h30v2.22H0z" fill="#FFF"/><rect width="11.1" height="11.1" fill="#0D5EAF"/><path d="M4.44 0h2.22v11.1H4.44zM0 4.44h11.1v2.22H0z" fill="#FFF"/>`,
    CZ: () => `${bg('#FFF')}<rect y="10" width="30" height="10" fill="#D7141A"/><path d="M0 0l15 10L0 20z" fill="#11457E"/>`,
    IN: () => `${bg('#FFF')}<rect width="30" height="6.67" fill="#F93"/><rect y="13.33" width="30" height="6.67" fill="#138808"/><circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" stroke-width=".7"/>`,
    AE: () => `${bg('#FFF')}<rect width="30" height="6.67" fill="#00732F"/><rect y="13.33" width="30" height="6.67" fill="#000"/><rect width="7.5" height="20" fill="#F00"/>`,
    CL: () => `${bg('#FFF')}<rect y="10" width="30" height="10" fill="#D52B1E"/><rect width="10" height="10" fill="#0039A6"/>${star(5, 5, 2.8, '#FFF')}`,
    EU: () => `${bg('#039')}${Array.from({ length: 12 }, (_, i) => `<circle cx="${(15 + 6 * Math.sin((Math.PI / 6) * i)).toFixed(2)}" cy="${(10 - 6 * Math.cos((Math.PI / 6) * i)).toFixed(2)}" r=".9" fill="#FC0"/>`).join('')}`,
  };
  const flagArt = (code) => {
    if (FLAG_DRAWN[code]) return FLAG_DRAWN[code]();
    const b = FLAG_BANDS[code];
    if (!b) return '';
    const cols = b.slice(2).split(','), n = cols.length, v = b[0] === 'v';
    return cols.map((c, i) => `<rect shape-rendering="crispEdges" ${v ? `x="${(30 / n) * i}" width="${30 / n + 0.05}" height="20"` : `y="${(20 / n) * i}" width="30" height="${20 / n + 0.05}"`} fill="${c}"/>`).join('');
  };
  // A region's name in the launcher's language: the browser's own for countries; EU, which it does not name, from
  // the locale file (region.EU).
  let regionNames = null, regionLang = '';
  const regionName = (code) => {
    if (code === 'EU') return t('region.EU');
    const lang = document.documentElement.lang || 'en';
    try {
      if (!regionNames || regionLang !== lang) { regionNames = new Intl.DisplayNames([lang], { type: 'region' }); regionLang = lang; }
      return regionNames.of(code) || code;
    } catch { return code; }
  };
  // The flag of a server's region, in a column of its own between the players and the ping (the only picture
  // before a name is the server's icon); nothing when it names none.
  const flag = (s) => {
    const code = /^[A-Z]{2}$/.test(s.region || '') ? s.region : '';
    if (!code) return '';
    const art = flagArt(code), name = regionName(code);
    return art
      ? `<svg class="flag" viewBox="0 0 30 20" role="img" aria-label="${esc(name)}"><title>${esc(name)}</title>${art}</svg>`
      : `<span class="flag code" title="${esc(name)}">${code}</span>`;
  };
  // A server's mode: [its name, its css class]. The three known ones are translated; any other is shown as it comes.
  const modeOf = (k) => (['rp', 'free', 'races'].includes(k) ? [t(`mode.${k}`), k] : [k || '', '']);
  // [id, filter]: the label is t('filter.<id>').
  // The Mode column's menu. st.filter is a mode ('all', one of MODES or any other mode a server announces);
  // st.room and st.open are the two switches under it (has room, no password).
  const MODES = ['rp', 'free', 'races'];
  const TOGGLES = [['room', (s) => s.players < s.slots], ['open', (s) => !s.locked]];
  const byMode = (m) => (m === 'all' ? () => true : (s) => (s.mode || '') === m);
  const byToggles = (s) => TOGGLES.every(([k, f]) => !st[k] || f(s));
  // Servers' tabs: by where a server comes from (Public, Added, Local), then your own lists (Favorites,
  // Recent). A server can be in more than one (a public server you also added and starred).
  // [id, filter]: the label is t('source.<id>').
  const SOURCES = [
    ['public', (s) => !!s.public],
    ['added', (s) => !!s.manual],
    ['local', (s) => (s.local || s.lan) && s.from !== 'recent'],
    ['favorites', (s) => !!s.fav],
    ['recent', (s) => !!s.recent],
  ];
  // Your own lists: never picked by themselves as the first tab.
  const MINE = ['favorites', 'recent'];
  let savedSrc = null;
  try { savedSrc = localStorage.getItem('vidino.source'); } catch (_) { /* no storage */ }
  const st = { servers: [], sel: null, view: 'all', src: SOURCES.some((x) => x[0] === savedSrc) ? savedSrc : null, filter: 'all', q: '', info: {}, update: null, updHidden: false, confirm: null, versions: null, verAsked: false, verPick: null, verConfirm: null, gone: { manual: new Set(), recent: new Set() }, join: null, joinTick: null, session: null, news: null, newsFresh: new Set() };
  // The made-up steps of the join screen until the host says how far it is: join.step<n> and join.step<n>.sub.
  const JOIN_STEPS = [1, 2, 3, 4];
  const JOIN_PHASE = ['client', 'client', 'launch', 'network'];

  const pingClass = (p) => (p == null ? '' : p < 80 ? 'p-ok' : p < 160 ? 'p-warn' : 'p-bad');
  const alive = (s) => s.ping != null;
  // The line under a server's name: its address and where it is (servers[].place: pc, lan or internet).
  const subOf = (s) => (s.place ? `${s.addr} · ${t(`place.${s.place}`)}` : s.sub);
  // Not asked yet (the list comes first, the ping a moment later): not drawn as a server that does not answer.
  const waiting = (s) => !alive(s) && !!s.pending;
  // Answering first, then the ones still being asked, then the ones that do not answer.
  const reported = (s) => mac && !!s.listed;
  const rank = (s) => (alive(s) || reported(s) ? 2 : waiting(s) ? 1 : 0);
  const inSource = (k) => SOURCES.find((x) => x[0] === k)[1];
  // The list the current view or tab shows, before the mode filter and the search.
  const inView = (s) => inSource(st.src || 'public')(s);
  const onTab = (k) => st.view === 'all' && (st.src || 'public') === k;
  const inRecent = () => onTab('recent');
  // Which rows have a remove button: Added (out of the list for good) and Recent (forget it).
  const removable = (s) => (onTab('added') && !!s.manual) || (inRecent() && s.recent);
  // Until a tab is picked: the first one with something in it.
  const pickSource = () => {
    if (st.src) return;
    const s = SOURCES.find((x) => !MINE.includes(x[0]) && st.servers.some(x[1]));
    if (s) st.src = s[0];
  };
  const setSource = (k) => {
    st.src = k; st.confirm = null;
    try { localStorage.setItem('vidino.source', k); } catch (_) { /* no storage */ }
    drawList();
  };

  function visible() {
    const q = st.q.trim().toLowerCase();
    return st.servers
      .filter(inView)
      .filter(byMode(st.filter))
      .filter(byToggles)
      .filter((s) => !q || [s.name, subOf(s), s.addr, ...(s.resources || [])].join(' ').toLowerCase().includes(q))
      .sort((a, b) => rank(b) - rank(a) || bySort(a, b) || !!b.official - !!a.official || !!b.fav - !!a.fav || b.players - a.players);
  }
  // A click on Players or Ping sorts by it (players most first, ping lowest first), a second click turns it round,
  // a third goes back to the usual order. Servers that do not answer stay at the bottom either way.
  const SORTS = { players: (a, b) => b.players - a.players, ping: (a, b) => (a.ping ?? 1e9) - (b.ping ?? 1e9) };
  const bySort = (a, b) => (st.sort ? SORTS[st.sort](a, b) * (st.sortRev ? -1 : 1) : 0);
  const cycleSort = (k) => {
    if (st.sort !== k) { st.sort = k; st.sortRev = false; } else if (!st.sortRev) st.sortRev = true; else st.sort = null;
    drawList();
  };
  const drawSortHeads = () => document.querySelectorAll('th[data-sort]').forEach((h) => {
    h.classList.toggle('sorted', st.sort === h.dataset.sort);
    h.classList.toggle('rev', st.sort === h.dataset.sort && !!st.sortRev);
  });

  function drawList() {
    const rows = visible();
    if (!rows.some((s) => s.id === st.sel)) st.sel = rows.length ? rows[0].id : null;
    const inAdded = st.view === 'all' && st.src === 'added';
    const firstDead = mac ? -1 : rows.findIndex((s) => !alive(s) && !waiting(s));
    const dead = firstDead < 0 ? 0 : rows.length - firstDead;
    $('#rows').innerHTML = rows.map((s, i) => {
      const m = modeOf(s.mode);
      const full = alive(s) && s.players >= s.slots;
      // A line above the servers that do not answer, when some do.
      const gap = i === firstDead && i > 0 ? `<tr class="gap"><td colspan="7">${esc(t('list.noanswer', { n: dead }))}</td></tr>` : '';
      const play = (mac ? macCanPlay(s) && !st.session : alive(s) && !full) ? `<span class="play" data-play title="${esc(t('detail.connect'))}">${ico('play')}<em>${esc(t('list.play'))}</em></span>` : '';
      const rm = removable(s) ? `<span class="rm" data-rm title="${esc(t(inRecent() ? 'list.rm.recent' : 'list.rm.added'))}">${ico('close')}</span>` : '';
      return `${gap}<tr data-id="${esc(s.id)}" class="${s.id === st.sel ? 'sel' : ''} ${mac || alive(s) || waiting(s) ? '' : 'offline'} ${s.photo ? 'hasbg' : ''}"${s.banner && !s.photo ? ' data-banner' : ''}>
        <td>${s.photo ? `<i class="rbg" style="--bg:url('${esc(s.photo)}')"></i>` : ''}<span class="fav ${s.fav ? 'on' : ''}" data-fav title="${esc(t(s.fav ? 'list.fav.off' : 'list.fav.on'))}">${ico('star')}</span></td>
        <td class="name"><div class="nrow">${icon(s)}<div class="ntext"><div class="nl"><b title="${esc(s.name)}">${esc(s.name)}</b>${s.official ? `<span class="tag official" title="${esc(t('tag.official.title'))}">${esc(t('tag.official'))}</span>` : ''}${s.locked ? `<span class="lock" title="${esc(t('tag.locked'))}">${LOCK}</span>` : ''}${s.manual && !inAdded ? `<span class="tag" title="${esc(t('tag.added.title'))}">${esc(t('tag.added'))}</span>` : ''}</div><small>${esc(subOf(s) || s.addr)}</small></div></div></td>
        <td class="mode"><i class="mdot ${m[1]}"></i>${esc(m[0])}</td>
        <td><div class="players ${full ? 'full' : ''}"><span class="num">${alive(s) || ((waiting(s) || reported(s)) && s.slots) ? `${s.players}<em>/${s.slots}</em>` : '–'}</span>${full ? `<span class="fulltag">${esc(t('list.full'))}</span>` : ''}</div></td>
        <td class="reg">${flag(s)}</td>
        <td class="r"><span class="ping ${pingClass(s.ping)}${waiting(s) ? ' wait' : ''}">${alive(s) ? `${s.ping}<small>${esc(t('unit.ms'))}</small>` : waiting(s) ? '<i></i><i></i><i></i>' : '–'}</span></td>
        <td class="x">${play}${rm}</td></tr>`;
    }).join('');
    watchBanners();
    if (mac) drawMacRowArt();
    const empty = $('#empty');
    empty.hidden = rows.length > 0;
    if (!rows.length) empty.innerHTML = emptyText();
    const shown = st.servers.filter(inView), on = shown.filter(alive);
    const fact = (label, n) => `<div class="fact"><small>${esc(label)}</small><b>${n}</b></div>`;
    if (!mac) $('#count').title = t('list.count', { online: on.length, playing: on.reduce((n, s) => n + s.players, 0) });
    $('#count').innerHTML = mac ? `<div class="fact"><b>${esc(tn('mac.count', shown.length))}</b></div>`
      : fact(t('list.online'), `<i class="dot ${on.length ? 'ok' : ''}"></i>${on.length}`) + fact(t('list.playing'), on.reduce((n, s) => n + s.players, 0));
    $('#src-note').textContent = sourceNote();
    drawModes(shown);
    drawSortHeads();
    $('#sources').hidden = st.view !== 'all';
    // (After the first state: until then the tab is not picked yet.)
    const pubOn = !!st.got && st.view === 'all' && (st.src || 'public') === 'public';
    if (pubOn !== st.pubOn) { st.pubOn = pubOn; send({ cmd: 'public', on: pubOn }); }
    $('#sources').innerHTML = SOURCES.filter(([k]) => !mac || ['public', 'added', 'favorites'].includes(k)).map(([k, f]) => `<a data-src="${k}" class="${k === (st.src || 'public') ? 'on' : ''}${k === MINE[0] ? ' mine' : ''}">${esc(t(`source.${k}`))}<em>${k === 'public' ? publicCount() : st.servers.filter(f).length}</em></a>`).join('');
    // Remove all (Added) or Clear (Recent), when there is something to take out.
    const clr = $('#btn-clear');
    const n = shown.filter(removable).length;
    clr.hidden = !n;
    // A trash icon; its words are the tooltip (and what the confirm line under it says).
    clr.innerHTML = TRASH; clr.title = t(inRecent() ? 'list.clear.recent' : 'list.clear.added');
    if (!n && st.confirm) st.confirm = null;
    drawConfirm();
    drawDetail();
  }
  // WebKit positions absolute descendants of <tr> against the window. Paint the same banner
  // behind each row, with its box measured in scroll-content coordinates.
  let macArtLayer, macArtResize;
  let macArtSlots = new Map();
  function drawMacRowArt() {
    const wrap = $('.table-wrap'), table = wrap.querySelector('table');
    if (!macArtLayer) {
      macArtLayer = document.createElement('div');
      macArtLayer.className = 'row-art-layer';
      macArtLayer.setAttribute('aria-hidden', 'true');
      wrap.prepend(macArtLayer);
      macArtResize = new ResizeObserver(drawMacRowArt);
      macArtResize.observe(wrap);
      macArtResize.observe(table);
      wrap.addEventListener('pointerover', (e) => paintMacHover(e.target.closest('tr[data-id]')));
      wrap.addEventListener('pointerleave', () => paintMacHover(null));
    }
    const frame = wrap.getBoundingClientRect();
    if (!frame.width || !frame.height) { macArtLayer.replaceChildren(); macArtSlots.clear(); return; }
    const rows = Array.from(table.querySelectorAll('tr.hasbg[data-id]'));
    // Reconcile by id so hover transitions do not restart when the list is refreshed.
    const visibleIds = new Set(rows.map((row) => row.dataset.id));
    for (const [id, slot] of macArtSlots) {
      if (!visibleIds.has(id)) { slot.remove(); macArtSlots.delete(id); }
    }
    for (const row of rows) {
      const oldArt = row.querySelector('.rbg');
      if (!oldArt) continue;
      let slot = macArtSlots.get(row.dataset.id);
      if (!slot) {
        slot = document.createElement('div');
        slot.className = 'row-art-slot';
        slot.append(oldArt.cloneNode(false));
        macArtLayer.append(slot);
        macArtSlots.set(row.dataset.id, slot);
      }
      const art = slot.firstElementChild;
      const bg = oldArt.style.getPropertyValue('--bg');
      if (bg !== art.style.getPropertyValue('--bg')) art.style.setProperty('--bg', bg);
      const rect = row.getBoundingClientRect();
      slot.style.left = String(rect.left - frame.left + wrap.scrollLeft) + 'px';
      slot.style.top = String(rect.top - frame.top + wrap.scrollTop) + 'px';
      slot.style.width = String(rect.width) + 'px';
      slot.style.height = String(rect.height) + 'px';
      slot.classList.toggle('sel', row.classList.contains('sel'));
      slot.classList.toggle('hover', row.matches(':hover'));
    }
  }

  function paintMacHover(row) {
    const active = row?.dataset.id;
    for (const [id, slot] of macArtSlots) slot.classList.toggle('hover', id === active);
  }

  const LINK = ico('link'), TRASH = ico('trash'), LOCK = ico('lock'), FUNNEL = ico('filter');
  // The Mode column's header: its name, the mode picked, and a button that opens the menu with each mode's count
  // (in the tab, with the two switches applied) and the two switches.
  function drawModes(shown) {
    const pool = shown.filter(byToggles);
    const extra = [...new Set(pool.map((s) => s.mode || '').filter((m) => m && !MODES.includes(m)))].sort();
    const list = ['all', ...MODES, ...extra];
    if (!list.includes(st.filter)) st.filter = 'all';
    const label = (m) => (m === 'all' ? t('filter.all') : modeOf(m)[0]);
    const active = st.filter !== 'all' || TOGGLES.some(([k]) => st[k]);
    $('#modepick').innerHTML = `<span>${esc(t('list.mode'))}</span>${st.filter !== 'all' ? `<b class="mode ${modeOf(st.filter)[1]}">${esc(label(st.filter))}</b>` : ''}`
      + `<i class="fbtn ${active ? 'on' : ''}" title="${esc(t('list.mode.filter'))}">${FUNNEL}</i>`;
    $('#modemenu').innerHTML = list.map((m) => {
      const n = pool.filter(byMode(m)).length;
      return `<a data-mode="${esc(m)}" class="${m === st.filter ? 'on' : ''} ${n ? '' : 'none'}"><span class="mode ${m === 'all' ? '' : modeOf(m)[1]}">${esc(label(m))}</span><em>${n}</em></a>`;
    }).join('')
      + `<hr>` + TOGGLES.map(([k]) => `<a data-tog="${k}" class="tog ${st[k] ? 'on' : ''}"><i></i>${esc(t(`filter.${k}`))}</a>`).join('');
  }
  const toggleModes = (on) => { $('#modemenu').hidden = !(on ?? $('#modemenu').hidden); };
  const toggleDirect = (on) => {
    $('#directbox').hidden = !on;
    if (on) setTimeout(() => $('#direct').focus(), 0);
  };
  // Public's number: the list's own, the last one fetched while the tab is closed (nothing until it is opened).
  const publicCount = () => {
    const p = st.info.publicList || {};
    return p.open ? st.servers.filter(inSource('public')).length : p.tried ? p.count : '';
  };
  // The line under the page's title: what the tab is.
  function sourceNote() {
    if ((st.src || 'public') === 'public') {
      const p = st.info.publicList || {};
      if (mac) return p.errorKey ? t('mac.list_error') : t('mac.source');
      return p.error ? t('note.public.error', { error: errorText(p.error) }) : t('note.public');
    }
    return t(`note.${['added', 'favorites', 'recent'].includes(st.src) ? st.src : 'local'}`);
  }
  function emptyText() {
    const searching = st.q.trim() || st.filter !== 'all' || TOGGLES.some(([k]) => st[k]);
    // empty.<case> is the title, empty.<case>.sub the line under it.
    const say = (k, v) => nothing(esc(t(`empty.${k}`)), th(`empty.${k}.sub`, v));
    if (searching && st.servers.some(inView)) return say('nomatch');
    if (['favorites', 'recent', 'added', 'local'].includes(st.src)) return say(st.src);
    const p = st.info.publicList || {};
    if (!p.tried) return say('loading');
    if ((p.error || p.errorKey) && !p.count) return say('nopublic', { error: p.errorKey ? t(p.errorKey) : errorText(p.error) });
    return say('public');
  }
  // Remove all / Clear recent, asked first.
  function drawConfirm() {
    const el = $('#confirm'), c = st.confirm;
    el.hidden = !c;
    if (!c) { el.innerHTML = ''; return; }
    const n = st.servers.filter(inView).filter(removable).length;
    const favs = st.servers.filter(inView).filter((s) => removable(s) && s.fav).length;
    el.innerHTML = `<i class="card-ico bad">${TRASH}</i>` + (c === 'recent'
      ? `<div><b>${esc(t('confirm.recent'))}</b><span>${esc(tn('confirm.recent.sub', n))}</span></div>
         <div class="btn2 ghost" id="confirm-no">${esc(t('common.cancel'))}</div><div class="btn2 danger" id="confirm-ok">${esc(t('list.clear.recent'))}</div>`
      : `<div><b>${esc(tn('confirm.added', n))}</b><span>${esc(t('confirm.added.sub'))}${favs ? ` ${esc(tn('confirm.added.favs', favs))}` : ''}</span></div>
         <div class="btn2 ghost" id="confirm-no">${esc(t('common.cancel'))}</div><div class="btn2 danger" id="confirm-ok">${esc(t('list.clear.added'))}</div>`);
  }
  // What was just removed: a state the host was already making may still have it. Kept out until a state
  // comes without it.
  const hide = (list) => {
    ['manual', 'recent'].forEach((k) => {
      const key = (s) => (k === 'manual' ? s.manual : s.addr);
      const still = new Set(list.filter((s) => s[k]).map(key));
      st.gone[k].forEach((a) => { if (!still.has(a)) st.gone[k].delete(a); });
      list.forEach((s) => { if (s[k] && st.gone[k].has(key(s))) s[k] = k === 'manual' ? null : false; });
    });
    return list;
  };
  const removeOne = (s) => {
    if (!s) return;
    if (inRecent()) send({ cmd: 'recent_remove', addr: s.addr });
    else if (s.manual) send({ cmd: 'manual', addr: s.manual, on: false });
    // Gone from the list now; the host's next state agrees (see hide()).
    const i = st.servers.indexOf(s);
    if (inRecent()) { st.gone.recent.add(s.addr); s.recent = false; } else { st.gone.manual.add(s.manual); s.manual = null; }
    if (st.sel === s.id) { const v = visible(); st.sel = v.length ? v[Math.min(i, v.length - 1)].id : null; }
    drawList();
  };
  const clearAll = () => {
    const c = st.confirm; st.confirm = null;
    if (c === 'recent') { send({ cmd: 'recent_remove', all: true }); st.servers.forEach((s) => { if (s.recent) st.gone.recent.add(s.addr); s.recent = false; }); }
    else { send({ cmd: 'manual_clear' }); st.servers.forEach((s) => { if (s.manual) st.gone.manual.add(s.manual); s.manual = null; }); }
    drawList();
  };

  const bannersAsked = new Set();
  // A server's banner, asked of the host once for each banner it says it has (the list does not carry them):
  // when it is opened, or when its row scrolls into view (see watchBanners).
  function askBanner(s) {
    if (!s || !s.banner || s.photo || bannersAsked.has(`${s.addr}|${s.banner}`)) return;
    bannersAsked.add(`${s.addr}|${s.banner}`);
    send({ cmd: 'banner', addr: s.addr });
  }
  // Rows whose banner is not here yet: asked only once they are (nearly) on screen, so a long public list does
  // not fetch every banner at once.
  let bannerSeen = null;
  function watchBanners() {
    if (!('IntersectionObserver' in window)) return;
    if (!bannerSeen) {
      bannerSeen = new IntersectionObserver((seen) => seen.forEach((e) => {
        if (!e.isIntersecting) return;
        bannerSeen.unobserve(e.target);
        askBanner(st.servers.find((x) => x.id === e.target.dataset.id));
      }), { root: $('.table-wrap'), rootMargin: '200px 0px' });
    }
    bannerSeen.disconnect();
    $('#rows').querySelectorAll('tr[data-banner]').forEach((tr) => bannerSeen.observe(tr));
  }
  // The game Connect started, as the host follows it (window.vidino.session): starting (no second Connect until it
  // is in or gone), ingame, running (it runs, and the server does not say whether the player got there).
  const starting = () => !!st.session && st.session.stage === 'starting';
  const playingOn = (s) => !!st.session && st.session.stage === 'ingame' && !!s && st.session.addr === s.addr;
  // Connect: while the game starts it says so and waits, with a bar that moves; on the server you play on, "In game".
  const macCanPlay = (s) => !!(st.info?.macPlay && !st.info.macClientUpdating && s?.listed && !s.locked && !(s.slots > 0 && s.players >= s.slots));
  function connectButton(s, can) {
    if (mac && st.info?.macClientUpdating) {
      return `<div class="connect no" aria-disabled="true"><span>${esc(t('mac.update_wait'))}</span></div>`;
    }
    if (mac && !st.info?.macPlay) {
      if (st.info?.macSupported && s?.listed && !s.locked) {
        return `<button type="button" class="connect mac-action" data-mac-update><span>${esc(t('mac.install_client'))}</span></button>`;
      }
      const key = st.info?.macBrowseOnly ? 'mac.browse_only' : st.info?.macSupported ? 'mac.play_unavailable' : 'mac.play';
      return `<div class="connect no" aria-disabled="true"><span>${esc(t(key))}</span></div>`;
    }
    if (mac) can = macCanPlay(s) && !st.session;
    if (starting()) return `<div class="connect no busy" id="connect" title="${esc(t('session.starting.hint'))}"><span>${esc(t('session.starting.btn'))}</span></div>`;
    if (playingOn(s)) return `<div class="connect no in" id="connect"><span>${esc(t('session.ingame.btn'))}</span></div>`;
    return `<div class="connect ${can ? '' : 'no'}" id="connect">${can ? ico('play') : ''}<span>${esc(t(mac ? (can ? 'mac.play_runtime' : 'mac.play_unavailable') : !alive(s) ? 'detail.connect.noanswer' : can ? 'detail.connect' : 'detail.connect.full'))}</span><small>${can ? esc(t('key.enter')) : ''}</small></div>`;
  }
  // The footer's first words while a game of ours runs: what it is doing, and on which server.
  function sessionFooter() {
    const x = st.session;
    if (!x || !['starting', 'ingame', 'running'].includes(x.stage)) return '';
    const name = x.name || x.addr || '';
    return `<span class="sess ${x.stage}" title="${esc(t(`session.${x.stage}.hint`))}"><i class="p"></i>${th(`session.${x.stage}`, { name })}</span>`;
  }
  // A Connect that must wait says why, once, instead of starting a second game.
  const waitForGame = (s) => {
    if (st.join && st.join.active && !st.join.error) return true;
    if (!starting() && !playingOn(s)) return false;
    window.vidino.notice({ kind: 'info', text: t(starting() ? 'session.starting.hint' : 'session.ingame.hint') });
    return true;
  };

  // A server's name over its banner: long names get a smaller size (and at most two lines, see .photo h2),
  // so they never cover the whole picture. The full name stays on hover.
  function titleFit(name) {
    const n = String(name || '').length;
    return n > 44 ? 'fit-3' : n > 30 ? 'fit-2' : n > 18 ? 'fit-1' : '';
  }

  function macPlayProblem(server) {
    const issue = st.info?.macPlayIssue;
    if (!mac || !issue || issue.id !== server.id) return '';
    const version = issue.versionProblem && issue.required
      ? `<span>${th('mac.update_required', { version: issue.required })}</span>` : '';
    const disabled = st.info.macClientUpdating || !!st.session;
    const action = issue.versionProblem
      ? `<button type="button" class="btn2 sm mac-action" data-mac-server-update="${esc(server.id)}" ${disabled ? 'disabled' : ''}>
           ${esc(t(st.info.macClientUpdating ? 'mac.update_wait' : 'mac.update_check'))}</button>` : '';
    return `<div class="vermatch" role="status"><div class="vm-row">
      <div><b>${esc(t(issue.key))}</b>${version}${issue.versionProblem && st.session ? `<span>${esc(t('mac.update_close_game'))}</span>` : ''}</div>
      ${action}</div></div>`;
  }

  function drawDetail() {
    const s = st.servers.find((x) => x.id === st.sel);
    const d = $('#detail');
    if (!s) { d.innerHTML = ''; return; }
    const m = modeOf(s.mode);
    const can = !mac && alive(s) && s.players < s.slots;
    const res = s.resources || [];
    const who = alive(s) ? s.who || [] : [];
    // Up to 10 names (two columns of five); the ping only when the server gives one.
    const shown = who.slice(0, 10);
    const more = Math.max(s.players || 0, who.length) - shown.length;
    // Its banner (load_server_banner): `s.banner` is the one it says it has, `s.photo` the picture once the host
    // has it. Asked for here, once for each, when the server is first looked at: the list does not carry banners.
    askBanner(s);
    // The bar at the bottom: a light (does it answer), the server in short, and its buttons.
    const light = playingOn(s) ? 'in' : alive(s) || reported(s) ? (s.slots && s.players >= s.slots ? 'warn' : 'ok') : waiting(s) ? 'wait' : '';
    const players = (alive(s) || (reported(s) && s.slots)) ? `${s.players}<em>/${s.slots}</em>` : '–';
    const ping = alive(s) ? `${s.ping}<em> ${esc(t('unit.ms'))}</em>` : '–';
    const used = alive(s) && s.slots ? Math.min(100, Math.round((100 * s.players) / s.slots)) : 0;
    // What the tiles above do not say: its mode, where it is, how many resources it runs.
    const facts = [['list.mode', m[0]], ['list.region', /^[A-Z]{2}$/.test(s.region || '') ? regionName(s.region) : ''], ['stat.resources', res.length]].filter(([, v]) => v);
    d.innerHTML = `
      <div class="photo" style="${s.photo ? `background-image:url('${esc(s.photo)}')` : ''}"><div class="over"><div class="mode dmode"><i class="mdot ${m[1]}"></i>${esc([m[0], s.language].filter(Boolean).join(' · '))}${s.official ? `<span class="tag official">${esc(t('tag.official'))}</span>` : ''}</div><div class="title">${s.icon ? icon(s) : ''}<h2 class="${titleFit(s.name)}" title="${esc(s.name)}">${esc(s.name)}</h2></div></div></div>
      <div class="stripe"><i></i><i></i><i></i></div>
      <div class="body-pane">
        <div class="stats">
          <div><small>${esc(t('stat.players'))}</small><b>${players}</b><i class="used ${used >= 100 ? 'full' : ''}"><i style="width:${used}%"></i></i></div>
          <div><small>${esc(t('stat.ping'))}</small><b class="${pingClass(s.ping)}">${ping}</b></div>
          <div><small>${esc(t('stat.version'))}</small><b class="ver ${needsNewer(s) ? 'warn' : ''}" title="${esc(s.version || '')}">${s.version ? esc(s.version) : '–'}</b></div>
        </div>
        <p>${esc(s.description || said(s.about) || (mac ? t('mac.source') : t(alive(s) ? 'detail.nodesc' : 'detail.noanswer')))}</p>
        ${mac ? macPlayProblem(s) : s.otherVersion && s.version ? serverVersion(s) : ''}
        ${res.length ? `<div><h3 class="${res.length > 5 ? 'res-h' : ''}" ${res.length > 5 ? 'data-resall' : ''}>${esc(t('detail.resources'))} <em>${res.length}</em></h3>${fiveResources(res)}</div>` : ''}
        ${shown.length ? `<div><h3>${esc(t('detail.playing'))}</h3><div class="who">${shown.map((p) => `<div><b title="${esc(p.name)}">${esc(p.name)}</b>${p.ping > 0 ? ` <span>${p.ping} ${esc(t('unit.ms'))}</span>` : ''}</div>`).join('')}${more > 0 ? `<div>${esc(tn('detail.more', more))}</div>` : ''}</div></div>` : ''}
      </div>
      <div class="enter">
        <div class="bar-state"><i class="light ${light}"></i><div><b title="${esc(s.name)}">${esc(s.name)}</b><small>${esc(s.addr)}</small></div></div>
        <div class="bar-facts">${facts.map(([k, v]) => `<div><small>${esc(t(k))}</small><b>${esc(v)}</b></div>`).join('')}</div>
        ${s.locked && can ? `<label class="field pw">${ico('lock')}<input id="join-pw" type="password" placeholder="${esc(t('detail.password'))}" spellcheck="false"></label>` : ''}
        ${inRecent() && s.recent ? `<div class="btn2 rm" id="rm-one" title="${esc(t('detail.forget'))}: ${esc(t('list.rm.recent'))}">${TRASH}</div>`
          : s.manual ? `<div class="btn2 rm" id="rm-one" title="${esc(t('common.remove'))}: ${esc(t('detail.remove.title'))}">${TRASH}</div>` : ''}
        ${s.public || s.manual || s.fav || s.recent ? `<div class="btn2 icon" id="invite" title="${esc(t('detail.invite'))}: ${esc(t('detail.invite.title'))}" aria-label="${esc(t('detail.invite'))}">${LINK}</div>` : ''}
        <div class="btn2" id="copy">${ico('copy')}<span>${esc(t('detail.copy'))}</span></div>
        ${connectButton(s, can)}
      </div>`;
  }

  // ---- settings ----
  // Functions, not lists: their labels follow the language.
  const OPTS = () => ({
    runtime: [['', t('opt.runtime.auto')], ['larp', t('opt.runtime.larp')], ['victory', t('opt.runtime.victory')], ['bogdy', t('opt.runtime.bogdy')], ['darner', 'Darner'], ['custom', t('opt.runtime.custom')]],
    console: [['', t('opt.console.auto')], ['x', t('opt.console.x')], ['s', t('opt.console.s')]],
    base_save: [['off', t('opt.base_save.off')], ['on', t('opt.base_save.on')]],
    auto_update: [['auto', t('opt.update.auto')], ['notify', t('opt.update.notify')], ['off', t('opt.update.off')]],
    update_channel: [['stable', t('opt.channel.stable')], ['beta', t('opt.channel.beta')]],
    news: [['on', t('opt.news.on')], ['off', t('opt.news.off')]],
    discord: [['on', t('opt.discord.on')], ['private', t('opt.discord.private')], ['off', t('opt.discord.off')]],
    language: [['', t('opt.language.auto')], ...I18N.list.map((x) => [x.code, x.name])],
  });
  // In game (the client's vidino.ini; the game's F2 menu has the same rows and picks a change up while playing).
  // [key, its options]: the label is t('game.<key>'), the hint t('game.<key>.hint') where there is one.
  const ONOFF = () => [['1', t('opt.on')], ['0', t('opt.off')]];
  const PCT = (vs) => vs.map((v) => [String(v), Math.round(v * 100) + '%']);
  const GAME = () => [
    ['debug', ONOFF()],
    ['tag_range', [50, 100, 150, 250, 500].map((v) => [String(v), t('unit.m', { n: v })])],
    ['ui_scale', PCT([0.75, 0.9, 1, 1.1, 1.25, 1.5])],
    ['voice', ONOFF()],
    ['voice_mode', [['ptt', t('opt.voice.ptt')], ['open', t('opt.voice.open')], ['listen', t('opt.voice.listen')]]],
    ['voice_volume', PCT([0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2])],
    ['mic_gain', PCT([0.5, 0.75, 1, 1.5, 2, 3])],
    ['chat_lines', [3, 5, 7, 10, 15].map((v) => [String(v), String(v)])],
    ['chat_lines_typing', [8, 12, 16, 20, 30].map((v) => [String(v), String(v)])],
  ];
  // The game's keys, as vidino.ini names them (client/vidino.cpp keyByName); a key set by hand stays a choice (gamePick).
  const KEY = (names) => names.map((n) => [n, n === 'none' ? t('opt.none') : `key.${n}` in I18N.en ? t(`key.${n}`) : n]);
  const KEYS = () => [
    ['chat_key', KEY(['Enter', 'T', 'Y', 'U'])],
    ['players_key', KEY(['F3', 'F1', 'F12', 'P'])],
    ['voice_key', KEY(['N', 'CAPSLOCK', 'LALT', 'B', 'Z'])],
    ['menu_key', KEY(['F2', 'F1', 'F12'])],
    ['console_key', KEY(['F8', 'F1', 'F12'])],
    ['debug_key', KEY(['F11', 'F12', 'F1'])],
    ['scoreboard_key', KEY(['F4', 'F1', 'F12', 'none'])],
    ['map_key', KEY(['DOWN', 'UP', 'LEFT', 'RIGHT', 'none'])],
    ['big_map_key', KEY(['none', 'M'])],
    ['weapon_pickup_key', KEY(['E', 'F', 'G', 'Q', 'none'])],
    ['weapon_drop_key', KEY(['none', 'X', 'Z', 'Q', 'G'])],
    ['passenger_key', KEY(['G', 'F', 'E', 'none'])],
    ['point_key', KEY(['B', 'X', 'Z', 'none'])],
  ];
  // Advanced: the trace channel (docs/TRACE.md). '' is the client's default; read when the game starts.
  const ADVANCED = () => [
    ['trace', [['', t('opt.auto.dev')], ['1', t('opt.on')], ['0', t('opt.off')]]],
    ['trace_level', ['error', 'warn', 'info', 'debug'].map((v) => [v, t(`opt.level.${v}`)])],
    ['trace_snapshot_hz', [['', t('opt.auto.debug')], ...[0, 1, 2, 5, 10].map((v) => [String(v), v ? t('unit.hz', { n: v }) : t('opt.off')])]],
    ['trace_legacy_log', ONOFF()],
    ['trace_csv', [['', t('opt.auto.vista')], ['1', t('opt.on')], ['0', t('opt.off')]]],
    ['car_copies_max', [16, 32, 64, 96, 128, 256].map((v) => [String(v), String(v)])],
    ['stand_heading_deg', [3, 6, 10].map((v) => [String(v), v + '°'])],
    ['jump_turn_pause_ms', [150, 300, 500].map((v) => [String(v), v + ' ms'])],
    ['order_budget', [8, 16, 32, 64].map((v) => [String(v), String(v)])],
    ['jump_vz_air', [['0.8', '0.8 m/s'], ['1.2', '1.2 m/s'], ['1.6', '1.6 m/s']]],
    ['duck_drop_m', [['0.20', '0.20 m'], ['0.28', '0.28 m'], ['0.36', '0.36 m']]],
  ];
  const gamePick = (g, [k, opts]) => {
    const cur = g[k] ?? '', label = esc(t(`game.${k}`)), hint = `game.${k}.hint` in I18N.en ? esc(t(`game.${k}.hint`)) : '';
    const list = opts.some(([val]) => val === cur) || cur === '' ? opts : [[cur, cur], ...opts];
    return row(label, `<select id="g-${k}" data-game>${list.map(([val, l]) => `<option value="${esc(val)}" ${cur === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`, hintLine(hint), `g-${k}`);
  };
  // The Discord account row of Settings. Drawn on its own: the rest of the page is not redrawn while it is open (the
  // player may be typing), but this row changes when the browser comes back from linking. The button says what it does
  // (data-act), so a click never does the other thing than what it shows.
  function drawDiscordLink() {
    const note = $('#s-dlink-note'), btn = $('#s-dlink');
    if (!note || !btn) return;
    const d = (st.info.settings || {}).discordLink;
    note.textContent = d == null ? t('set.discord_link.none') : d ? t('set.discord_link.as', { name: d }) : t('set.discord_link.yes');
    btn.dataset.act = d == null ? 'discord_link' : 'discord_unlink';
    btn.textContent = t(d == null ? 'set.discord_link.link' : 'set.discord_link.unlink');
  }

  function drawSettings() {
    const v = st.info.settings || {};
    const text = (k, label, hint, browse) => row(label, `<label class="field"><input id="s-${k}" value="${esc(v[k])}" spellcheck="false"></label>${browse ? `<div class="btn2" data-browse="${k}">${esc(t('common.browse'))}</div>` : ''}`,
      hintLine(hint), `s-${k}`);
    const pick = (k, label, hint) => row(label, `<select id="s-${k}">${OPTS()[k].map(([val, l]) => `<option value="${val}" ${(v[k] || ({ base_save: 'off', auto_update: 'auto', update_channel: 'stable', news: 'on', discord: 'on' }[k] || '')) === val ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`,
      hintLine(hint), `s-${k}`);
    // set.<key> is a row's label, set.<key>.hint the line under it.
    const lh = (k) => [esc(t(`set.${k}`)), `set.${k}.hint` in I18N.en ? esc(t(`set.${k}.hint`)) : ''];
    const head = hero('settings', t('eyebrow.settings'), t('nav.settings'), esc(t('set.lead')));
    if (mac) {
      const next = hintLine(esc(t('mac.next_launch')));
      $('#settings').innerHTML = head + card('globe', t('set.h.language'), pick('language', ...lh('language')))
        + card('pad', t('set.h.game'), `${st.info.macBaseSaveAvailable ? row(esc(t('set.base_save')), `<select id="s-mac-base-save">
            <option value="base" ${st.info.macBaseSave ? 'selected' : ''}>${esc(t('mac.base_save'))}</option>
            <option value="copy" ${!st.info.macBaseSave ? 'selected' : ''}>${esc(t('mac.copy_save'))}</option>
          </select>`, hintLine(esc(t('mac.base_hint'))), 's-mac-base-save') : ''}
        ${st.info.macSupported ? row(esc(t('mac.display')), `<select id="s-mac-display">${['windowed', 'borderless'].map(mode =>
            `<option value="${mode}" ${st.info.macDisplay === mode ? 'selected' : ''}>${esc(t(`mac.display.${mode}`))}</option>`).join('')}</select>`, next, 's-mac-display')
        + row(esc(t('mac.fps')), `<select id="s-mac-fps">${['20', '30', '40', '60'].map(fps =>
            `<option value="${fps}" ${st.info.macFPS === fps ? 'selected' : ''}>${fps} FPS</option>`).join('')}</select>`, next, 's-mac-fps')
        + row(esc(t('mac.upscale')), `<select id="s-mac-upscale">
            <option value="off" ${!st.info.macMetalFX ? 'selected' : ''}>${esc(t('mac.native_render'))}</option>
            <option value="metalfx" ${st.info.macMetalFX ? 'selected' : ''}>MetalFX</option>
          </select>`, hintLine(esc(t('mac.upscale_hint'))), 's-mac-upscale')
        + row(esc(t('mac.client')), `<span class="note">${esc(st.info.macClientVersion || t('mac.update_none'))}</span>
          <button type="button" class="btn2 mac-action" data-mac-update ${st.info.macClientUpdating || st.session ? 'disabled' : ''}>
            ${esc(t(st.info.macClientUpdating ? 'mac.update_wait' : 'mac.update_check'))}</button>`,
          hintLine(esc(t(st.session ? 'mac.update_close_game' : 'mac.update_hint')))) : ''}
        ${st.info.macCanChooseSource ? row(esc(t('mac.client_source')), `<select id="s-mac-client-source" ${st.session || st.info.macClientUpdating ? 'disabled' : ''}>
            <option value="managed" ${st.info.macFromBundle ? '' : 'selected'}>${esc(t('mac.client_managed'))}</option>
            <option value="bundled" ${st.info.macFromBundle ? 'selected' : ''}>${esc(t('mac.client_bundled'))}</option>
          </select>`, hintLine(esc(t('mac.client_source_hint'))), 's-mac-client-source') : ''}
        ${row(esc(t('mac.preview')), '', hintLine(esc(t(st.info.macBrowseOnly ? 'mac.browse_only' : st.info.macPlay ? 'mac.arcade_preview' : 'mac.windows'))))}`);
      return;
    }
    const game = (rows) => rows.map((r) => gamePick(v.ingame, r)).join('');
    $('#settings').innerHTML = head
      + card('wand', t('set.h.help'), row(esc(t('set.setup')), `<div class="btn2" id="s-setup">${esc(t('set.setup.run'))}</div>`, hintLine(esc(t('set.setup.hint'))))
        + row(esc(t('set.diag')), `<div class="btn2" id="s-diag">${esc(t('set.diag.run'))}</div>`,
          hintLine(`${esc(t('set.diag.hint'))} ${esc(t('set.diag.more'))} <a href="#" class="lnk" id="s-logs">${esc(t('set.diag.folder'))}</a>`)))
      + card('globe', t('set.h.language'), pick('language', ...lh('language')))
      + card('user', t('set.h.profile'), text('name', ...lh('name')) + (v.discordApp ? pick('discord', ...lh('discord')) : '')
        + row(esc(t('set.discord_link')), '<span class="note" id="s-dlink-note"></span><div class="btn2" id="s-dlink"></div>', hintLine(esc(t('set.discord_link.hint')))))
      + card('pad', t('set.h.game'), text('larp', ...lh('larp'), true) + pick('runtime', ...lh('runtime')) + pick('console', ...lh('console'))
        + text('game', ...lh('game'), true) + pick('base_save', ...lh('base_save')))
      + card('refresh', t('set.h.updates'), pick('auto_update', ...lh('auto_update')) + pick('update_channel', ...lh('update_channel')) + pick('news', ...lh('news'))
        + row(esc(t('set.version')), `<div class="btn2" id="upd-check2">${esc(t('set.version.check'))}</div>`,
          `<div class="hint" id="upd-note">${esc(updNote())}</div><div class="hint" id="upd-health" ${updateHealthNote() ? '' : 'hidden'}>${esc(updateHealthNote())}</div>`)
        + `<div id="ver-row">${versionRow()}</div>`)
      + (v.ingame ? card('users', t('set.h.ingame'), game(GAME()), t('set.h.ingame.hint'), 'two') + audioRows(v.ingame)
          + card('keys', t('set.h.keys'), game(KEYS()), t('set.h.keys.hint'), 'two') + card('sliders', t('set.h.advanced'), game(ADVANCED()), t('set.h.advanced.hint'), 'two')
        : card('users', t('set.h.ingame'), '', t('set.h.ingame.none')))
      + `<div class="save"><div class="bar-state"><i class="card-ico">${ico('gear')}</i><div><b>${esc(t('nav.settings'))}</b><small>${esc(t('set.save.hint'))}</small></div></div>
        <div class="connect" id="s-save">${ico('check')}<span>${esc(t('common.save'))}</span></div></div>`;
    drawDiscordLink();
  }
  // ---- microphone and speakers ----
  // Device ids are Windows' (the game's vidino.ini keeps the same ones); '' follows Windows' default.
  const devPick = (g, k, label, list, hint) => {
    const cur = g[k] ?? '';
    const def = (list || []).find((d) => d.default);
    const opts = [['', def ? t('audio.default.named', { name: def.name }) : t('audio.default')], ...(list || []).map((d) => [d.id, d.name])];
    if (cur && !opts.some(([id]) => id === cur)) opts.push([cur, t(list ? 'audio.gone' : 'audio.saved')]);
    return row(label, `<select id="g-${k}" data-game data-dev>${opts.map(([id, l]) => `<option value="${esc(id)}" ${cur === id ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`, hintLine(hint), `g-${k}`);
  };
  const audioRows = (g) => {
    const a = st.audio || {};
    return card('mic', t('audio.h'), `${devPick(g, 'voice_input_device', esc(t('audio.mic')), a.inputs, esc(t('audio.mic.hint')))}
      ${devPick(g, 'voice_output_device', esc(t('audio.out')), a.outputs, esc(t('audio.out.hint')))}
      ${row(esc(t('audio.mictest')), `<div class="meter" id="a-meter">${'<i></i>'.repeat(30)}</div>
        <div class="btn2 ${st.micOn ? 'on' : ''}" id="a-mic" aria-disabled="${g.voice_mode === 'listen' ? 'true' : 'false'}">${esc(t(st.micOn ? 'audio.stop' : 'audio.test'))}</div>`,
        `${hintLine(esc(t('audio.mictest.hint')))}<label class="check"><input type="checkbox" id="a-monitor" ${st.monitor ? 'checked' : ''}> ${esc(t('audio.monitor'))}</label>`)}
      ${row(esc(t('audio.outtest')), `<div class="btn2" id="a-play">${esc(t('audio.play'))}</div>`, hintLine(esc(t('audio.outtest.hint'))))}`);
  };
  const micTest = (on) => {
    if (on && $('#g-voice_mode')?.value === 'listen') return;
    st.micOn = on;
    const v = (id) => ($(id) || {}).value || '';
    send(on ? { cmd: 'mic_test', on: true, input: v('#g-voice_input_device'), output: v('#g-voice_output_device'), monitor: !!st.monitor, gain: v('#g-mic_gain') || '1' } : { cmd: 'mic_test', on: false });
    const b = $('#a-mic'); if (b) { b.textContent = t(on ? 'audio.stop' : 'audio.test'); b.classList.toggle('on', on); }
    if (!on) drawLevel(0);
  };
  const drawLevel = (x) => {
    const bars = document.querySelectorAll('#a-meter i');
    const lit = Math.round(Math.max(0, x) * bars.length);
    bars.forEach((b, i) => { b.className = i < lit ? (i / bars.length < 0.65 ? 'ok' : i / bars.length < 0.85 ? 'warn' : 'bad') : ''; });
  };

  const saveSettings = () => {
    const m = { cmd: 'settings' };
    ['language', 'name', 'larp', 'runtime', 'console', 'game', 'base_save', 'auto_update', 'update_channel', 'news', 'discord'].forEach((k) => { const el = $(`#s-${k}`); if (el) m[k] = el.value; });
    document.querySelectorAll('[data-game]').forEach((el) => { m[el.id.slice(2)] = el.value; });
    send(m);
  };


  // ---- host server ----
  // The form lives in st.hf while the screen is open: the state that comes every few seconds only
  // updates the status column, not what is being typed.
  const fmtUp = (s) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`);
  function openHost() {
    const h = st.info.host || {};
    const sp = String(h.spawn || h.defaultSpawn || '').split(',').map((x) => x.trim());
    st.hf = { ...h, advOpen: !!st.advOpen, spawnParts: [0, 1, 2, 3].map((i) => sp[i] ?? (i === 3 ? '0' : '')), ensure: [...(h.ensure || [])], convars: (h.convars || []).map((c) => [...c]), errors: {} };
    drawHost();
  }
  function drawHost() {
    const f = st.hf;
    const err = (k) => (f.errors[k] ? `<div class="hint err">${esc(f.errors[k])}</div>` : '');
    const bad = (k) => (f.errors[k] ? 'bad' : '');
    const running = st.info.hosting && st.info.hosting.running;
    const hint = (k) => `<div class="hint">${esc(t(k))}</div>`;
    $('#host-form').innerHTML = hero('host', t('eyebrow.host'), t('nav.host'), t('host.lead'))
      + card('server', t('host.h.server'),
        row(esc(t('host.name')), `<label class="field ${bad('name')}"><input id="h-name" value="${esc(f.name)}" maxlength="64" spellcheck="false"></label>`, err('name') || hint('host.name.hint'), 'h-name')
        + row(esc(t('host.password')), `<label class="field ${bad('password')}"><input id="h-password" type="password" value="${esc(f.password)}" maxlength="64" placeholder="${esc(t('host.password.none'))}" spellcheck="false"></label><div class="btn2" id="h-showpw">${esc(t('host.password.show'))}</div>`,
          err('password') || hint('host.password.hint'), 'h-password'))
      + card('globe', t('host.h.network'),
        row(esc(t('host.port')), `<label class="field short ${bad('port')}"><input id="h-port" type="number" min="1" max="65535" value="${esc(f.port)}"></label>`, err('port') || hint('host.port.hint'), 'h-port')
        + row(esc(t('host.who')), `<div class="seg" id="h-lan"><span data-lan="0" class="${f.lan ? '' : 'on'}">${esc(t('host.who.pc'))}</span><span data-lan="1" class="${f.lan ? 'on' : ''}">${esc(t('host.who.net'))}</span></div>`,
          hint(f.lan ? 'host.who.net.hint' : 'host.who.pc.hint')))
      + card('users', t('host.h.players'),
        row(esc(t('host.max')), `<label class="field short ${bad('max')}"><input id="h-max" type="number" min="1" max="255" value="${esc(f.max)}"></label>`, err('max') || hint('host.max.hint'), 'h-max')
        + row(esc(t('host.spawn')), `<div class="btn2" id="h-spreset">${esc(t('host.spawn.default'))}</div>`, err('spawn') || hint('host.spawn.hint'), '',
          `<div class="xyz">${['X', 'Y', 'Z', t('host.spawn.heading')].map((l, i) => `<label class="field ${bad('spawn')}"><em>${esc(l)}</em><input id="h-sp${i}" value="${esc(f.spawnParts[i])}" spellcheck="false"></label>`).join('')}</div>`))
      + card('box', t('host.h.resources'),
        row(esc(t('host.folder')), `<label class="field ${bad('resources')}"><input id="h-res" value="${esc(f.resources)}" placeholder="${f.resdir ? th('host.folder.default', { path: f.resdir }) : ''}" spellcheck="false"></label><div class="btn2" data-browse="res">${esc(t('common.browse'))}</div>`,
          err('resources') || hint('host.folder.hint'), 'h-res')
        + row(esc(t('host.start.order')), '', '', '', `<div class="ensure" id="h-ensure"></div><div class="avail" id="h-avail"></div>${err('ensure')}`))
      + card('terminal', t('host.h.convars'), `<div class="row"><div class="convars" id="h-convars"></div>${err('convars')}</div>`)
      + drawAdvanced(f, err, bad)
      + `<div class="host-actions"><div class="bar-state" id="h-bar"></div>
        <div class="btn2 ghost" id="h-back">${esc(t('common.back'))}</div><div class="btn2" id="h-save">${esc(t('common.save'))}</div>
        <div class="connect" id="h-start">${ico('play')}<span>${esc(t(running ? 'host.restart' : 'host.start'))}</span></div>
      </div>`;
    drawEnsure(); drawConvars(); drawHostStatus();
  }
  // Advanced: the tick rate and the range (vidino_tick_hz, vidino_range), folded unless open or changed.
  function drawAdvanced(f, err, bad) {
    const a = f.advanced || { tickHz: [10, 20, 30], range: [50, 300, 1000] };
    const changed = Number(f.tickHz) !== a.tickHz[1] || Number(f.range) !== a.range[1];
    const open = f.advOpen || !!(f.errors.tickHz || f.errors.range);
    const now = open ? '' : changed ? `${esc(f.tickHz)} Hz · ${esc(t('unit.m', { n: f.range }))}` : esc(t('host.adv.defaults'));
    return `<section class="card adv ${open ? 'open' : ''}"><header class="card-head" id="h-adv"><i class="card-ico">${ico('sliders')}</i><div><h2>${esc(t('host.adv'))}</h2>${now ? `<p>${now}</p>` : ''}</div><i class="chev">${ico('down')}</i></header>
      <div class="rows" ${open ? '' : 'hidden'}>
      ${row(esc(t('host.tick')), `<label class="field short ${bad('tickHz')}"><input id="h-hz" type="number" min="${a.tickHz[0]}" max="${a.tickHz[2]}" value="${esc(f.tickHz)}"><span class="unit">HZ</span></label>`,
        err('tickHz') || `<div class="hint">${esc(t('host.tick.hint', { min: a.tickHz[0], max: a.tickHz[2], def: a.tickHz[1] }))}</div>`, 'h-hz')}
      ${row(esc(t('host.range')), `<label class="field short ${bad('range')}"><input id="h-range" type="number" min="${a.range[0]}" max="${a.range[2]}" step="10" value="${esc(f.range)}"><span class="unit">M</span></label><div class="btn2" id="h-advreset">${esc(t('host.adv.defaults'))}</div>`,
        err('range') || `<div class="hint">${esc(t('host.range.hint', { min: a.range[0], max: a.range[2], def: a.range[1] }))}</div>`, 'h-range')}
      </div></section>`;
  }
  function drawEnsure() {
    const f = st.hf;
    const avail = f.available || [];
    const there = [...avail, ...(f.categories || [])]; // `ensure [category]`: every resource in that folder
    $('#h-ensure').innerHTML = f.ensure.length
      ? f.ensure.map((r, i) => `<div class="res" data-i="${i}"><em>${i + 1}</em><span><b>${esc(r)}</b>${there.includes(r) ? '' : `<span class="missing">${esc(t('host.res.missing'))}</span>`}</span>
          <i data-mv="-1" title="${esc(t('host.res.up'))}">${ico('up')}</i><i data-mv="1" title="${esc(t('host.res.down'))}">${ico('down')}</i><i class="x" data-rm title="${esc(t('host.res.rm'))}">${ico('close')}</i></div>`).join('')
      : `<div class="none">${esc(t('host.res.none'))}</div>`;
    const rest = avail.filter((r) => !f.ensure.includes(r));
    $('#h-avail').innerHTML = `<small>${esc(t(avail.length ? 'host.res.avail' : 'host.res.empty'))}</small>${rest.map((r) => `<span data-add="${esc(r)}">${ico('plus')}${esc(r)}</span>`).join('')}
      <label class="field"><input id="h-addres" placeholder="${esc(t('host.res.add'))}" spellcheck="false"></label>`;
  }
  function syncConvars() {
    document.querySelectorAll('#h-convars .cv').forEach((row, i) => { st.hf.convars[i] = [row.querySelector('.k').value, row.querySelector('.v').value]; });
  }
  function drawConvars() {
    $('#h-convars').innerHTML = st.hf.convars.map(([k, v]) => `<div class="cv"><label class="field"><input class="k" value="${esc(k)}" placeholder="${esc(t('host.cv.key'))}" spellcheck="false"></label>
      <label class="field"><input class="v" value="${esc(v)}" placeholder="${esc(t('host.cv.value'))}" spellcheck="false"></label><i data-cvrm title="${esc(t('common.remove'))}">${ico('close')}</i></div>`).join('')
      + `<div class="cv-foot"><div class="btn2" id="h-addcv">${esc(t('host.cv.add'))}</div><div class="hint">${esc(t('host.cv.hint'))}</div></div>`;
  }
  function drawHostStatus() {
    if (st.view !== 'host') return;
    const h = st.info.hosting;
    const run = h && h.running;
    const srv = run && st.servers.find((s) => s.local && String(s.addr).endsWith(`:${h.port}`));
    const state = run ? ['on', t('host.st.running')] : h && h.exit ? ['bad', t('host.st.stopped')] : ['', t('host.st.stopped')];
    $('#host-status').innerHTML = `
      <div class="head"><i class="card-ico">${ico('server')}</i><div><small>${esc(t('host.st.yours'))}</small><div class="state ${state[0]}"><i></i>${esc(state[1])}</div></div></div>
      <div class="who">${run ? `<b>${esc(h.name)}</b> · ${esc(h.addr)}` : h && h.exit ? `${esc(h.name)} ${esc(h.exit)}.` : esc(t('host.st.off'))}</div>
      ${run ? `<div class="stats"><div><small>${esc(t('stat.players'))}</small><b>${srv && srv.ping != null ? `${srv.players}<em>/${srv.slots}</em>` : '–'}</b></div>
        <div><small>${esc(t('host.port'))}</small><b>${esc(h.port)}</b></div><div><small>${esc(t('host.st.uptime'))}</small><b>${fmtUp(h.uptime || 0)}</b></div></div>` : ''}
      <div class="body">
        ${run ? '' : `<p>${esc(t('host.st.how'))}</p>`}
        ${h && h.log && h.log.length ? `<h3>${esc(t('host.st.log'))}</h3><div class="log">${h.log.map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}
      </div>
      ${run ? `<div class="status-btns"><div class="btn2 primary" id="h-play">${ico('play')}<span>${esc(t('host.st.play'))}</span></div><div class="btn2 stop" id="h-stop">${esc(t('host.st.stop'))}</div></div>` : ''}`;
    const lg = document.querySelector('#host-status .log'); if (lg) lg.scrollTop = lg.scrollHeight;
    // The bar at the bottom: whether it runs, and the file its settings are saved in.
    const path = (st.hf && st.hf.path) || '', bar = $('#h-bar');
    if (bar) bar.innerHTML = `<i class="light ${run ? 'ok' : state[0]}"></i><div><b>${esc(state[1])}</b><small class="path" title="${esc(path)}">${esc(path)}</small></div>`;
  }
  // Reads the form into st.hf, checks it here (the host checks again), and marks what is wrong.
  function readHost() {
    const f = st.hf;
    syncConvars();
    f.name = $('#h-name').value; f.password = $('#h-password').value; f.port = $('#h-port').value; f.max = $('#h-max').value;
    if ($('#h-hz')) { f.tickHz = $('#h-hz').value; f.range = $('#h-range').value; }
    f.resources = $('#h-res').value; f.spawnParts = [0, 1, 2, 3].map((i) => $(`#h-sp${i}`).value.trim());
    const e = {};
    if (!f.name.trim()) e.name = t('host.err.name');
    const port = Number(f.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) e.port = t('host.err.port');
    const max = Number(f.max);
    if (!Number.isInteger(max) || max < 1 || max > 255) e.max = t('host.err.max');
    if (f.spawnParts.slice(0, 3).some((v) => v === '' || !Number.isFinite(Number(v))) || (f.spawnParts[3] !== '' && !Number.isFinite(Number(f.spawnParts[3])))) e.spawn = t('host.err.spawn');
    const a = f.advanced || { tickHz: [10, 20, 30], range: [50, 300, 1000] };
    const hz = Number(f.tickHz), range = Number(f.range);
    if (!Number.isInteger(hz) || hz < a.tickHz[0] || hz > a.tickHz[2]) e.tickHz = t('host.err.tick', { min: a.tickHz[0], max: a.tickHz[2] });
    if (!Number.isInteger(range) || range < a.range[0] || range > a.range[2]) e.range = t('host.err.range', { min: a.range[0], max: a.range[2] });
    const word = /^[A-Za-z0-9_.:-]+$/;
    const cv = f.convars.filter(([k, v]) => k.trim() || v.trim());
    const badk = cv.find(([k]) => !word.test(k.trim()));
    if (badk) e.convars = t('host.err.convar', { name: badk[0] });
    f.errors = e;
    return Object.keys(e).length === 0;
  }
  function saveHost(start) {
    if (!readHost()) { drawHost(); return; }
    const f = st.hf;
    const sp = f.spawnParts[3] === '' ? f.spawnParts.slice(0, 3) : f.spawnParts;
    send({ cmd: 'host_save', name: f.name.trim(), port: String(Number(f.port)), lan: !!f.lan, max: String(Number(f.max)), password: f.password,
      spawn: sp.join(','), resources: f.resources.trim(), ensure: f.ensure.join('\n'),
      convars: f.convars.filter(([k, v]) => k.trim() || v.trim()).map(([k, v]) => `${k.trim()}=${v}`).join('\n'),
      tickHz: String(Number(f.tickHz)), range: String(Number(f.range)), start: !!start });
    drawHost();
  }
  // The top bar's "group › page", with the page's icon: the menu's own (data-i18n, so another language redraws it).
  function drawCrumb(view) {
    const a = document.querySelector(`#nav a[data-view="${view}"]`);
    if (!a) return;
    let g = a.previousElementSibling;
    while (g && g.tagName !== 'SMALL') g = g.previousElementSibling;
    [['#crumb-group', g], ['#crumb-page', a.querySelector('span')]].forEach(([to, from]) => {
      $(to).dataset.i18n = from.dataset.i18n; $(to).textContent = t(from.dataset.i18n);
    });
    $('#crumb-ico').innerHTML = a.querySelector('.ico').outerHTML;
  }
  function showView(view) {
    if (mac && !['all', 'settings'].includes(view)) {
      window.vidino.notice({ kind: 'info', text: t('mac.windows') });
      return;
    }
    st.view = view;
    st.confirm = null;
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === view));
    drawCrumb(view);
    const set = view === 'settings', host = view === 'host', res = view === 'resources', news = view === 'news';
    const m = document.querySelector('main');
    m.classList.toggle('only-settings', set); m.classList.toggle('only-host', host); m.classList.toggle('only-res', res || news);
    $('#settings').hidden = !set; $('#hostpage').hidden = !host; $('#resources').hidden = !res; $('#news').hidden = !news;
    if (!set && st.micOn) micTest(false);
    if (st.hubOpen) closeHub();
    if (st.resList) closeServerResources();
    drawNewsBadge(); drawNewsBar();
    // The News tab: what was not read yet shows as new while it is open, and counts as read from now on.
    if (news) { st.newsFresh = new Set(unread().map((i) => i.id)); markRead([...st.newsFresh]); drawNews(); send({ cmd: 'news', force: false }); return; }
    if (res) { drawResources(); send({ cmd: 'hub', force: false }); return; }
    if (set && !mac) { send({ cmd: 'audio_devices' }); askVersions(); st.verPick = null; if (st.verConfirm && st.verConfirm.from === 'settings') st.verConfirm = null; }
    if (set) drawSettings(); else if (host) openHost();
    else { $('#title').textContent = t('nav.servers'); drawList(); }
  }

  // ---- news (launcher/news.json, cli/src/news.rs) ----
  // The items read: their ids, in the window's storage (the newest 200).
  let newsSeen = [];
  try { newsSeen = JSON.parse(localStorage.getItem('vidino.news.seen') || '[]'); } catch (_) { /* no storage */ }
  if (!Array.isArray(newsSeen)) newsSeen = [];
  const saveSeen = () => {
    newsSeen = newsSeen.slice(-200);
    try { localStorage.setItem('vidino.news.seen', JSON.stringify(newsSeen)); } catch (_) { /* no storage */ }
  };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  // The items still current: one whose `until` has passed is not shown.
  const newsItems = () => { const n = st.news; if (!n || n.off) return []; const d = today(); return (n.items || []).filter((i) => !i.until || i.until >= d); };
  const unread = () => newsItems().filter((i) => !newsSeen.includes(i.id));
  // A text in the window's language: its own, else the same language from another country (pt for pt-BR), else
  // English, else the first there is.
  const inLang = (m) => {
    if (!m) return '';
    const c = I18N.code.toLowerCase(), base = c.split('-')[0], k = Object.keys(m);
    const own = k.find((x) => x.toLowerCase() === c) ?? k.find((x) => x.toLowerCase().split('-')[0] === base);
    return m[own] ?? m.en ?? m[k[0]] ?? '';
  };
  const newsDate = (d) => { try { return new Date(`${d}T12:00:00`).toLocaleDateString(I18N.code, { day: 'numeric', month: 'long', year: 'numeric' }); } catch (_) { return d; } };
  const markRead = (ids) => {
    let changed = false;
    ids.forEach((id) => { if (!newsSeen.includes(id)) { newsSeen.push(id); changed = true; } });
    if (changed) saveSeen();
    drawNewsBadge(); drawNewsBar();
  };
  // The tab, with how many are not read yet (hidden when news = off).
  function drawNewsBadge() {
    const a = document.querySelector('#nav a[data-view="news"]'), b = $('#news-badge');
    if (!a || !b) return;
    a.hidden = !!(st.news && st.news.off);
    const n = unread().length;
    b.hidden = !n || st.view === 'news';
    b.textContent = n > 9 ? '9+' : String(n);
  }
  // A pinned item not read yet, above the server list, until it is read or closed.
  function drawNewsBar() {
    const bar = $('#newsbar'); if (!bar) return;
    const i = unread().find((x) => x.pinned);
    bar.hidden = !i;
    if (!i) { bar.innerHTML = ''; return; }
    bar.className = `newsbar k-${i.kind}`;
    bar.innerHTML = `<span class="tag nk-${esc(i.kind)}">${esc(t(`news.kind.${i.kind}`))}</span><b>${esc(inLang(i.title))}</b>
      <span class="sub">${esc(inLang(i.text).split('\n')[0])}</span>
      <a id="newsbar-open">${esc(t('news.bar.open'))}${ico('right')}</a><i id="newsbar-close" data-newsid="${esc(i.id)}" title="${esc(t('news.bar.close'))}">${ico('close')}</i>`;
  }
  function drawNews() {
    const n = st.news, items = newsItems();
    const err = n && n.error ? `<div class="hub-err">${th('news.err', { error: errorText(n.error) })}${items.length ? ` ${esc(t('news.err.last'))}` : ''}</div>` : '';
    const story = (i) => {
      const fresh = st.newsFresh.has(i.id), text = inLang(i.text);
      const icons = { release: 'down-to', event: 'star', maintenance: 'gear' };
      return `<article class="card news-card k-${esc(i.kind)}${fresh ? ' fresh' : ''}"><i class="card-ico">${ico(icons[i.kind] || 'news')}</i><div>
        <div class="news-head"><span class="tag nk-${esc(i.kind)}">${esc(t(`news.kind.${i.kind}`))}</span>${fresh ? `<span class="tag nk-new">${esc(t('news.new'))}</span>` : ''}<time>${esc(newsDate(i.date))}</time></div>
        <h3>${esc(inLang(i.title))}</h3>
        ${text ? `<p>${esc(text).replace(/\n/g, '<br>')}</p>` : ''}
        ${i.link ? `<a class="news-more" data-newsopen="${esc(i.id)}">${esc(t('news.more'))}${ico('out')}</a>` : ''}
      </div></article>`;
    };
    const body = !n || !n.tried ? (n && n.error ? '' : `<div class="empty">${nothing(esc(t('news.loading')))}</div>`)
      : items.length ? items.map(story).join('') : `<div class="empty">${nothing(esc(t('news.none')), esc(t('news.none.sub')))}</div>`;
    $('#news').innerHTML = hero('news', t('eyebrow.news'), t('nav.news'), esc(t('news.lead')),
      `<div class="hero-row"><div class="btn2" id="news-refresh"><i class="spin">${ico('refresh')}</i><span>${esc(t('common.refresh'))}</span></div></div>`)
      + `<div class="news-list">${err}${body}</div>`;
  }

  // ---- resources (resources.vimp.app) ----
  // The label is t('hub.kind.<id>').
  const HUB_KINDS = ['all', 'official', 'server', 'personal', 'installed'];
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  function drawResources() {
    const k = st.hubKind || 'all';
    $('#resources').innerHTML = hero('resources', t('eyebrow.resources'), t('nav.resources'), t('hub.lead'))
      + `<div class="hub-bar">
        <label class="field">${ico('search')}<input id="hub-q" placeholder="${esc(t('hub.search'))}" spellcheck="false" value="${esc(st.hubQ || '')}"></label>
        <div class="filters">${HUB_KINDS.map((id) => `<span data-hubkind="${id}" class="${k === id ? 'on' : ''}">${esc(t(`hub.kind.${id}`))}</span>`).join('')}</div>
        <div class="btn2" id="hub-refresh"><i class="spin">${ico('refresh')}</i><span>${esc(t('common.refresh'))}</span></div>
        <div class="btn2 primary" id="hub-site" title="${esc(t('hub.publish.title'))}">${ico('out')}<span>${esc(t('hub.publish'))}</span></div>
      </div>
      <div class="hub-grid" id="hub-grid"></div>
      <div class="hub-where" id="hub-where"></div>`;
    $('#hub-q').addEventListener('input', (e) => { st.hubQ = e.target.value; drawHubGrid(); });
    drawHubGrid();
  }
  function hubButton(r) {
    const job = st.hubJob && st.hubJob.name === r.name;
    if (job) return `<div class="btn2 busy"><i class="spin">${ico('refresh')}</i><span>${esc(said(st.hubJob) || t('hub.working'))}</span></div>`;
    const busy = st.hub && st.hub.busy ? ' busy' : '';
    if (r.own) return `<div class="btn2 busy" title="${th('hub.own.title', { name: r.name })}">${esc(t('hub.own'))}</div>`;
    if (r.minVimp && cmpVer(r.minVimp, (st.hub || {}).current) > 0) return `<div class="btn2 busy">${th('hub.needs', { version: r.minVimp })}</div>`;
    if (r.installed && cmpVer(r.installed, r.version) === 0) return `<div class="btn2 ok-btn busy">${ico('check')}<span>${esc(t('hub.installed'))}</span></div><div class="btn2 sm ghost${busy}" data-hubrm="${esc(r.name)}" title="${esc(t('hub.remove.title'))}">${esc(t('common.remove'))}</div>`;
    if (r.installed) return `<div class="btn2 install${busy}" data-hubin="${esc(r.name)}">${th('hub.update', { version: r.version })}</div><div class="btn2 sm ghost${busy}" data-hubrm="${esc(r.name)}">${esc(t('common.remove'))}</div>`;
    return `<div class="btn2 install${busy}" data-hubin="${esc(r.name)}">${esc(t('hub.install'))}</div>`;
  }
  // A picture on the hub: `path` is one the host checked (hub::picture_path), `base` the hub it came from.
  const hubPic = (path) => (path && st.hub && st.hub.base ? st.hub.base + path : '');
  // The resource's initials, under its cover (and in its place when it has none or it does not load).
  const initials = (r) => (r.title || r.name).replace(/^VI:?MP\s+/i, '').split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const hubCover = (r) => `<div class="hub-cover ${r.official ? 'official' : r.personal ? 'personal' : 'server'}"><span>${esc(initials(r))}</span>${r.cover
    ? `<img src="${esc(hubPic(r.cover))}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>`;

  // A resource's window: its pictures, what it is, its README (in the launcher's language when it has one) and
  // the same Install button as its card. st.hubOpen is its name; st.hubInfo[name] what the hub said of it.
  function openHub(name) {
    st.hubOpen = name; st.hubShot = 0;
    st.hubInfo = st.hubInfo || {};
    if (!st.hubInfo[name] || st.hubInfo[name].error) { st.hubInfo[name] = { loading: true }; send({ cmd: 'hub_info', name }); }
    $('#hubbox').hidden = false;
    drawHubBox();
  }
  function closeHub() { st.hubOpen = null; $('#hubbox').hidden = true; $('#hubbox').innerHTML = ''; }
  function drawHubBox() {
    const box = $('#hubbox');
    const r = st.hubOpen && st.hub && st.hub.resources.find((x) => x.name === st.hubOpen);
    if (!r) { if (st.hubOpen) closeHub(); return; }
    const info = (st.hubInfo || {})[r.name] || {};
    const pics = [r.cover || info.cover, ...(info.screenshots || [])].filter(Boolean).map(hubPic);
    const at = Math.min(st.hubShot || 0, Math.max(0, pics.length - 1));
    const readme = info.loading ? `<div class="hub-readme muted">${esc(t('hub.info.loading'))}</div>`
      : info.error ? `<div class="hub-readme muted">${th('hub.info.err', { error: errorText(info.error) })}</div>`
      : info.readme ? `<div class="hub-readme">${mdLite(pickLanguage(info.readme))}</div>` : '';
    box.innerHTML = `<div class="modal-card hub-modal" role="dialog" aria-label="${esc(r.title)}">
      <div class="hub-x" data-hubclose title="${esc(t('common.close'))}">${ico('close')}</div>
      ${pics.length ? `<div class="hub-gallery"><div class="hub-shot"><img src="${esc(pics[at])}" alt="${esc(r.title)}"></div>
        ${pics.length > 1 ? `<div class="hub-thumbs">${pics.map((p, i) => `<div class="${i === at ? 'on' : ''}" data-hubshot="${i}"><img src="${esc(p)}" alt="" loading="lazy"></div>`).join('')}</div>` : ''}</div>`
        : hubCover(r)}
      <div class="hub-tags"><span class="tag ${r.personal ? 'personal' : 'server'}">${esc(t(r.personal ? 'tag.personal' : 'tag.server'))}</span>${r.official ? `<span class="tag official">${esc(t('tag.official'))}</span>` : ''}${r.ensured ? `<span class="tag" title="${esc(t('tag.ensured.title'))}">${esc(t('tag.ensured'))}</span>` : ''}</div>
      <h3>${esc(r.title)}</h3>
      <p>${esc(r.summary)}</p>
      <div class="hub-meta"><span>v${esc(r.version)}</span><span>${kb(r.size)}</span><span>${esc(tn('hub.downloads', r.downloads))}</span>${r.dependencies.length ? `<span title="${esc(t('hub.deps.title'))}">${th('hub.deps', { list: r.dependencies.join(', ') })}</span>` : ''}</div>
      <div class="hub-act">${hubButton(r)}<a class="hub-page" data-hubpage="${esc(r.name)}" title="${esc(t('hub.page.title'))}">${esc(t('hub.page'))}${ico('out')}</a></div>
      ${readme}
    </div>`;
  }
  // A README written in several languages ("## English", "## Español"...): the launcher's own, else English, else all.
  const LANG_HEADINGS = { en: 'english', es: 'español', 'pt-BR': 'português', fr: 'français', de: 'deutsch' };
  function pickLanguage(md) {
    const parts = md.split(/\n(?=## )/);
    const head = (p) => (p.match(/^## (.+)/) || [])[1]?.trim().toLowerCase() || '';
    const known = Object.values(LANG_HEADINGS);
    if (parts.filter((p) => known.includes(head(p))).length < 2) return md;
    const want = LANG_HEADINGS[document.documentElement.lang] || 'english';
    const pick = parts.find((p) => head(p) === want) || parts.find((p) => head(p) === 'english');
    // The title and what comes after the languages (License...) stay; the line of language links goes.
    const rest = parts.filter((p) => !known.includes(head(p)) && /^## /.test(p));
    return [pick.replace(/^## .+\n/, ''), ...rest].join('\n');
  }
  // Markdown, the little a README needs: headings, lists, code, quotes, tables, **bold**, *italics*, `code`, links
  // (their text: the launcher opens no address from a README). Everything is escaped first; pictures are left out.
  function mdLite(md) {
    const inline = (x) => esc(x)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<u title="$2">$1</u>');
    const out = []; let list = null, para = [], code = null, table = null;
    const flush = () => {
      if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = []; }
      if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; }
      if (table) { out.push(`<table>${table.map((row, i) => `<tr>${row.map((c) => `<${i ? 'td' : 'th'}>${inline(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`); table = null; }
    };
    for (const line of md.replace(/\r/g, '').split('\n')) {
      if (code !== null) { if (/^```/.test(line)) { out.push(`<pre>${esc(code.join('\n'))}</pre>`); code = null; } else code.push(line); continue; }
      if (/^```/.test(line)) { flush(); code = []; continue; }
      let m;
      if ((m = line.match(/^(#{1,6})\s+(.*)/))) { flush(); out.push(`<h${Math.min(6, m[1].length + 3)}>${inline(m[2])}</h${Math.min(6, m[1].length + 3)}>`); continue; }
      if ((m = line.match(/^\s*([-*]|\d+\.)\s+(.*)/))) {
        const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
        if (para.length || (list && list.tag !== tag) || table) flush();
        list = list || { tag, items: [] }; list.items.push(m[2]); continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line)) {
        if (para.length || list) flush();
        const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
        (table = table || []).push(cells); continue;
      }
      if ((m = line.match(/^>\s?(.*)/))) { flush(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
      if (!line.trim()) { flush(); continue; }
      if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1] += ` ${line.trim()}`; continue; }
      if (list || table) flush();
      para.push(line.trim());
    }
    if (code !== null) out.push(`<pre>${esc(code.join('\n'))}</pre>`);
    flush();
    return out.join('');
  }

  // Every resource a server has, in a window of its own: the side panel shows five.
  function openServerResources(list, name) {
    st.resList = { list, name, q: '' };
    $('#resbox').hidden = false;
    drawServerResources();
    setTimeout(() => { const i = $('#res-q'); if (i) i.focus(); }, 0);
  }
  function drawServerResources(keepInput) {
    const box = $('#resbox'); const d = st.resList; if (!d) return;
    const q = d.q.trim().toLowerCase();
    const shown = d.list.filter((r) => !q || r.toLowerCase().includes(q));
    const body = shown.length ? shown.map((r) => `<span>${esc(r)}</span>`).join('') : `<em>${esc(t('empty.nomatch'))}</em>`;
    if (keepInput && $('#res-list')) { $('#res-list').innerHTML = body; $('#res-count').textContent = d.q ? `${shown.length} / ${d.list.length}` : String(d.list.length); return; }
    box.innerHTML = `<div class="modal-card res-modal" role="dialog">
      <div class="hub-x" data-resclose title="${esc(t('common.close'))}">${ico('close')}</div>
      <div class="modal-head"><i class="card-ico">${ico('box')}</i><div><h3>${esc(t('detail.resources'))} <em id="res-count">${d.list.length}</em></h3>
      <p>${esc(d.name)}</p></div></div>
      ${d.list.length > 12 ? `<label class="field">${ico('search')}<input id="res-q" placeholder="${esc(t('res.search'))}" spellcheck="false"></label>` : ''}
      <div class="resources res-all" id="res-list">${body}</div>
    </div>`;
    const i = $('#res-q'); if (i) i.addEventListener('input', (e) => { d.q = e.target.value; drawServerResources(true); });
  }
  function closeServerResources() { st.resList = null; $('#resbox').hidden = true; $('#resbox').innerHTML = ''; }
  // The first five of a server's resources, and "+N" that opens them all.
  const fiveResources = (res) => `<div class="resources">${res.slice(0, 5).map((r) => `<span>${esc(r)}</span>`).join('')}${res.length > 5
    ? `<span class="more" data-resall title="${esc(t('res.all'))}">+${res.length - 5}</span>` : ''}</div>`;

  function drawHubGrid() {
    const grid = $('#hub-grid'); if (!grid) return;
    const d = st.hub;
    const where = $('#hub-where');
    if (!d || !d.tried) { grid.innerHTML = `<div class="empty">${nothing(esc(t('hub.loading')))}</div>`; where.textContent = ''; return; }
    const k = st.hubKind || 'all', q = (st.hubQ || '').trim().toLowerCase();
    const keep = { all: () => true, official: (r) => r.official, server: (r) => !r.personal, personal: (r) => r.personal, installed: (r) => !!r.installed }[k];
    const rows = d.resources.filter(keep).filter((r) => !q || [r.name, r.title, r.summary, ...r.tags].join(' ').toLowerCase().includes(q));
    const err = d.error ? `<div class="hub-err">${th('hub.err', { error: errorText(d.error) })}${d.resources.length ? ` ${esc(t('hub.err.last'))}` : ''}</div>` : '';
    grid.innerHTML = err + (rows.length ? rows.map((r) => `<div class="hub-card" data-hubopen="${esc(r.name)}" title="${esc(t('hub.more'))}">
        ${hubCover(r)}
        <div class="hub-body">
        <div class="hub-tags"><span class="tag ${r.personal ? 'personal' : 'server'}">${esc(t(r.personal ? 'tag.personal' : 'tag.server'))}</span>${r.official ? `<span class="tag official">${esc(t('tag.official'))}</span>` : ''}${r.ensured ? `<span class="tag" title="${esc(t('tag.ensured.title'))}">${esc(t('tag.ensured'))}</span>` : ''}</div>
        <h3>${esc(r.title)}</h3>
        <p>${esc(r.summary)}</p>
        <div class="hub-meta"><span>v${esc(r.version)}</span><span>${kb(r.size)}</span><span>${esc(tn('hub.downloads', r.downloads))}</span>${r.dependencies.length ? `<span title="${esc(t('hub.deps.title'))}">${th('hub.deps', { list: r.dependencies.join(', ') })}</span>` : ''}</div>
        <div class="hub-act">${hubButton(r)}<a class="hub-page" data-hubpage="${esc(r.name)}" title="${esc(t('hub.page.title'))}">${esc(t('hub.page'))}${ico('out')}</a></div>
        </div>
      </div>`).join('') : `<div class="empty">${nothing(esc(t(d.resources.length ? 'empty.nomatch' : 'hub.none')), d.resources.length ? esc(t('hub.nomatch.sub')) : '')}</div>`);
    where.innerHTML = th('hub.where', { server: d.resdir, personal: d.personal });
  }

  // ---- profiles ----
  function drawProfiles() {
    const cur = st.info.profile;
    $('#profiles').innerHTML = (st.info.profiles || [cur]).map((p) => `<div class="who-row ${p === cur ? 'on' : ''}" data-profile="${esc(p)}">
      <div class="av">${esc(p.charAt(0).toUpperCase())}</div><b>${esc(p)}</b>${p === cur ? '' : `<span class="x" data-remove>${ico('close')}</span>`}</div>`).join('')
      + `<label class="field"><input id="new-profile" placeholder="${esc(t('profile.new'))}" spellcheck="false" maxlength="24"></label>`;
  }

  // ---- quick setup (first run) ----
  // What Connect needs, one step at a time, each ticked off when the host finds it: the game folder (the host
  // tells which build, or "port", it is by itself: no question about it), the game and a name. It opens by itself
  // on the first run and from Settings. The labels are t('su.step<n>'); Settings > Build still picks one by hand.
  const SETUP_STEPS = [2, 3, 4, 5];
  // Whether step i is done: what the host's last check says.
  const suOk = (i) => {
    const c = st.setup.check || {};
    if (i === 3) return [0, 1, 2].every(suOk);
    return !!(c[['layer', 'game', 'name'][i]] || {}).ok;
  };
  const suReach = (i) => i <= st.setup.step || [...Array(i).keys()].every(suOk);
  const suCanNext = () => !st.setup.pending && suOk(st.setup.step);
  function openSetup(manual) {
    const v = st.info.settings || {};
    if (st.micOn) micTest(false);
    st.setupSeen = true;
    st.setup = { step: 0, manual: !!manual, larp: v.larp || '', game: v.game || '', name: v.name || st.info.profile || '',
      check: null, seq: 0, pending: false, found: null };
    send({ cmd: 'setup_scan' });
    setupCheck();
    drawSetup();
  }
  const closeSetup = () => { clearTimeout(st.setupT); st.setup = null; drawSetup(); };
  // The host checks everything the setup has; an answer to an older question (typed over since) is dropped.
  const setupCheck = () => {
    const s = st.setup; if (!s) return;
    clearTimeout(st.setupT);
    s.seq += 1; s.pending = true;
    send({ cmd: 'setup_check', seq: s.seq, larp: s.larp, game: s.game, runtime: '', name: s.name });
  };
  const setupCheckSoon = () => { st.setup.pending = true; drawSetupLive(); clearTimeout(st.setupT); st.setupT = setTimeout(setupCheck, 250); };

  function suRail() {
    const s = st.setup, c = s.check || {};
    const L = c.layer || {}, G = c.game || {}, N = c.name || {};
    const sub = [
      L.ok ? t('su.found.build', { build: L.build || L.label }) : '',
      G.ok ? (G.auto ? t('su.found.auto') : String(G.path).split('\\').pop()) : '', N.ok ? N.value : '', '',
    ];
    return SETUP_STEPS.map((n, i) => {
      const label = esc(t(`su.step${n}`));
      const ok = suOk(i), cur = i === s.step;
      return `<div class="su-step ${ok ? 'ok' : ''} ${cur ? 'cur' : ''} ${!cur && suReach(i) ? 'go' : ''}" data-su-step="${i}">
        <span class="n">${ok ? ico('check') : i + 1}</span><div><b>${label}</b>${sub[i] ? `<em title="${esc(sub[i])}">${esc(sub[i])}</em>` : ''}</div></div>`;
    }).join('');
  }
  // The line under a field: ✓ found, ✕ what is wrong, or checking.
  function suStatus(key, empty) {
    const s = st.setup, c = (s.check || {})[key];
    if (empty) return `<div class="su-status"><i class="ic">·</i><div>${empty}</div></div>`;
    if (s.pending || !c) return `<div class="su-status wait"><i class="ic">…</i><div>${esc(t('su.checking'))}</div></div>`;
    const more = key === 'layer' && c.ok ? `<small>${th('su.mods', { path: c.mods })}</small>` : '';
    const kind = c.ok ? (c.warn ? 'warn' : 'ok') : 'bad';
    return `<div class="su-status ${kind}"><i class="ic">${{ ok: ico('check'), warn: '!', bad: ico('close') }[kind]}</i><div>${esc(said(c))}${more}</div></div>`;
  }
  const suLive = () => {
    const s = st.setup;
    if (s.step === 0) return suStatus('layer', s.larp.trim() ? '' : esc(t('su.folder.empty')));
    return s.step === 1 ? suStatus('game') : s.step === 2 ? suStatus('name') : '';
  };
  const suField = (k, ph, browse, more = '') => `<div class="su-field"><label class="field"><input id="su-${k}" value="${esc(st.setup[k])}" placeholder="${esc(ph)}" spellcheck="false" ${more}></label>${browse ? `<div class="btn2" data-su-browse="${k}">${esc(t('common.browse'))}</div>` : ''}</div>`;
  // The builds the host found on this PC, each with its name ("DinoLauncher · My games") and a button to use it.
  const suFound = () => {
    const f = st.setup.found;
    if (f == null) return `<h3>${esc(t('su.scan'))}</h3>`;
    return f.length ? `<h3>${esc(t('su.scan.found'))}</h3>${f.map((x, i) => `<div class="su-hit"><i class="card-ico">${ico('pad')}</i><div><b>${esc(x.label)}</b><small>${esc(x.root)}</small></div><div class="btn2" data-su-use="${i}">${esc(t('su.scan.use'))}</div></div>`).join('')}` : '';
  };
  function suBody() {
    const s = st.setup, c = s.check || {};
    const head = (q, lead) => `<div class="eyebrow">${esc(t('su.kicker', { n: s.step + 1, of: SETUP_STEPS.length }))}</div><h2 class="su-q">${q}</h2><p class="su-lead">${lead}</p>`;
    if (s.step === 0) {
      // The builds found on this PC first (one click), then the folder by hand.
      return `${head(esc(t('su.q2.any')), t('su.folder.unsure'))}
        <div class="su-found" id="su-found">${suFound()}</div>
        ${suField('larp', 'C:\\Games\\larp', true)}<div id="su-live">${suLive()}</div>`;
    }
    if (s.step === 1) return `${head(esc(t('su.q3')), t('su.q3.lead'))}
      ${suField('game', (c.game || {}).auto ? t('su.game.auto') : 'D:\\GTA VI\\game_scarlett_master.exe', true)}<div id="su-live">${suLive()}</div>`;
    if (s.step === 2) return `${head(esc(t('su.q4')), esc(t('su.q4.about')))}
      ${suField('name', t('su.name'), false, 'maxlength="24"')}<div id="su-live">${suLive()}</div>`;
    const L = c.layer || {}, G = c.game || {}, C = c.client || {}, N = c.name || {};
    const line = (ok, label, val, small, go) => `<div class="line"><i class="ic ${ok ? 'ok' : 'bad'}">${ico(ok ? 'check' : 'close')}</i><b>${esc(label)}</b>
      <span>${esc(val)}${small ? `<small>${esc(small)}</small>` : ''}</span>${go == null ? '<i></i>' : `<a data-su-step="${go}">${esc(t('su.change'))}</a>`}</div>`;
    const all = suOk(3) && C.ok;
    return `${head(esc(t(all ? 'su.q5' : 'su.q5.not')), esc(t(all ? 'su.q5.lead' : 'su.q5.not.lead')))}
      <div class="su-summary">
        ${line(L.ok, t('su.step1'), L.ok ? L.build || L.label : t('su.sum.notpicked'), L.ok ? t('su.sum.infolder') : '', 0)}
        ${line(L.ok, t('su.step2'), L.ok ? L.root : said(L) || t('su.sum.notpicked'), '', 0)}
        ${line(G.ok, t('su.step3'), G.ok ? G.path : said(G) || t('su.sum.notfound'), G.ok && G.auto ? t('su.found.auto') : '', 1)}
        ${line(C.ok, t('su.sum.client'), said(C) || t('su.sum.client.first'), '', null)}
        ${line(N.ok, t('su.step4'), N.ok ? N.value : said(N) || t('su.sum.notset'), '', 2)}
      </div>
      <p class="su-note">${esc(t('su.sum.later'))}</p>`;
  }
  const suActions = () => `<a class="skip" id="su-skip" title="${esc(t(st.setup.manual ? 'su.close.title' : 'su.skip.title'))}">${esc(t(st.setup.manual ? 'su.close' : 'su.skip'))}</a>
    ${st.setup.step ? `<div class="btn2 ghost" id="su-back">${esc(t('common.back'))}</div>` : ''}
    <div class="connect ${suCanNext() ? '' : 'no'}" id="su-next"><span>${esc(t(st.setup.step === SETUP_STEPS.length - 1 ? 'common.save' : 'su.next'))}</span><small>${esc(t('key.enter'))}</small></div>`;
  function drawSetup() {
    const el = $('#setup'), s = st.setup;
    document.body.classList.toggle('in-setup', !!s);
    if (!s) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = `<div class="su-card">
      <aside class="su-rail"><div class="su-brand"><small>${esc(t('set.setup'))}</small><b>${esc(t('su.brand'))}</b></div>
        <div class="su-steps" id="su-steps">${suRail()}</div>
        <div class="su-art" aria-hidden="true"></div>
        <div class="su-foot">${esc(t('su.foot'))}</div></aside>
      <section class="su-body" id="su-body">${suBody()}</section>
      <div class="su-actions" id="su-actions">${suActions()}</div></div>`;
    const inp = el.querySelector('.su-field input');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
  // After a check, or while typing: the ticks, the line under the field and Next, not the field itself.
  function drawSetupLive() {
    const s = st.setup; if (!s) return;
    $('#su-steps').innerHTML = suRail();
    $('#su-actions').innerHTML = suActions();
    if (s.step === 3) { $('#su-body').innerHTML = suBody(); return; }
    $('#su-live').innerHTML = suLive();
    const fl = $('#su-found'); if (fl) fl.innerHTML = suFound();
    const g = $('#su-game'); if (g) g.placeholder = ((s.check || {}).game || {}).auto ? t('su.game.auto') : 'D:\\GTA VI\\game_scarlett_master.exe';
  }
  const suGo = (i) => { const s = st.setup; if (i !== s.step && suReach(i)) { s.step = i; drawSetup(); } };
  function suNext() {
    const s = st.setup;
    if (!suCanNext()) return;
    if (s.step === SETUP_STEPS.length - 1) return suSave();
    s.step += 1;
    drawSetup();
  }
  function suSave() {
    const s = st.setup, c = s.check;
    send({ cmd: 'settings', larp: c.layer.root, game: s.game.trim(), runtime: '', name: c.name.value, setup: 'done' });
    closeSetup();
    showView('all');
  }
  function setupClick(tg) {
    const s = st.setup;
    const step = tg.closest('[data-su-step]'); if (step) return suGo(Number(step.dataset.suStep));
    const use = tg.closest('[data-su-use]');
    if (use) { s.larp = s.found[Number(use.dataset.suUse)].root; setupCheck(); return drawSetup(); }
    const br = tg.closest('[data-su-browse]'); if (br) return send({ cmd: 'browse', what: br.dataset.suBrowse, runtime: '' });
    if (tg.closest('#su-back')) { s.step = Math.max(0, s.step - 1); return drawSetup(); }
    if (tg.closest('#su-next')) return suNext();
    if (tg.closest('#su-skip')) { if (!s.manual) send({ cmd: 'setup_done' }); return closeSetup(); }
  }

  function drawFooter() {
    const i = st.info;
    $('#profile').textContent = i.profile || t('profile.player');
    $('#av').textContent = (i.profile || '?').trim().charAt(0).toUpperCase();
    // The foot of the side menu. A card says how this PC is: the game that runs, the build, the client in a word
    // (the long lines in its tooltip) and the updates; under it, the links and the fan notice. The version is the
    // chip beside the launcher's name.
    const chip = $('#ver-chip');
    const foot = (links) => `<div class="foot"><span class="links">${links}</span><span class="end">${esc(t('foot.fan'))}</span></div>`;
    if (mac) {
      chip.innerHTML = `<span>v${esc(i.macVersion || '…')}</span>`;
      $('#footer').innerHTML = `<div class="status"><div class="status-game"><i class="card-ico">${ico('pad')}</i><div><b>${esc(t('mac.preview'))}</b><small>VI-DINO v${esc(i.macVersion || '…')}</small></div></div></div>
        ${foot('<a data-open="releases">GitHub Releases</a>')}`;
      return;
    }
    const cur = (st.update || {}).current;
    chip.innerHTML = cur ? `<a class="ver" data-veropen title="${esc(t('ver.label'))}">v${esc(cur)}</a>` : '';
    // "DinoLauncher · My games": the build, and its folder on a line of its own (none when both have the same name).
    const [build, ...more] = String(i.game || '').split(' · ');
    const ok = !!i.game && !['changed', 'absent'].includes(clientWorst(i));
    $('#footer').innerHTML = `<div class="status">
        <div class="status-head"><span>${esc(t('status.title'))}</span><b class="${ok ? 'ok' : 'bad'}"><i class="p"></i>${esc(t(ok ? 'status.ok' : 'status.bad'))}</b></div>
        ${sessionFooter()}
        <div class="status-game ${i.game ? '' : 'bad'}" title="${esc(i.game ? `${t('foot.game.title')}: ${i.game}` : t('foot.nogame.title'))}"><i class="card-ico">${ico('pad')}</i><div>${i.game ? `${th('foot.game.short', { game: build })}${more.length ? `<small>${esc(more.join(' · '))}</small>` : ''}`
          : `<span>${t('foot.nogame', { setup: `<a class="upd" id="f-setup">${esc(t('foot.nogame.link'))}</a>` })}</span>`}</div></div>
        ${clientFooter(i)}
        ${updFooter()}
      </div>
      ${foot(LINKS.map(([k, label, addr]) => `<a data-open="${k}" title="${addr}">${label}</a>`).join(''))}`;
  }

  // The client (vidino.asi, ViceHook and its loader) in one word, the worst of them: ready, installs or updates on
  // Connect, or a problem in red. The host's long English lines are the tooltip. An older host sends no
  // clientParts: its lines then show as before.
  const CLIENT_ORDER = ['ready', 'other', 'missing', 'changed', 'absent'];
  const clientWorst = (i) => (Array.isArray(i.clientParts) ? i.clientParts : []).reduce((w, p) => (CLIENT_ORDER.indexOf(p.state) > CLIENT_ORDER.indexOf(w) ? p.state : w), 'ready');
  function clientFooter(i) {
    const parts = Array.isArray(i.clientParts) ? i.clientParts : null;
    if (!parts || !parts.length) {
      return `${i.client ? `<span class="client">${th('foot.client', { client: i.client })}</span>` : ''}${i.vicehook ? `<span class="client${/^missing:/.test(i.vicehook) ? ' bad' : ''}">ViceHook <b>${esc(i.vicehook)}</b></span>` : ''}`;
    }
    const worst = clientWorst(i);
    const tip = [i.client, i.vicehook && `ViceHook ${i.vicehook}`].filter(Boolean).join('\n');
    const bad = worst === 'changed' || worst === 'absent';
    return `<span class="client${bad ? ' bad' : ''}" title="${esc(tip)}">${t(`foot.client.${CLIENT_ORDER.includes(worst) ? worst : 'other'}`)}</span>`;
  }

  // ---- updates ----
  const pct = (p) => `${Math.round((p || 0) * 100)}%`;
  function updNote() {
    const u = st.update; if (!u) return '';
    // upd.<status>: {cur} is upd.you, {latest} the new version.
    const v = { current: u.current, latest: u.latest, progress: pct(u.progress), error: u.error ? errorText(u.error) : t('upd.noanswer') };
    const cur = t('upd.you', v);
    const k = u.status === 'current' && u.pin ? 'current.pin' : u.status;
    return ['checking', 'current', 'current.pin', 'available', 'pinned', 'downloading', 'installing', 'restarting', 'updated', 'error', 'off', 'dev'].includes(k)
      ? t(`upd.${k}`, { ...v, cur }) : cur;
  }
  function updateHealthNote() {
    const u = st.update;
    if (!u?.checkHealth || u.status === 'dev') return '';
    const { lastSuccessMs, failedSinceMs } = u.checkHealth;
    const date = (ms) => !Number.isSafeInteger(ms) || ms <= 0 || ms > 8640000000000000 ? ''
      : new Date(ms).toLocaleString(I18N.code, { dateStyle: 'medium', timeStyle: 'short' });
    const channel = t(u.channel === 'beta' ? 'ver.staging' : 'ver.stable');
    const last = date(lastSuccessMs), failed = date(failedSinceMs);
    const success = last ? t('set.version.last_check', { channel, date: last }) : t('set.version.no_check', { channel });
    return failed ? `${success} · ${t('set.version.failed_since', { date: failed })}` : success;
  }
  function updFooter() {
    const u = st.update; if (!u) return '';
    const v = { version: u.latest, progress: pct(u.progress) };
    const link = u.status === 'available' ? `<a class="upd new" id="upd-install">${th('hub.update', v)}</a>`
      : u.status === 'pinned' ? `<span class="upd-pin">${th('updf.out', v)}</span> <a class="upd new" id="upd-resume" title="${esc(t('updf.resume.title'))}">${esc(t('updf.resume'))}</a>`
      : u.pin && u.status === 'current' ? `<a class="upd" id="upd-resume" title="${esc(t('updf.resume.title'))}">${esc(t('updf.resume'))}</a>`
      : u.status === 'downloading' ? `<a class="upd">${th('updf.downloading', v)}</a>`
      : u.status === 'updated' ? `<a class="upd new" id="upd-restart">${th('updf.restart', v)}</a>`
      : u.status === 'installing' || u.status === 'restarting' ? `<a class="upd">${esc(t(u.status === 'installing' ? 'updf.installing' : 'upd.restarting'))}</a>`
      : u.status === 'checking' ? `<a class="upd">${esc(t('updf.checking'))}</a>` : u.status === 'dev' ? `<a class="upd">${esc(t('updf.dev'))}</a>` : `<a class="upd" id="upd-check">${esc(t('updf.check'))}</a>`;
    const chip = u.pin ? ` <em class="beta pin" title="${esc(t('updf.pin.title'))}">${esc(t('updf.pin'))}</em>`
      : u.channel === 'beta' ? ` <em class="beta">${esc(t('updf.beta'))}</em>` : '';
    return `<div class="status-upd"><span>VI-DINO${chip}</span><span>${link}</span></div>`;
  }

  // ---- version to play (Settings > Updates, and a server that runs another version) ----
  const bare = (v) => String(v || '').trim().replace(/^v/i, '');
  // Semver order, as cli/src/update.rs: 0.2.8-beta.2 < 0.2.8-beta.10 < 0.2.8.
  const cmpVer = (a, b) => {
    const parse = (v) => { const [core, pre] = bare(v).split('+')[0].split(/-(.*)/s); return [core.split('.').map((n) => Number(n) || 0), pre ? pre.split('.') : []]; };
    const [an, ap] = parse(a), [bn, bp] = parse(b);
    for (let i = 0; i < Math.max(an.length, bn.length); i++) { const d = (an[i] || 0) - (bn[i] || 0); if (d) return Math.sign(d); }
    if (!ap.length || !bp.length) return ap.length === bp.length ? 0 : ap.length ? -1 : 1;
    for (let i = 0; i < Math.min(ap.length, bp.length); i++) {
      const x = ap[i], y = bp[i], nx = /^\d+$/.test(x), ny = /^\d+$/.test(y);
      const d = nx && ny ? Number(x) - Number(y) : nx ? -1 : ny ? 1 : x < y ? -1 : x > y ? 1 : 0;
      if (d) return Math.sign(d);
    }
    return Math.sign(ap.length - bp.length);
  };
  const sameVer = (a, b) => !!bare(a) && !!bare(b) && cmpVer(a, b) === 0;
  // What a pick installs: stable / staging are the newest release of that channel.
  const verOf = (pick) => { const v = st.versions || {}; return pick === 'stable' ? v.stable : pick === 'staging' ? v.staging : pick; };
  // The pick the settings say now: the pinned version, else the channel.
  const verNow = () => { const v = st.versions || {}; return v.pin ? bare(v.pin) : v.channel === 'beta' ? 'staging' : 'stable'; };
  // A server's version as a pick: its channel when it is the newest of it, so VI-DINO keeps following.
  const pickFor = (ver) => { const v = st.versions || {}; return sameVer(ver, v.stable) ? 'stable' : sameVer(ver, v.staging) ? 'staging' : bare(ver); };
  const askVersions = (force) => { st.verAsked = true; send({ cmd: 'versions', force: !!force }); };
  const hosting = () => !!(st.info.hosting && st.info.hosting.running);
  function verConfirm(c) {
    const cur = (st.versions || {}).current || st.info.clientVersion;
    const back = cur && cmpVer(c.v, cur) < 0;
    // ver.restart: {older} is ver.restart.older or nothing, {again} ver.restart.again or nothing.
    return `<div class="ver-confirm"><span>${th('ver.restart', { version: bare(c.v), older: back ? t('ver.restart.older') : '', again: c.from === 'server' ? t('ver.restart.again') : '' }).replace('{b}', '<b>').replace('{/b}', '</b>')} ${esc(t(hosting() ? 'ver.stay.hosting' : 'ver.stay'))}</span>
      <div class="btn2 sm ghost" id="ver-no">${esc(t('common.cancel'))}</div><div class="btn2 sm accent" id="ver-yes">${esc(t('ver.switch'))}</div></div>`;
  }
  function versionRow() {
    const v = st.versions, label = esc(t('ver.label'));
    if (!v) return row(label, `<select id="s-version" disabled><option>${esc(t('ver.asking'))}</option></select>`, '', 's-version');
    if (!(v.list || []).length) return row(label, `<div class="btn2" id="ver-retry">${esc(t('ver.retry'))}</div>`, `<div class="hint err">${th('ver.err', { error: v.error ? errorText(v.error) : t('ver.err.none') })}</div>`);
    const pick = st.verPick || verNow(), target = verOf(pick);
    const yours = (x) => (sameVer(x, v.current) ? ` · ${t('ver.yours')}` : '');
    const opt = ([val, l]) => `<option value="${esc(val)}" ${val === pick ? 'selected' : ''}>${esc(l)}</option>`;
    const main = [v.stable && ['stable', `${t('ver.stable')} · v${v.stable}${yours(v.stable)}`], v.staging && ['staging', `${t('ver.staging')} · v${v.staging}${yours(v.staging)}`]].filter(Boolean);
    const others = v.list.map((r) => [r.v, `v${r.v} · ${t(r.beta ? 'ver.kind.beta' : 'ver.kind.stable')}${r.date ? ` · ${r.date}` : ''}${yours(r.v)}`]);
    // In use: this version, picked the way the settings already say. The same version picked another way (a
    // pin, or following a channel) only changes the settings.
    const inUse = sameVer(target, v.current) && pick === verNow();
    const c = st.verConfirm && st.verConfirm.from === 'settings' ? st.verConfirm : null;
    const sw = esc(t('ver.switch'));
    const btn = v.dev ? `<div class="btn2 off" title="${esc(t('ver.dev'))}">${sw}</div>`
      : inUse ? `<div class="btn2 off">${esc(t('ver.inuse'))}</div>`
      : c ? `<div class="btn2 off">${sw}</div>`
      : `<div class="btn2" id="ver-use">${sameVer(target, v.current) ? esc(t('ver.use')) : sw}</div>`;
    const back = target && cmpVer(target, v.current) < 0;
    const what = pick === 'stable' || pick === 'staging'
      ? t(`ver.what.${pick}${back ? '.back' : ''}`)
      : t('ver.what.pin', { version: pick });
    const resume = v.pin && !c ? ` <a class="upd" id="ver-resume">${esc(t('updf.resume'))}</a>` : '';
    return row(label, `<select id="s-version">${main.map(opt).join('')}<optgroup label="${esc(t('ver.other'))}">${others.map(opt).join('')}</optgroup></select>${btn}`,
      c ? '' : `<div class="hint">${esc(what)}${resume} ${esc(t('ver.hint'))}</div>`, 's-version', c ? verConfirm(c) : '');
  }
  function drawVersionRow() { const el = $('#ver-row'); if (el) el.innerHTML = versionRow(); }
  // A server lets in its own version or newer (vidino_min_client_version), so only one newer than ours is a problem.
  function needsNewer(s) {
    const mine = (st.versions || {}).current || st.info.clientVersion || '';
    return !!s.otherVersion && (!mine || cmpVer(s.version, mine) > 0);
  }
  // In a server's details: it runs another version than yours, and a button to play that one. A server older than
  // yours takes you as you are: the box says so, without the warning's colours.
  function serverVersion(s) {
    const v = st.versions;
    if (!v && !st.verAsked) askVersions();
    const mine = (v && v.current) || st.info.clientVersion || '';
    const known = !!v && (v.list || []).some((r) => sameVer(r.v, s.version));
    const c = st.verConfirm && st.verConfirm.from === 'server' && sameVer(st.verConfirm.v, s.version) ? st.verConfirm : null;
    const note = (k, x) => `<span class="note">${th(k, x)}</span>`;
    const act = c ? '' : !v ? note('vm.looking')
      : !(v.list || []).length ? note('vm.err', { error: v.error ? errorText(v.error) : t('upd.noanswer') })
      : v.dev ? note('vm.dev')
      : known ? `<div class="btn2 sm" id="srv-ver" data-v="${esc(s.version)}">${th('vm.play', { version: s.version })}</div>`
      : note('vm.unknown');
    const newer = needsNewer(s);
    const you = newer ? th('upd.you', { current: mine }).replace(/\.$/, '') : th('vm.older', { current: mine });
    return `<div class="vermatch${newer ? '' : ' fine'}"><div class="vm-row"><div><b>${th('vm.runs', { version: s.version })}</b><span>${you}</span></div>${act}</div>${c ? verConfirm(c) : ''}</div>`;
  }
  function drawUpdate() {
    const u = st.update || {}, bar = $('#updbar');
    const busy = ['downloading', 'installing', 'restarting'].includes(u.status);
    const head = (line) => `<div class="upd-head"><i class="upd-art" aria-hidden="true"></i><div><b>VI-DINO v${esc(u.latest)}${u.beta ? ` <em class="beta">${esc(t('updf.beta'))}</em>` : ''}</b><span>${esc(line)}</span></div></div>`;
    if (u.status === 'updated') {
      bar.hidden = false;
      bar.innerHTML = `${head(t('updb.installed'))}
        <div class="upd-btns"><div class="connect" id="upd-restart2">${ico('refresh')}<span>${esc(t('updb.restart'))}</span></div></div>`;
      return;
    }
    if (!(busy || (u.status === 'available' && !st.updHidden))) { bar.hidden = true; return; }
    // The release notes: their first lines, as text.
    const notes = String(u.notes || '').split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).map((l) => l.replace(/^[#>*\-\s]+/, '').trim()).filter(Boolean).slice(0, 4);
    bar.hidden = false;
    bar.innerHTML = `${head(busy ? updNote() : t('updb.out', { current: u.current }))}
      ${busy ? `<div class="upd-bar"><i style="width:${u.status === 'downloading' ? pct(u.progress) : '100%'}"></i></div>`
        : `${notes.length ? `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
        ${u.error ? `<div class="upd-err">${esc(errorText(u.error, true))}</div>` : ''}
        <div class="upd-btns"><div class="connect" id="upd-install2">${ico('down-to')}<span>${esc(t('updb.now'))}</span></div><div class="btn2 ghost" id="upd-later">${esc(t('updb.later'))}</div></div>
        <div class="upd-foot">${esc(t(hosting() ? 'updb.foot.hosting' : 'updb.foot'))}</div>`}`;
  }

  // The phase: join.phase.<id>. The page's own steps say theirs; the host's are read from their English.
  const phaseOf = (step) => {
    const s = String(step || '').toLowerCase();
    if (s.includes('download') || s.includes('resource') || s.includes('loading')) return 'resources';
    if (s.includes('install') || s.includes('prepar')) return 'client';
    if (s.includes('game') || s.includes('start') || s.includes('finish')) return 'launch';
    return 'network';
  };
  const joinMode = () => {
    const k = st.join.error ? (st.join.action ? 'action' : 'refused') : st.join.phase || phaseOf(st.join.step);
    return t(`join.phase.${k}`);
  };
  const drawJoin = () => {
    const el = $('#joinflow');
    if (!st.join || !st.join.active) { if (el) el.hidden = true; return; }
    el.hidden = false;
    el.classList.toggle('err', !!st.join.error);
    const pct = Math.round(Math.min(100, Math.max(0, (st.join.progress || 0) * 100)));
    const log = st.join.log || [];
    const step = st.join.step || t('join.step4');
    const name = st.join.server || st.join.addr || t('join.server');
    const m = st.join.mode ? modeOf(st.join.mode) : [joinMode(), ''];
    const modeLine = [m[0], st.join.language].filter(Boolean).join(' · ') || joinMode();
    const res = st.join.resources || [];
    const photo = st.join.photo ? `background-image:url('${esc(st.join.photo)}')` : '';
    // The panel is drawn again on every step of the download, several times a second: where the player scrolled it
    // stays, or each new line would throw them back to the top.
    const was = el.querySelector('.body-pane');
    const top = was ? was.scrollTop : 0;
    el.innerHTML = `<div class="join-backdrop" aria-hidden="true"></div>
      <aside class="join-panel">
      <div class="photo ${photo ? '' : 'art'}" style="${photo}"><div class="over"><div class="mode">${esc(modeLine)}</div><h2 class="${titleFit(name)}" title="${esc(name)}">${esc(name)}</h2></div></div>
      <div class="join-now"><div><b>${esc(step)}</b><p>${esc(st.join.sub || step)}</p></div><span class="num" title="${esc(t('join.progress'))}">${pct}<em>%</em></span></div>
      <div class="slots"><i style="width:${pct}%"></i></div>
      <div class="body-pane">
        <div class="stats">
          <div><small>${esc(t('join.phase'))}</small><b>${esc(joinMode())}</b></div>
          <div><small>${esc(t('stat.resources'))}</small><b>${res.length || st.join.resourceCount || 0}</b></div>
        </div>
        ${res.length ? `<div><h3>${esc(t('detail.resources'))}</h3>${fiveResources(res)}</div>` : ''}
        <div><h3>${esc(t('join.log'))}</h3><div class="join-log">${log.length ? log.map((l, i) => `<div class="${i === log.length - 1 ? 'cur' : ''}">${esc(l)}</div>`).join('') : `<div class="cur">${esc(t('join.waiting'))}</div>`}</div></div>
      </div>
      </aside>`;
    if (top) { const pane = el.querySelector('.body-pane'); if (pane) pane.scrollTop = top; }
    // The newest line of the log stays in sight.
    const lines = el.querySelector('.join-log'); lines.scrollTop = lines.scrollHeight;
  };
  // `action`: the player has a step to do on this PC (the server did not refuse anything): the panel says so and
  // stays longer, as it is read, until a click closes it.
  const endJoin = (err, action) => {
    clearInterval(st.joinTick);
    st.joinTick = null;
    if (err) {
      st.join = { ...(st.join || {}), active: true, error: true, action: !!action, sub: err, step: t(action ? 'join.failed.action' : 'join.failed'), progress: 1 };
      drawJoin();
      const mine = st.join;
      setTimeout(() => { if (st.join === mine) { st.join = null; drawJoin(); } }, action ? 30000 : 9000);
      return;
    }
    if (st.join) {
      st.join.progress = 1;
      st.join.step = t('join.started'); st.join.phase = 'launch';
      st.join.sub = t('join.started.sub');
      st.join.log = [...(st.join.log || []), t('join.handoff')];
      drawJoin();
    }
    // The panel goes; the Connect button and the side menu say the game is starting until it is in (st.session).
    setTimeout(() => { st.join = null; drawJoin(); }, 3000);
  };
  const startJoin = (s) => {
    const res = (s.resources || []).filter(Boolean);
    st.join = {
      active: true, server: s.name, addr: s.addr, resources: res, resourceCount: res.length,
      photo: s.photo, mode: s.mode, language: s.language,
      progress: 0.06, step: t('join.step1'), sub: t('join.step1.sub'), phase: JOIN_PHASE[0],
      log: [t('join.log.to', { addr: s.addr }), t('join.log.server', { name: s.name })], resIdx: 0, tick: 0,
    };
    drawJoin();
    clearInterval(st.joinTick);
    st.joinTick = setInterval(() => {
      if (!st.join || !st.join.active || st.join.error) return;
      st.join.tick += 1;
      const n = st.join.tick;
      const base = Math.min(0.75, 0.08 + n * 0.016);
      if (n <= JOIN_STEPS.length) {
        st.join.step = t(`join.step${n}`);
        st.join.sub = t(`join.step${n}.sub`);
        st.join.phase = JOIN_PHASE[n - 1];
        st.join.log.push(st.join.step + '…');
      } else if (res.length && st.join.resIdx < res.length) {
        const r = res[st.join.resIdx++];
        st.join.step = t('join.downloading'); st.join.phase = 'resources';
        st.join.sub = t('join.fetching', { name: r });
        st.join.log.push(t('join.log.downloading', { name: r }));
      } else {
        st.join.step = t('join.loading'); st.join.phase = 'resources';
        st.join.sub = t('join.loading.sub');
        st.join.progress = Math.min(0.9, (st.join.progress || 0) + 0.015);
      }
      st.join.progress = Math.max(st.join.progress || 0, base);
      if (st.join.log.length > 14) st.join.log = st.join.log.slice(-14);
      drawJoin();
    }, 520);
  };
  const connect = () => {
    const s = st.servers.find((x) => x.id === st.sel);
    if (mac) {
      if (macCanPlay(s) && !st.session) send({ cmd: 'mac_play', id: s.id });
      return;
    }
    if (!s || !alive(s) || s.players >= s.slots || waitForGame(s)) return;
    const pw = s.locked ? ($('#join-pw') || {}).value || '' : '';
    if (s.locked && !pw) { $('#join-pw').focus(); return window.vidino.notice({ kind: 'info', text: t('toast.password', { name: s.name }) }); }
    startJoin(s);
    const payload = { cmd: 'play', launcherLanguage: pickLang(I18N.pref), id: s.id, serverName: s.name, resources: (s.resources || []).join('\n') };
    if (s.locked) payload.password = pw;
    send(payload);
  };
  // Refresh: the host asks every server again and answers with a new state; the button spins until then
  // (or 5 s, if no answer comes).
  const refresh = () => {
    if (st.refreshing) return;
    st.refreshing = setTimeout(doneRefresh, 5000);
    $('#btn-refresh').classList.add('busy');
    if (mac) bannersAsked.clear();
    send({ cmd: 'refresh' });
  };
  const doneRefresh = () => {
    clearTimeout(st.refreshing); st.refreshing = null;
    $('#btn-refresh').classList.remove('busy');
  };
  const toggleAdd = (on) => {
    const el = $('#addsrv'); el.hidden = on === undefined ? !el.hidden : !on;
    if (!el.hidden) $('#add-host').focus();
  };
  // What was typed or pasted as a server: an invite (a page with #<addr>, or vidino://connect/<addr>) is its address.
  const typedAddr = (sel) => $(sel).value.trim().replace(/^(?:https?:\/\/[^#]*#|(?:vidino|vimp):\/\/(?:(?:connect|join)\/)?)(.*?)\/*$/i, '$1');
  const addServer = () => {
    const host = typedAddr('#add-host');
    if (!host) { $('#add-host').focus(); return; }
    send({ cmd: 'manual', host, port: $('#add-port').value.trim(), name: $('#add-name').value.trim() });
    st.added = host.includes(':') ? host : `${host}:${$('#add-port').value.trim() || 7788}`;
    st.gone.manual.delete(st.added);
    // Show it where it lands: Servers > Added.
    if (st.view !== 'all') showView('all');
    setSource('added');
    ['#add-host', '#add-port', '#add-name'].forEach((k) => { $(k).value = ''; });
    toggleAdd(false);
  };
  // A vidino:// link (an invite): show that server with its Connect button, never join by itself
  // (any page can open a link). Not listed (yet): wait for the Public list a little, then Direct connect.
  const findLink = () => {
    const l = st.link;
    if (!l) return;
    if (st.setup) { l.at = Date.now(); return; }
    const a = l.addr.toLowerCase();
    const s = st.servers.find((x) => [x.addr, x.id, x.manual].some((v) => (v || '').toLowerCase() === a));
    if (s) {
      st.q = ''; $('#search').value = ''; st.filter = 'all'; st.room = false; st.open = false;
      if (st.view !== 'all') showView('all');
      st.sel = s.id;
      setSource(s.public ? 'public' : s.manual ? 'added' : (s.local || s.lan) && s.from !== 'recent' ? 'local' : s.fav ? 'favorites' : 'recent');
      // A public server (the masterlist's) that needs nothing from the player: join at once,
      // as its Connect button would. Its ping can come a moment after the list: wait for it (10 s at most).
      const auto = s.public && !s.locked && !needsNewer(s) && !(st.join && st.join.active);
      if (auto && !alive(s) && Date.now() - l.at < 10000) return;
      st.link = null;
      if (auto && alive(s) && s.players < s.slots) return connect();
      window.vidino.notice({ kind: 'info', text: t('toast.link', { name: s.name }) });
      return;
    }
    if (st.view !== 'all') showView('all');
    if ((st.src || 'public') !== 'public') setSource('public');
    if (Date.now() - l.at < 10000) return;
    st.link = null;
    $('#direct').value = l.addr; toggleDirect(true);
    window.vidino.notice({ kind: 'info', text: t('toast.link.direct', { addr: l.addr }) });
  };
  // Quick join: the best public server for this player, joined as its Connect button would. Only servers that need
  // nothing from the player: answering, room, no password, the same version. Among those, ones with players come
  // first (an empty server is a lonely start), then a ping under 160 ms, then the most players, then the lowest ping.
  // The public list is only fetched while Servers > Public shows, so that tab opens and the pick waits for the
  // answers (st.quick, 8 s at most, looked at again with each state and each server's ping).
  const QUICK_WAIT = 8000;
  const quickPick = () => {
    const ok = st.servers.filter((s) => s.public && alive(s) && !s.locked && !s.otherVersion && s.players < s.slots);
    const near = (s) => (s.ping < 160 ? 1 : 0);
    ok.sort((a, b) => (b.players > 0) - (a.players > 0) || near(b) - near(a) || b.players - a.players || a.ping - b.ping);
    return ok[0] || null;
  };
  const quickBusy = (on) => { const b = $('#btn-quick'); if (b) b.classList.toggle('busy', on); };
  const findQuick = () => {
    const q = st.quick;
    if (!q) return;
    const s = quickPick();
    const waited = Date.now() - q.at;
    // Wait while answers still come in, so the first server to answer is not taken over a better one.
    if (!s || (waited < 1500 && st.servers.some((x) => x.public && waiting(x)))) {
      if (waited < QUICK_WAIT) return;
      st.quick = null; quickBusy(false);
      return window.vidino.notice({ kind: 'info', text: t('toast.quick.none') });
    }
    st.quick = null; quickBusy(false);
    st.q = ''; $('#search').value = ''; st.filter = 'all'; st.room = false; st.open = false;
    if (st.view !== 'all') showView('all');
    st.sel = s.id;
    setSource('public');
    window.vidino.notice({ kind: 'info', text: t('toast.quick', { name: s.name }) });
    connect();
  };
  const quickJoin = () => {
    if (mac || st.quick || waitForGame(null)) return;
    st.quick = { at: Date.now() };
    quickBusy(true);
    if (st.view !== 'all') showView('all');
    if ((st.src || 'public') !== 'public') setSource('public');
    findQuick();
    if (st.quick) { setTimeout(findQuick, 1600); setTimeout(findQuick, QUICK_WAIT + 100); }
  };
  const direct = () => {
    if (mac) return;
    const a = typedAddr('#direct');
    if (!a || waitForGame(null)) return;
    toggleDirect(false);
    startJoin({ name: a, addr: a, resources: [] });
    send({ cmd: 'direct', launcherLanguage: pickLang(I18N.pref), addr: a, serverName: a });
  };

  document.addEventListener('click', (e) => {
    const tg = e.target;
    // The quick setup covers the window: only it and the window buttons answer.
    if (st.setup) {
      const w = tg.closest('[data-win]'); if (w) return send({ cmd: 'win', what: w.dataset.win });
      if (tg.closest('#setup')) setupClick(tg);
      return;
    }
    if (tg.closest('#s-setup') || tg.closest('#f-setup')) return openSetup(true);
    if (tg.closest('#s-dlink')) { const act = tg.closest('#s-dlink').dataset.act; return act && send({ cmd: act }); }
    // A server's resources window: ✕ or a click outside it closes it.
    if (!$('#resbox').hidden) { if (tg.closest('[data-resclose]') || !tg.closest('.modal-card')) closeServerResources(); return; }
    // "+N" (or the heading) under a server's resources: all of them.
    if (tg.closest('[data-resall]')) {
      const s = tg.closest('#joinflow') ? st.join : st.servers.find((x) => x.id === st.sel);
      if (s) return openServerResources((s.resources || []).filter(Boolean), s.server || s.name || '');
    }
    // A failed join's panel: a click closes it (it stays a while so its message can be read).
    if (st.join && st.join.error && tg.closest('#joinflow')) { st.join = null; drawJoin(); return; }
    // A resource's window: ✕ or a click outside closes it, a thumbnail shows its picture; its buttons go on below.
    if (!$('#hubbox').hidden) {
      if (tg.closest('[data-hubclose]') || !tg.closest('.modal-card')) return closeHub();
      const sh = tg.closest('[data-hubshot]'); if (sh) { st.hubShot = Number(sh.dataset.hubshot); return drawHubBox(); }
    }
    // Direct connect's window: its two buttons, or a click outside the card closes it.
    if (!$('#directbox').hidden) {
      if (tg.closest('#direct-go')) return direct();
      if (tg.closest('#direct-cancel') || !tg.closest('.modal-card')) toggleDirect(false);
      return;
    }
    // The Mode column's menu: a mode picks it and closes the menu, a switch stays open; anywhere else closes it.
    if (tg.closest('[data-mode]')) { st.filter = tg.closest('[data-mode]').dataset.mode; toggleModes(false); drawList(); return; }
    if (tg.closest('[data-tog]')) { const k = tg.closest('[data-tog]').dataset.tog; st[k] = !st[k]; drawList(); return; }
    if (tg.closest('#modepick')) return toggleModes();
    if (!tg.closest('#modemenu')) toggleModes(false);
    const tr = tg.closest('tr[data-id]');
    if (tg.closest('[data-fav]') && tr) {
      const s = st.servers.find((x) => x.id === tr.dataset.id); s.fav = !s.fav; send({ cmd: 'fav', id: s.id, on: s.fav, name: s.name }); drawList(); return;
    }
    if (tg.closest('[data-play]') && tr) { st.sel = tr.dataset.id; drawList(); return connect(); }
    if (tg.closest('th[data-sort]')) return cycleSort(tg.closest('th[data-sort]').dataset.sort);
    if (tg.closest('[data-rm]') && tr) return removeOne(st.servers.find((x) => x.id === tr.dataset.id));
    if (tr) { st.sel = tr.dataset.id; drawList(); return; }
    if (tg.closest('[data-src]')) return setSource(tg.closest('[data-src]').dataset.src);
    if (tg.closest('[data-open]')) return send({ cmd: 'open', link: tg.closest('[data-open]').dataset.open });
    if (tg.closest('#btn-clear')) { st.confirm = st.confirm ? null : inRecent() ? 'recent' : 'added'; drawConfirm(); return; }
    if (tg.closest('#confirm-ok')) return clearAll();
    if (tg.closest('#confirm-no')) { st.confirm = null; return drawConfirm(); }
    if (tg.closest('#newsbar-close')) return markRead([tg.closest('#newsbar-close').dataset.newsid]);
    if (tg.closest('#newsbar-open')) return showView('news');
    const nav = tg.closest('#nav a');
    if (nav) return showView(nav.dataset.view);
    if (st.view === 'news') {
      if (tg.closest('#news-refresh')) { tg.closest('#news-refresh').classList.add('busy'); return send({ cmd: 'news', force: true }); }
      const more = tg.closest('[data-newsopen]'); if (more) return send({ cmd: 'news_open', id: more.dataset.newsopen });
    }
    if (st.view === 'resources') {
      const hk = tg.closest('[data-hubkind]'); if (hk) { st.hubKind = hk.dataset.hubkind; return drawResources(); }
      if (tg.closest('#hub-refresh')) { tg.closest('#hub-refresh').classList.add('busy'); return send({ cmd: 'hub', force: true }); }
      if (tg.closest('#hub-site')) return send({ cmd: 'hub_open' });
      const pg = tg.closest('[data-hubpage]'); if (pg) return send({ cmd: 'hub_open', name: pg.dataset.hubpage });
      const inst = tg.closest('[data-hubin]:not(.busy)');
      if (inst) { st.hubJob = { name: inst.dataset.hubin, text: t('hub.downloading') }; drawHubGrid(); return send({ cmd: 'hub_install', name: inst.dataset.hubin }); }
      const rm = tg.closest('[data-hubrm]:not(.busy)'); if (rm) return send({ cmd: 'hub_remove', name: rm.dataset.hubrm });
      if (tg.closest('.hub-act')) return;
      const op = tg.closest('[data-hubopen]'); if (op) return openHub(op.dataset.hubopen);
    }
    if (st.view === 'host') {
      const f = st.hf;
      if (tg.closest('#h-back')) return showView('all');
      if (tg.closest('#h-save')) return saveHost(false);
      if (tg.closest('#h-start')) return saveHost(true);
      if (tg.closest('#h-stop')) return send({ cmd: 'host_stop' });
      if (tg.closest('#h-play')) { const h = st.info.hosting; if (waitForGame(null)) return; return send({ cmd: 'play', launcherLanguage: pickLang(I18N.pref), id: `127.0.0.1:${h.port}`, password: f.password || '' }); }
      if (tg.closest('#h-showpw')) { const i = $('#h-password'); i.type = i.type === 'password' ? 'text' : 'password'; tg.closest('#h-showpw').textContent = t(i.type === 'password' ? 'host.password.show' : 'host.password.hide'); return; }
      if (tg.closest('#h-adv')) { readHost(); f.errors = {}; f.advOpen = st.advOpen = !f.advOpen; return drawHost(); }
      if (tg.closest('#h-advreset')) { const a = f.advanced || { tickHz: [10, 20, 30], range: [50, 300, 1000] }; $('#h-hz').value = a.tickHz[1]; $('#h-range').value = a.range[1]; return; }
      if (tg.closest('#h-spreset')) { (f.defaultSpawn || '').split(',').forEach((v, i) => { $(`#h-sp${i}`).value = v.trim(); }); return; }
      const lan = tg.closest('[data-lan]'); if (lan) { readHost(); f.errors = {}; f.lan = lan.dataset.lan === '1'; return drawHost(); }
      const add = tg.closest('[data-add]'); if (add) { f.ensure.push(add.dataset.add); return drawEnsure(); }
      const res = tg.closest('#h-ensure .res');
      if (res) {
        const i = Number(res.dataset.i);
        if (tg.closest('[data-rm]')) { f.ensure.splice(i, 1); return drawEnsure(); }
        const mv = tg.closest('[data-mv]');
        if (mv) { const j = i + Number(mv.dataset.mv); if (j >= 0 && j < f.ensure.length) [f.ensure[i], f.ensure[j]] = [f.ensure[j], f.ensure[i]]; return drawEnsure(); }
        return;
      }
      if (tg.closest('#h-addcv')) { syncConvars(); f.convars.push(['', '']); drawConvars(); const k = document.querySelectorAll('#h-convars .k'); k[k.length - 1].focus(); return; }
      if (tg.closest('[data-cvrm]')) { syncConvars(); f.convars.splice([...document.querySelectorAll('#h-convars .cv')].indexOf(tg.closest('.cv')), 1); return drawConvars(); }
      if (tg.closest('[data-browse="res"]')) return send({ cmd: 'browse', what: 'resources' });
    }
    if (tg.closest('#upd-check') || tg.closest('#upd-check2')) { st.updHidden = false; return send({ cmd: 'update_check' }); }
    if (tg.closest('#upd-restart') || tg.closest('#upd-restart2')) return send({ cmd: 'update_restart' });
    if (tg.closest('#upd-install') || tg.closest('#upd-install2')) { st.updHidden = false; return send({ cmd: 'update_install' }); }
    if (tg.closest('#upd-resume') || tg.closest('#ver-resume')) { st.updHidden = false; st.verPick = null; return send({ cmd: 'update_resume' }); }
    if (tg.closest('#upd-later')) { st.updHidden = true; return drawUpdate(); }
    if (tg.closest('[data-veropen]')) { if (st.view !== 'settings') showView('settings'); const r = $('#ver-row'); if (r) r.scrollIntoView({ block: 'center' }); return; }
    if (tg.closest('#ver-retry')) { st.versions = null; drawVersionRow(); return askVersions(true); }
    if (tg.closest('#ver-use')) {
      const p = ($('#s-version') || {}).value; if (!p) return;
      st.verPick = p;
      // Only the settings change (same version): no restart, nothing to confirm.
      if (sameVer(verOf(p), (st.versions || {}).current)) { st.verPick = null; return send({ cmd: 'version_use', to: p }); }
      st.verConfirm = { to: p, v: verOf(p), from: 'settings' }; return drawVersionRow();
    }
    if (tg.closest('#srv-ver')) { const v = tg.closest('#srv-ver').dataset.v; st.verConfirm = { to: pickFor(v), v, from: 'server' }; return drawDetail(); }
    if (tg.closest('#ver-yes')) { const c = st.verConfirm; st.verConfirm = null; st.verPick = null; drawVersionRow(); drawDetail(); if (c) send({ cmd: 'version_use', to: c.to }); return; }
    if (tg.closest('#ver-no')) { st.verConfirm = null; drawVersionRow(); return drawDetail(); }
    if (tg.closest('#s-save')) return saveSettings();
    if (tg.closest('#a-mic')) return micTest(!st.micOn);
    if (tg.closest('#a-play')) return send({ cmd: 'sound_test', output: ($('#g-voice_output_device') || {}).value || '' });
    if (tg.closest('#s-diag')) return send({ cmd: 'diag' });
    if (tg.closest('#s-logs')) { e.preventDefault(); return send({ cmd: 'logs_open' }); }
    const br = tg.closest('[data-browse]'); if (br) return send({ cmd: 'browse', what: br.dataset.browse });
    const pr = tg.closest('[data-profile]');
    if (pr) { send({ cmd: 'profile', name: pr.dataset.profile, remove: !!tg.closest('[data-remove]') }); $('#profiles').hidden = true; return; }
    if (tg.closest('#profiles')) return;
    if (tg.closest('#profile-btn') && !mac) { drawProfiles(); $('#profiles').hidden = !$('#profiles').hidden; if (!$('#profiles').hidden) $('#new-profile').focus(); return; }
    $('#profiles').hidden = true;
    const macCandidate = mac && tg.closest('[data-mac-server-update]');
    if (macCandidate) return send({ cmd: 'mac_server_update', id: macCandidate.dataset.macServerUpdate });
    if (mac && tg.closest('[data-mac-update]')) return send({ cmd: 'mac_client_update' });
    if (tg.closest('#connect')) return connect();
    if (tg.closest('#copy')) { const s = st.servers.find((x) => x.id === st.sel); if (s) send({ cmd: 'copy', text: s.addr }); return; }
    if (tg.closest('#invite')) { const s = st.servers.find((x) => x.id === st.sel); if (s) send({ cmd: 'copy_invite', addr: s.addr }); return; }
    if (tg.closest('#btn-quick')) return quickJoin();
    if (tg.closest('#btn-direct')) return toggleDirect(true);
    if (tg.closest('#btn-refresh')) return refresh();
    if (tg.closest('#btn-add')) return toggleAdd();
    if (tg.closest('#add-ok')) return addServer();
    if (tg.closest('#add-cancel')) return toggleAdd(false);
    if (tg.closest('#rm-one')) return removeOne(st.servers.find((x) => x.id === st.sel));
    const w = tg.closest('[data-win]'); if (w) send({ cmd: 'win', what: w.dataset.win });
  });
  document.addEventListener('dblclick', (e) => {
    if (st.setup && e.target.closest('#setup')) return;
    if (e.target.closest('tr[data-id]')) return connect();
    if (e.target.closest('.titlebar') && !e.target.closest('.ver-chip, .field, .win')) send({ cmd: 'win', what: 'max' });
  });
  // The top of the window (the name in the side menu and the bar beside it) moves it: the host has no frame of its own.
  document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && e.detail === 1 && e.target.closest('.titlebar') && !e.target.closest('.ver-chip, .field, .win')) send({ cmd: 'win', what: 'drag' });
  });
  $('#search').addEventListener('input', (e) => { st.q = e.target.value; drawList(); });
  // The quick setup's fields: checked a moment after the typing stops.
  document.addEventListener('input', (e) => {
    const k = st.setup && { 'su-larp': 'larp', 'su-game': 'game', 'su-name': 'name' }[e.target.id];
    if (k) { st.setup[k] = e.target.value; setupCheckSoon(); }
  });
  // Another microphone or speakers, hearing yourself or the gain: the running test follows.
  document.addEventListener('change', (e) => {
    if (mac && e.target.id === 's-language') { send({ cmd: 'settings', language: e.target.value }); return; }
    if (e.target.id === 's-version') { st.verPick = e.target.value; st.verConfirm = null; drawVersionRow(); return; }
    if (e.target.id === 'g-voice_mode') {
      const listen = e.target.value === 'listen';
      $('#a-mic')?.setAttribute('aria-disabled', String(listen));
      if (listen && st.micOn) micTest(false);
    }
    if (e.target.id === 'a-monitor') st.monitor = e.target.checked;
    if (st.micOn && (e.target.id === 'a-monitor' || e.target.matches('[data-dev]') || e.target.id === 'g-mic_gain')) micTest(true);
  });
  document.addEventListener('keydown', (e) => {
    if (st.setup) { if (e.key === 'Enter') { e.preventDefault(); suNext(); } return; }
    if ((mac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').focus(); return; }
    if (!$('#directbox').hidden) { if (e.key === 'Enter') direct(); if (e.key === 'Escape') toggleDirect(false); return; }
    if (!$('#resbox').hidden) { if (e.key === 'Escape') closeServerResources(); return; }
    if (!$('#hubbox').hidden) {
      const info = (st.hubInfo || {})[st.hubOpen] || {}, r = st.hub && st.hub.resources.find((x) => x.name === st.hubOpen);
      const n = [r && r.cover, ...(info.screenshots || [])].filter(Boolean).length;
      if (e.key === 'Escape') closeHub();
      else if (n > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { st.hubShot = ((st.hubShot || 0) + (e.key === 'ArrowRight' ? 1 : -1) + n) % n; drawHubBox(); }
      return;
    }
    if (e.key === 'Escape' && !$('#modemenu').hidden) { toggleModes(false); return; }
    if (e.target.id === 'new-profile') {
      if (e.key === 'Enter' && e.target.value.trim()) { send({ cmd: 'profile', name: e.target.value.trim() }); $('#profiles').hidden = true; }
      if (e.key === 'Escape') $('#profiles').hidden = true;
      return;
    }
    if (e.target.id === 'h-addres' && e.key === 'Enter') {
      const n = e.target.value.trim();
      if (n && !st.hf.ensure.includes(n)) { st.hf.ensure.push(n); drawEnsure(); $('#h-addres').focus(); }
      return;
    }
    if (e.target.closest && e.target.closest('#addsrv')) { if (e.key === 'Enter') addServer(); if (e.key === 'Escape') toggleAdd(false); return; }
    if (e.target.id === 'join-pw') { if (e.key === 'Enter') connect(); return; }
    if (st.view === 'settings' || st.view === 'host') return;
    // Remove all waits for its button: Escape cancels, nothing else does anything meanwhile.
    if (st.confirm) { if (e.key === 'Escape') { st.confirm = null; drawConfirm(); } return; }
    if (e.key === 'Delete' && e.target.tagName !== 'INPUT') { const s = st.servers.find((x) => x.id === st.sel); if (s && removable(s)) removeOne(s); return; }
    if (e.key === 'Enter') return connect();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const v = visible(); const i = v.findIndex((s) => s.id === st.sel);
      const n = v[Math.min(v.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) { st.sel = n.id; drawList(); e.preventDefault(); }
    }
  });

  document.addEventListener('change', (event) => {
    if (mac && event.target.id === 's-mac-display') {
      return send({ cmd: 'mac_display', value: event.target.value });
    }
    if (mac && event.target.id === 's-mac-fps') {
      return send({ cmd: 'mac_fps', value: event.target.value });
    }
    if (mac && event.target.id === 's-mac-client-source') {
      return send({ cmd: 'mac_client_source', source: event.target.value });
    }
    if (mac && event.target.id === 's-mac-upscale') {
      st.info.macMetalFX = event.target.value === 'metalfx';
      send({ cmd: 'mac_metal_fx', enabled: st.info.macMetalFX });
    }
    if (mac && event.target.id === 's-mac-base-save') {
      st.info.macBaseSave = event.target.value === 'base';
      send({ cmd: 'mac_base_save', enabled: st.info.macBaseSave });
    }
  });

  window.vidino = {
    state(e) {
      st.info = e; st.servers = hide(e.servers || []);
      if (mac) st.session = e.session || null;
      // Another language picked (Settings, or config.ini by hand): everything is drawn again in it.
      const lang = (e.settings || {}).language || '';
      if (lang !== I18N.pref) {
        try { localStorage.setItem('vidino.lang', lang); } catch (_) { /* no storage */ }
        loadLang(lang).then(() => { drawFooter(); drawUpdate(); if (st.setup) drawSetup(); showView(st.view); });
      }
      if (st.refreshing) doneRefresh();
      // News turned on or off in Settings: ask again (the host answers off, or fetches them).
      const newsSet = (e.settings || {}).news || 'on';
      if (st.newsSet && st.newsSet !== newsSet) send({ cmd: 'news', force: false });
      st.newsSet = newsSet;
      pickSource(); st.got = true;
      // A server just added: select it, so its details (and Remove) show.
      if (st.added) { const s = st.servers.find((x) => x.manual === st.added); if (s) { st.sel = s.id; st.added = null; } }
      drawFooter();
      // First run: the quick setup, once per window (Skip leaves it for good).
      if (e.setup && !st.setupSeen && !st.setup) openSetup(false);
      document.querySelector('#nav a[data-view="host"]').classList.toggle('live-on', !!(e.hosting && e.hosting.running));
      if (st.view === 'host' && st.hf) {
        // What the folder holds may have changed (saved, or resources added by hand).
        const h = e.host || {};
        if (($('#h-res') || {}).value === (h.resources || '')) { st.hf.available = h.available || []; st.hf.categories = h.categories || []; st.hf.resdir = h.resdir; drawEnsure(); }
        st.hf.path = h.path;
        const btn = document.querySelector('#h-start span'); if (btn) btn.textContent = t(e.hosting && e.hosting.running ? 'host.restart' : 'host.start');
        drawHostStatus();
      } else if (st.view === 'settings' && mac) drawSettings();
      else if (st.view === 'settings') drawDiscordLink();
      else drawList();
      findLink();
      findQuick();
    },
    link(l) {
      send({ cmd: 'link_seen' });
      if (!l || !l.addr) return;
      st.link = { addr: String(l.addr), at: Date.now() };
      if (st.got) findLink();
      setTimeout(findLink, 10500);
    },
    audio(a) {
      st.audio = a;
      if (st.view !== 'settings' || !(st.info.settings || {}).ingame) return;
      // Fill the two lists in place: the rest of the form may hold changes not saved yet.
      const g = { ...st.info.settings.ingame };
      ['voice_input_device', 'voice_output_device'].forEach((k) => { const el = $(`#g-${k}`); if (el) g[k] = el.value; });
      const tmp = document.createElement('div');
      tmp.innerHTML = audioRows(g);
      ['voice_input_device', 'voice_output_device'].forEach((k) => { const el = $(`#g-${k}`), nu = tmp.querySelector(`#g-${k}`); if (el && nu) el.replaceWith(nu); });
    },
    level(x) {
      if (x < 0) { st.micOn = false; const b = $('#a-mic'); if (b) { b.textContent = t('audio.test'); b.classList.remove('on'); } return drawLevel(0); }
      drawLevel(x);
    },
    setupCheck(c) {
      const s = st.setup;
      if (!s || c.seq !== s.seq) return;
      s.check = c; s.pending = false;
      drawSetupLive();
    },
    setupFound(list) {
      const s = st.setup; if (!s) return;
      s.found = list || [];
      // No folder yet: the first build found is it, nothing to ask (the list still offers the others).
      if (!s.larp.trim() && s.found.length) { s.larp = s.found[0].root; setupCheck(); if (s.step === 0) return drawSetup(); }
      if (s.step === 0) drawSetupLive();
    },
    picked(p) {
      if (st.setup && (p.what === 'larp' || p.what === 'game')) {
        st.setup[p.what] = p.path;
        const i = $(`#su-${p.what}`); if (i) i.value = p.path;
        setupCheck(); drawSetupLive(); return;
      }
      if (p.what === 'resources') { const i = $('#h-res'); if (i) { i.value = p.path; st.hf.resources = p.path; } return; }
      const i = $(`#s-${p.what}`); if (i) i.value = p.path;
    },
    // The game Connect started: { stage: starting|ingame|running, addr, name }, or null once it is gone.
    session(x) {
      st.session = x && x.stage ? x : null;
      drawDetail(); drawFooter();
    },
    join(j) {
      if (!st.join) return;
      if (j.active === false) return endJoin();
      // The host says how far it really is (the resources it downloads first): the made-up steps stop.
      clearInterval(st.joinTick);
      st.joinTick = null;
      if (j.step) { st.join.step = said(j.step); st.join.phase = phaseOf(j.step.text || j.step); }
      if (j.sub) st.join.sub = said(j.sub);
      if (j.progress != null) st.join.progress = j.progress;
      if (j.log && j.log.length) st.join.log = j.log.slice(-14);
      drawJoin();
    },
    notice(n) {
      // A notice with a key is worded by the page, in the player's language; the host's English text is the fallback, or
      // an error the page knows (errorText).
      const worded = !!n.key && (mac || hasKey(n.key));
      const sentence = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
      n = { ...n, text: n.lines ? n.lines.map((l) => sentence(said(l, true))).join(' ') : worded && mac ? t(n.key, n.vars) : said(n, true) };
      if (st.join) {
        if (n.kind === 'bad') return endJoin(n.text, n.key === 'join.err.nodata');
        if (n.kind === 'ok' && (worded ? n.key === 'join.launched' : /game|starting/i.test(n.text || ''))) {
          st.join.progress = Math.max(st.join.progress || 0, 0.94);
          st.join.log = [...(st.join.log || []), n.text];
          drawJoin();
        }
      }
      const el = document.createElement('div');
      el.className = `toast ${n.kind || 'info'}`; el.textContent = n.text;
      $('#toasts').appendChild(el);
      setTimeout(() => { el.classList.add('gone'); setTimeout(() => el.remove(), 450); }, n.kind === 'bad' ? 9000 : 5000);
    },
    update(u) {
      const was = st.update && st.update.status;
      st.update = u;
      if (u.status === 'available' && was !== 'available' && was !== 'checking') st.updHidden = false;
      drawFooter(); drawUpdate();
      const n = $('#upd-note'); if (n) n.textContent = updNote();
      const h = $('#upd-health');
      if (h) { h.textContent = updateHealthNote(); h.hidden = !h.textContent; }
      // config.ini changed under the form (a version picked: channel, or auto -> notify for a pin): Settings
      // follows, so Save does not write the old values back. Only what changed there, not what is being edited.
      const had = st.updCfg; st.updCfg = { mode: u.mode, channel: u.channel };
      if (had) [['mode', 'auto_update'], ['channel', 'update_channel']].forEach(([k, id]) => {
        const el = $(`#s-${id}`);
        if (u[k] && had[k] !== u[k] && el) el.value = u[k];
        if (u[k] && st.info.settings) st.info.settings[id] = u[k];
      });
    },
    versions(v) {
      st.versions = v;
      drawVersionRow();
      if (st.view !== 'settings' && st.view !== 'host') drawDetail();
    },
    hub(d) {
      st.hub = d;
      if (!d.busy) st.hubJob = null;
      const r = $('#hub-refresh'); if (r) r.classList.remove('busy');
      if (st.view === 'resources') drawHubGrid();
      if (st.hubOpen) drawHubBox();
    },
    hubJob(j) { st.hubJob = j.busy ? j : null; if (st.view === 'resources') drawHubGrid(); if (st.hubOpen) drawHubBox(); },
    hubInfo(i) {
      st.hubInfo = st.hubInfo || {};
      st.hubInfo[i.name] = i;
      if (st.hubOpen === i.name) drawHubBox();
    },
    news(d) {
      st.news = d;
      const r = $('#news-refresh'); if (r) r.classList.remove('busy');
      if (d.off && st.view === 'news') return showView('all');
      // Open on the tab: what just came is new there, and read.
      if (st.view === 'news') { unread().forEach((i) => st.newsFresh.add(i.id)); markRead([...st.newsFresh]); drawNews(); }
      drawNewsBadge(); drawNewsBar();
    },
    server(s) { const i = st.servers.findIndex((x) => x.id === s.id); if (i < 0) st.servers.push(s); else Object.assign(st.servers[i], s); drawList(); findQuick(); },
  };

  // The texts first (the language last used: config.ini's arrives with the first state), then the host.
  let lastLang = null;
  try { lastLang = localStorage.getItem('vidino.lang'); } catch (_) { /* no storage */ }
  // Opened in a browser: ?lang=es shows the page in that language.
  if (!webview && !window.ipc) lastLang = new URLSearchParams(location.search).get('lang') || '';
  loadLang(lastLang).then(() => {
  if (webview) webview.addEventListener('message', (e) => { const m = e.data; if (m && window.vidino[m.fn]) window.vidino[m.fn](m.arg); });
  if (webview || mac) send({ cmd: 'ready' });
  else {
    // Sample data, and a pretend host that keeps it (opened in a browser, for design work).
    window.vidino.update({ status: 'available', current: '0.2.8-beta.5', latest: '0.2.8-beta.6', mode: 'auto', channel: 'beta', pin: null, beta: true,
      page: 'https://github.com/PyroxSolution/VI-DINO/releases/tag/v0.2.8-beta.6',
      notes: "## What's new\n- Updates itself from GitHub\n- Voice: mic test in Settings\n- Fixes for the server list" });
    window.vidino.audio({ inputs: [{ id: 'mic-1', name: 'Headset Microphone (Arctis 7 Chat)', default: true }, { id: 'mic-2', name: 'Microphone (Realtek(R) Audio)' }],
      outputs: [{ id: 'spk-1', name: 'Speakers (Realtek(R) Audio)', default: true }, { id: 'spk-2', name: 'Headphones (Arctis 7 Game)' }] });
    sampleState();
    // ?sample=pinned: a version picked to stay on, with a newer one out.
    if (new URLSearchParams(location.search).get('sample') === 'pinned') {
      st.sample.current = '0.2.6';
      window.vidino.update({ status: 'pinned', current: '0.2.6', latest: '0.2.7', mode: 'notify', channel: 'stable', pin: '0.2.6', beta: false, page: '', notes: '' });
      sampleState();
    }
  }
  // VI-DINO's news: now, then every 30 minutes (the host keeps them 15).
  send({ cmd: 'news', force: false });
  setInterval(() => send({ cmd: 'news', force: false }), 30 * 60 * 1000);
  });

  // ---- sample data (no host) ----
  // ?sample=empty: nothing at all; ?sample=offline: the masterlist does not answer.
  function sampleData() {
    const kind = new URLSearchParams(location.search).get('sample') || '';
    const pub = (x) => ({ public: true, from: 'public', ...x });
    const servers = kind === 'empty' ? [] : [
      // (the sample's icons: drawn here; a real one is the server's PNG)
      { id: 'home', name: 'Home', addr: '192.168.1.10:7788', sub: '192.168.1.10:7788 · local network', mode: 'free', players: 3, slots: 32, ping: 2, fav: true, recent: true, lan: true, from: 'fav' },
      pub({ id: 'stable', official: true, region: 'US', icon: sampleIcon('#ff4fa3', 'VI'), version: '0.2.8-beta.5', name: 'VI-DINO Public Server #1 (Stable)', addr: '201.188.198.177:7788', sub: '201.188.198.177:7788 · internet', mode: 'free', players: 4, slots: 32, ping: 62 }),
      pub({ id: 'leonida', region: 'GB', icon: sampleIcon('#27d3c3', 'LR'), banner: 'sample', photo: sampleBanner('#1b2a6b', '#ff4fa3'), version: '0.2.8-beta.5', name: 'Leonida Roleplay', addr: '203.0.113.7:7788', sub: '203.0.113.7:7788 · internet', mode: 'rp', language: 'English', players: 48, slots: 64, ping: 38, fav: true, recent: true, from: 'fav',
        description: 'Roleplay across all of Leonida. Proximity voice, radio and phone. Bring your character or make one when you arrive.',
        resources: ['pma-voice', 'chat', 'spawnmanager', 'economy', 'jobs', ...Array(18).fill('x')],
        who: [{ name: 'Lucia', ping: 12 }, { name: 'Mateo', ping: 44 }, { name: 'Sofia', ping: 31 }, { name: 'Tomas R.', ping: 58 }, { name: 'Vale', ping: 27 }] }),
      { id: 'friend', name: "Lucia's server", addr: 'play.example.com:7788', sub: 'play.example.com:7788 · internet', mode: 'free', players: 2, slots: 32, ping: 74, manual: 'play.example.com:7788', from: 'manual' },
      { id: 'm2', name: '198.51.100.40:7788', addr: '198.51.100.40:7788', sub: '198.51.100.40:7788 · internet', mode: 'free', players: 0, slots: 0, ping: null, manual: '198.51.100.40:7788', from: 'manual' },
      { id: 'm3', name: 'Garage (Nico)', addr: '198.51.100.77:7790', sub: '198.51.100.77:7790 · internet', mode: 'free', players: 0, slots: 0, ping: null, manual: '198.51.100.77:7790', from: 'manual', fav: true },
      pub({ id: 'ocean', region: 'BR', banner: 'sample', photo: sampleBanner('#0f5f6b', '#ffb36b'), version: '0.2.7', name: 'Ocean Beach Freeroam', addr: '203.0.113.9:7788', sub: 'no police · free cars · events every hour', mode: 'free', players: 31, slots: 48, ping: 61, manual: '203.0.113.9:7788' }),
      pub({ id: 'drag', region: 'DE', banner: 'sample', photo: sampleBanner('#3a1450', '#ff9a4d'), icon: sampleIcon('#ff9a4d', 'DC'), name: 'Port Gellhorn Drag Club', addr: '203.0.113.3:7788', sub: 'quarter-mile races · leaderboard', mode: 'races', players: 16, slots: 16, ping: 112, locked: true }),
      pub({ id: 'grass', icon: sampleIcon('#7a5cff', 'GS'), version: '0.2.8-beta.7', name: 'Grassrivers Survival', addr: '198.51.100.2:7788', sub: 'swamp · survival', mode: 'Survival', players: 22, slots: 40, ping: 148 }),
      pub({ id: 'nights', name: 'Vice City Nights', addr: '198.51.100.1:7788', sub: 'serious roleplay · waiting list', mode: 'rp', players: 20, slots: 64, ping: 203 }),
      { id: 'local', name: 'Test server', addr: '127.0.0.1:7799', sub: '127.0.0.1:7799 · this PC', mode: 'free', players: 3, slots: 8, ping: 0, recent: true, local: true, from: 'scan' },
      pub({ id: 'keys', name: 'Keys Cruisers', addr: '198.51.100.22:7788', sub: 'no answer since yesterday', mode: 'free', players: 0, slots: 32, ping: null, fav: true, from: 'fav' }),
      { id: 'old', name: '198.51.100.90:7788', addr: '198.51.100.90:7788', sub: '198.51.100.90:7788 · internet', mode: 'free', players: 0, slots: 0, ping: null, recent: true, from: 'recent' },
    ];
    const publicList = kind === 'offline' ? { open: true, tried: true, count: 0, error: 'Could not resolve host: masterlist.vimp.app' } : { open: true, tried: true, count: servers.filter((x) => x.public).length, error: null };
    if (kind === 'offline') servers.forEach((x) => { x.public = false; });
    return { servers, publicList, current: '0.2.8-beta.5' };
  }
  function sampleState() {
    if (!st.sample) st.sample = sampleData();
    const d = st.sample;
    // ?setup: a first run, with the quick setup.
    if (st.sampleSetup == null) st.sampleSetup = new URLSearchParams(location.search).has('setup');
    window.vidino.state({ profile: 'Alex', setup: st.sampleSetup, settings: { language: st.sampleLang ?? I18N.pref, name: 'Alex', update_channel: (st.update || {}).channel || 'stable', ingame: { debug: '0', tag_range: '150', ui_scale: '1', voice: '1', voice_mode: 'ptt', voice_volume: '1', mic_gain: '1', voice_input_device: 'mic-2', voice_output_device: '', trace: '', trace_level: 'info', trace_snapshot_hz: '', trace_legacy_log: '1', trace_csv: '', car_copies_max: '96', stand_heading_deg: '6', jump_turn_pause_ms: '300', order_budget: '16', jump_vz_air: '1.2', duck_drop_m: '0.28', chat_lines: '7', chat_lines_typing: '12', chat_key: 'Enter', players_key: 'F3', voice_key: 'N', menu_key: 'F2', console_key: 'F8', debug_key: 'F11', scoreboard_key: 'F4', map_key: 'DOWN', big_map_key: 'none', weapon_pickup_key: 'E', weapon_drop_key: 'none', passenger_key: 'G', point_key: 'K'} },
      // ?client=missing (or other, changed, absent): the footer's word for the client.
      ...((c) => (c ? { game: 'DinoLauncher', client: `vidino.asi ${c === 'missing' ? 'missing, installs on Connect' : c}`, vicehook: c === 'missing' ? 'missing, installs on Connect' : 'ready', clientParts: [{ name: 'ViceHook', state: c === 'missing' ? 'missing' : 'ready' }, { name: 'vidino.asi', state: c }] }
        : { game: 'DinoLauncher', client: 'vidino.asi ready', vicehook: 'ready', clientParts: [{ name: 'ViceHook', state: 'ready' }, { name: 'vidino.asi', state: 'ready' }] }))(new URLSearchParams(location.search).get('client')),
      host: { name: "Alex's server", port: 7788, lan: false, max: 32, password: '', spawn: '-2283.9,-5936.5,2.9,0', defaultSpawn: '-2283.9,-5936.5,2.9,0', resources: '',
        ensure: ['chat', 'hello'], convars: [['game_mode', 'freeroam']], path: 'C:\\Users\\alex\\AppData\\Roaming\\VI-DINO\\server\\server.cfg', saved: true,
        resdir: 'C:\\Users\\alex\\AppData\\Roaming\\VI-DINO\\server\\resources', available: ['chat', 'hello', 'pma-voice', 'spawnmanager'],
        tickHz: 20, range: 300, advanced: { tickHz: [10, 20, 30], range: [50, 300, 1000] } },
      hosting: null, publicList: d.publicList, clientVersion: d.current,
      servers: d.servers.map((x) => ({ ...x, otherVersion: !!x.version && !sameVer(x.version, d.current) })).filter((x) => x.fav || x.manual || x.public || x.recent || x.local || x.lan) });
  }
  // GitHub's releases, as the host would list them (?sample=noversions: GitHub does not answer).
  function sampleVersions() {
    const d = st.sample, u = st.update || {};
    const head = { current: d.current, channel: u.channel || 'stable', pin: u.pin || null, dev: false };
    if (new URLSearchParams(location.search).get('sample') === 'noversions') return { ...head, list: [], error: 'GitHub said too many checks from this network; try again in an hour' };
    const list = [6, 5, 4, 3, 2, 1].map((n) => ({ v: `0.2.8-beta.${n}`, beta: true, date: '2026-12-12' }))
      .concat([{ v: '0.2.7', beta: false, date: '2026-12-12' }], [10, 9, 8, 7].map((n) => ({ v: `0.2.7-beta.${n}`, beta: true, date: '2026-12-12' })),
        [{ v: '0.2.6', beta: false, date: '2026-12-11' }, { v: '0.2.5', beta: false, date: '2026-12-11' }, { v: '0.2.4', beta: false, date: '2026-12-10' }]);
    return { ...head, stable: '0.2.7', staging: '0.2.8-beta.6', list };
  }
  // A pretend switch: download, restart, and the new version's state.
  function sampleSwitch(to) {
    const d = st.sample, v = verOf(to) || to, u = st.update || {};
    const channel = to === 'staging' ? 'beta' : to === 'stable' ? 'stable' : u.channel, pin = to === 'stable' || to === 'staging' ? null : v;
    const done = () => {
      d.current = v;
      window.vidino.update({ status: 'current', current: v, mode: pin ? 'notify' : 'auto', channel, pin });
      window.vidino.versions(sampleVersions()); sampleState();
    };
    if (sameVer(v, d.current)) { window.vidino.notice({ kind: 'ok', key: 'toast.version.same', vars: { version: v } }); return setTimeout(done, 100); }
    window.vidino.notice({ kind: 'info', key: 'toast.version.switching', vars: { version: v } });
    let p = 0;
    const tick = () => {
      p = Math.min(1, p + 0.25);
      window.vidino.update({ ...u, status: p < 1 ? 'downloading' : 'restarting', latest: v, progress: p, beta: /-/.test(v) });
      if (p < 1) setTimeout(tick, 300); else setTimeout(done, 700);
    };
    tick();
  }
  // The quick setup on sample data: a folder is the build its name says (dinolauncher, larp, raptor, victory,
  // darner); DinoLauncher knows the game, the others need it picked.
  function sampleSetup(m) {
    const later = (f) => setTimeout(f, 180);
    if (m.cmd === 'setup_scan') {
      later(() => window.vidino.setupFound([{ family: 'larp', build: 'DinoLauncher', label: 'DinoLauncher', root: 'C:\\Games\\DinoLauncher', exe: 'C:\\Games\\DinoLauncher\\DinoLauncher.exe' }]));
    } else if (m.cmd === 'browse' && (m.what === 'larp' || m.what === 'game')) {
      const path = m.what === 'game' ? 'D:\\XboxGames\\GTA VI\\Content\\game_scarlett_master.exe'
        : 'C:\\Larp';
      later(() => window.vidino.picked({ what: m.what, path }));
    } else if (m.cmd === 'setup_check') {
      const p = m.larp.trim(), names = { larp: 'larp', victory: 'VIctory', darner: 'Darner' };
      const fam = /dino|larp|minixs/i.test(p) ? 'larp' : /raptor|victory/i.test(p) ? 'victory' : /darner/i.test(p) ? 'darner' : null;
      let layer;
      if (!p) layer = { ok: false, text: 'No folder yet.', other: null };
      else if (!fam) layer = { ok: false, key: 'su.err.layer', vars: { path: p }, other: null };
      else {
        const exe = fam === 'victory' ? 'victory.exe' : fam === 'darner' ? 'bin\\darner.exe' : /dino/i.test(p) ? 'DinoLauncher.exe' : 'bin\\larp.exe';
        const build = /dino/i.test(p) ? 'DinoLauncher' : /raptor/i.test(p) ? 'VIctory Raptor' : names[fam];
        layer = { ok: true, key: 'su.ok.layer', vars: { build, path: `${p}\\${exe}` }, family: fam, build, label: `${build} · ${p.split('\\').pop()}`, root: p, mods: `${p}\\mods` };
      }
      const first = { ok: false, key: 'su.sum.client.first' };
      const game = !layer.ok ? first : m.game.trim() ? (/\.exe$/i.test(m.game) ? { ok: true, key: 'su.ok.game.picked', path: m.game.trim(), auto: false } : { ok: false, key: 'su.err.game.file', vars: { path: m.game } })
        : /dino/i.test(p) ? { ok: true, key: 'su.ok.game', vars: { path: 'D:\\XboxGames\\GTA VI\\Content\\game_scarlett_master.exe' }, path: 'D:\\XboxGames\\GTA VI\\Content\\game_scarlett_master.exe', auto: true }
        : { ok: false, key: 'su.err.game', vars: { build: layer.build } };
      const client = layer.ok ? { ok: true, key: 'su.ok.client.later', vars: { files: 'ViceHook.dll, vidino.asi', path: layer.mods } } : first;
      const n = m.name.replace(/[=[\];#"]/g, '').trim().slice(0, 24);
      const name = !n ? { ok: false, key: 'su.err.name' } : { ok: true, key: 'su.ok.name', vars: { name: n }, value: n };
      later(() => window.vidino.setupCheck({ seq: m.seq, layer, game, client, name }));
    } else if (m.cmd === 'setup_done' || (m.cmd === 'settings' && m.setup)) {
      st.sampleSetup = false;
      if (m.setup) later(() => window.vidino.notice({ kind: 'ok', key: 'su.saved' }));
    } else return false;
    return true;
  }
  // Resources, on sample data: a pretend hub.
  function sampleHub(m) {
    if (!m.cmd.startsWith('hub')) return false;
    if (!st.sampleHub) {
      const r = (x) => ({ personal: false, official: false, downloads: 0, tags: [], dependencies: [], minVimp: '', installed: null, own: false, ensured: false, size: 120000, ...x });
      st.sampleHub = { base: 'https://resources.vimp.app', tried: true, error: null, busy: false, current: '0.2.9-beta.6', resdir: 'C:\\Users\\you\\AppData\\Roaming\\VI-DINO\\server\\resources', personal: 'C:\\Users\\you\\AppData\\Roaming\\VI-DINO\\personal', resources: [
        r({ name: 'vimp-speedometer', title: 'Speedometer', kind: 'server', summary: 'A sports car speedometer: speed, revs, gear and the car\'s health, bottom right.', official: true, downloads: 412, tags: ['hud'], version: '1.0.5', installed: '1.0.2', ensured: true, cover: '/media/vimp-speedometer/1.0.5/cover.webp' }),
        r({ name: 'oxmysql', title: 'oxmysql', kind: 'server', summary: 'oxmysql\'s API over VI-DINO\'s built-in database: ESX and QBCore resources save without a MySQL server.', official: true, downloads: 380, tags: ['database'], version: '2.0.0-vidino', installed: '2.0.0-vidino', ensured: true }),
        r({ name: 'vimp-trainer', title: 'Trainer', kind: 'server', summary: 'Spawn cars, change the weather and the time, teleport: for your own test server.', official: true, downloads: 290, version: '1.1.0' }),
        r({ name: 'car-dealer', title: 'Car Dealer', kind: 'server', summary: 'Buy and sell cars at Vice City\'s dealerships, saved in the database.', downloads: 57, tags: ['economy'], version: '0.4.1', dependencies: ['oxmysql'] }),
        r({ name: 'neon-hud', title: 'Neon HUD', kind: 'page', personal: true, summary: 'A neon pink overlay for your speed and health. Only you see it.', downloads: 33, tags: ['hud'], version: '0.1.0' }),
        r({ name: 'sunset-theme', title: 'Sunset', kind: 'theme', personal: true, summary: 'Warm orange colours for VI-DINO\'s chat and lists.', downloads: 12, version: '1.0.0', minVimp: '0.3.0' }),
        r({ name: 'chat', title: 'Chat', kind: 'server', summary: 'The classic chat with commands.', downloads: 5, version: '1.0.0', own: true }),
      ] };
    }
    const h = st.sampleHub;
    const find = (n) => h.resources.find((x) => x.name === n);
    if (m.cmd === 'hub') setTimeout(() => window.vidino.hub(h), 300);
    else if (m.cmd === 'hub_info') {
      const x = find(m.name) || {};
      setTimeout(() => window.vidino.hubInfo({ name: m.name, error: null, cover: x.cover || '', homepage: '',
        screenshots: m.name === 'vimp-speedometer' ? ['/media/vimp-speedometer/1.0.5/shot-1.webp'] : [],
        readme: `# ${x.title}\n\n[English](#english) · [Español](#español)\n\n## English\n\n${x.summary}\n\n**Install**\n\n\`\`\`cfg\nensure ${m.name}\n\`\`\`\n\n- Works with \`oxmysql\`\n- Set it in *server.cfg*\n\n## Español\n\nEn español: ${x.summary}\n\n- Funciona con \`oxmysql\`\n\n## License\n\nMIT` }), 400);
    }
    else if (m.cmd === 'hub_install') {
      const x = find(m.name); if (!x) return true;
      h.busy = true; window.vidino.hubJob({ name: m.name, key: 'hub.installing', vars: { title: x.title, version: x.version }, busy: true });
      setTimeout(() => {
        (x.dependencies || []).forEach((n) => { const dep = find(n); if (dep && !dep.installed) { dep.installed = dep.version; dep.ensured = true; } });
        x.installed = x.version; if (!x.personal) x.ensured = true; h.busy = false;
        window.vidino.notice({ kind: 'ok', lines: [{ key: 'toast.hub.installed', vars: { list: `${x.name} ${x.version}` } }, { key: x.personal ? 'toast.hub.personal' : 'toast.hub.ensured' }] });
        window.vidino.hub(h);
      }, 1200);
    } else if (m.cmd === 'hub_remove') { const x = find(m.name); if (x) { x.installed = null; x.ensured = false; } window.vidino.notice({ kind: 'ok', key: 'toast.hub.removed', vars: { name: m.name, path: 'hub-backups' } }); window.vidino.hub(h); }
    else if (m.cmd === 'hub_open') window.open(`${h.base}${m.name ? `/#/r/${m.name}` : ''}`, '_blank', 'noopener');
    return true;
  }
  // ?sample=nonews: no items; ?sample=newsoff: turned off in Settings.
  function sampleNews(m) {
    if (!m.cmd.startsWith('news')) return false;
    const q = new URLSearchParams(location.search).get('sample');
    const items = q === 'nonews' ? [] : [
      { id: 'maintenance-12-20', date: '2026-12-15', until: '2099-01-01', kind: 'maintenance', pinned: true, link: true,
        title: { en: 'Official servers down on Saturday from 10:00 to 12:00 (UTC)', es: 'Servidores oficiales caídos el sábado de 10:00 a 12:00 (UTC)' },
        text: { en: 'We are moving them to a new machine. Your progress is kept.', es: 'Los pasamos a una máquina nueva. Tu progreso se mantiene.' } },
      { id: 'launcher-news', date: '2026-12-14', kind: 'release', pinned: false, link: true,
        title: { en: 'VI-DINO 0.3.1: news in the launcher', es: 'VI-DINO 0.3.1: novedades en el launcher' },
        text: { en: 'This tab shows what is new: releases, events and maintenance.\nTurn it off in Settings > Updates.', es: 'Esta pestaña muestra lo nuevo: versiones, eventos y mantenimientos.\nApágala en Ajustes > Actualizaciones.' } },
      { id: 'race-night', date: '2026-12-10', kind: 'event', pinned: false, link: false,
        title: { en: 'Race night on the official server', es: 'Noche de carreras en el servidor oficial' },
        text: { en: 'Friday 21:00 UTC, Port Gellhorn. Bring a fast car.', es: 'Viernes 21:00 UTC, Port Gellhorn. Trae un auto rápido.' } },
      { id: 'welcome', date: '2026-12-01', kind: 'info', pinned: false, link: false, title: { en: 'Welcome to VI-DINO' }, text: { en: 'Community multiplayer for GTA VI.' } },
    ];
    if (m.cmd === 'news') setTimeout(() => window.vidino.news(q === 'newsoff' ? { off: true, tried: false, error: null, items: [] } : { off: false, tried: true, error: null, items }), 300);
    else if (m.cmd === 'news_open') window.open('https://dinolauncher.lat/vi-dino/', '_blank', 'noopener');
    return true;
  }
  // What the host would do with a message, on the sample data.
  function sample(m) {
    // Connect in the browser: the join panel, then a game that "starts" for three seconds (the .exe opening) and is "in" until 22.6 s.
    if (m.cmd === 'play' || m.cmd === 'direct') {
      const x = st.sample && st.sample.servers.find((v) => v.id === m.id);
      const sess = { addr: x ? x.addr : m.addr || m.id, name: m.serverName || (x && x.name) || m.addr };
      setTimeout(() => { window.vidino.join({ active: false }); window.vidino.session({ ...sess, stage: 'starting' }); }, 2600);
      setTimeout(() => { window.vidino.session({ ...sess, stage: 'ingame' }); }, 5600);
      setTimeout(() => window.vidino.session(null), 22600);
      return;
    }
    console.log('to host:', m);
    if (m.cmd === 'open') { const l = LINKS.find((x) => x[0] === m.link); if (l) window.open(`https://${l[2]}`, '_blank', 'noopener'); return; }
    if (sampleSetup(m)) return;
    if (sampleHub(m)) return;
    if (sampleNews(m)) return;
    const d = st.sample; if (!d) return;
    if (m.cmd === 'settings' && m.language != null) { st.sampleLang = m.language; sampleState(); }
    if (m.cmd === 'copy_invite') { window.vidino.notice({ kind: 'ok', key: 'toast.invite', vars: { link: `https://dinolauncher.lat/unirse/#${m.addr}` } }); return; }
    if (m.cmd === 'versions') { setTimeout(() => window.vidino.versions(sampleVersions()), 500); return; }
    if (m.cmd === 'version_use') return sampleSwitch(m.to);
    // Resume updates: the pin goes, and with auto the newest of the channel installs.
    if (m.cmd === 'update_resume') {
      window.vidino.notice({ kind: 'ok', key: 'toast.unpinned', vars: { version: d.current } });
      window.vidino.update({ ...st.update, pin: null, mode: 'auto', status: 'available' });
      return sampleSwitch((st.update || {}).channel === 'beta' ? 'staging' : 'stable');
    }
    const by = (a) => d.servers.find((x) => x.addr === a || x.manual === a);
    if (m.cmd === 'manual' && m.on === false) { const x = by(m.addr); if (x) x.manual = null; }
    else if (m.cmd === 'manual') {
      const a = m.host.includes(':') ? m.host : `${m.host}:${m.port || 7788}`;
      const x = by(a);
      if (x) x.manual = a; else d.servers.push({ id: a, name: m.name || a, addr: a, sub: `${a} · internet`, mode: 'free', players: 0, slots: 0, ping: null, manual: a, from: 'manual' });
    } else if (m.cmd === 'manual_clear') d.servers.forEach((x) => { x.manual = null; });
    else if (m.cmd === 'recent_remove') d.servers.forEach((x) => { if (m.all || x.addr === m.addr) x.recent = false; });
    else if (m.cmd === 'fav') { const x = by(m.id); if (x) x.fav = m.on; }
    else if (m.cmd !== 'refresh') return;
    setTimeout(sampleState, 150);
  }
})();
