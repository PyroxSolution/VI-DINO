// VI-DINO's web page: the menu, the section in view, the pictures and the examples' tabs, copying, and what the
// visitor's system is. The page reads and works without it; it asks nothing from any server and keeps one thing, the
// language picked, in the browser.
(() => {
  'use strict';
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const html = document.documentElement;

  // ---- the language: a click is a choice, kept for the next visit ----
  $$('[data-lang]').forEach((a) => {
    // Opened from a folder (file://, or a program's own viewer), a language is a file: nothing answers for a folder.
    if (!/^http/.test(location.protocol) && !a.getAttribute('href').startsWith('#')) a.href = `${a.getAttribute('href')}index.html`;
    a.addEventListener('click', () => {
      try { localStorage.setItem('vidino-lang', a.dataset.lang); } catch { /* private window: it just is not kept */ }
      if (!a.hasAttribute('aria-current')) a.hash = location.hash;
    });
  });

  // ---- the side menu, a drawer in a narrow window ----
  const side = $('#side'), opener = $('.top-menu'), narrow = matchMedia('(max-width: 1099px)');
  const menu = (open) => {
    html.classList.toggle('menu-open', open);
    opener.setAttribute('aria-expanded', open);
    $('.column').inert = open;
    if (open) $('.side-close').focus(); else if (side.contains(document.activeElement)) opener.focus();
  };
  $$('[data-menu]').forEach((b) => b.addEventListener('click', () => menu(b.dataset.menu === 'open')));
  side.addEventListener('click', (e) => { if (narrow.matches && e.target.closest('a')) menu(false); });
  narrow.addEventListener('change', () => menu(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && html.classList.contains('menu-open')) menu(false); });

  // ---- the section in view: its line of the menu, and its name in the bar ----
  const links = new Map($$('[data-at]').map((a) => [a.dataset.at, a]));
  const sections = $$('[data-section]').filter((s) => links.has(s.id));
  let now = 'home', due = false;
  const where = () => {
    due = false;
    // The last one whose top went past the upper third of the window; at the very end, the last one.
    const line = innerHeight * .34, end = scrollY + innerHeight >= html.scrollHeight - 4;
    const byPlace = sections.map((s) => [s.id, s.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]);
    const at = end ? byPlace.at(-1)[0] : (byPlace.filter(([, top]) => top <= line).at(-1) || byPlace[0])[0];
    if (at === now) return;
    links.get(now).removeAttribute('aria-current');
    const a = links.get(now = at);
    a.setAttribute('aria-current', 'true');
    $('#crumb').textContent = a.textContent.trim();
    $('#crumb-ico use').setAttribute('href', $('use', a).getAttribute('href'));
  };
  const soon = () => { if (!due) { due = true; requestAnimationFrame(where); } };
  addEventListener('scroll', soon, { passive: true });
  addEventListener('resize', soon);
  soon();

  // ---- tabs, moved with the arrows too ----
  const tabs = (list, pick) => {
    const go = (t, focus) => {
      list.forEach((x) => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; });
      if (focus) t.focus();
      t.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      pick(t, list.indexOf(t));
    };
    list.forEach((t, i) => {
      t.addEventListener('click', (e) => { e.preventDefault(); go(t); });
      t.addEventListener('keydown', (e) => {
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: list.length - 1 }[e.key];
        if (to != null) { e.preventDefault(); go(list[(to + list.length) % list.length], true); }
        if (e.key === ' ') { e.preventDefault(); go(t); }
      });
    });
  };
  const show = $('[data-show]'), frame = $('.frame', show), picture = $('img', frame), caption = $('figcaption', show);
  tabs($$('[role="tab"]', show), async (t) => {
    const src = t.getAttribute('href');
    if (frame.getAttribute('href') === src) return;
    frame.href = src;
    $('#shot').setAttribute('aria-labelledby', t.id);
    $('b', caption).textContent = t.textContent;
    $('span', caption).textContent = t.dataset.text;
    // The new picture is ready before the old one goes.
    frame.classList.add('wait');
    const next = new Image(); next.src = src;
    await next.decode().catch(() => {});
    if (frame.getAttribute('href') !== src) return;
    picture.src = src; picture.alt = `${t.textContent}. ${t.dataset.text}`;
    frame.classList.remove('wait');
  });
  // The others are fetched once the first one is on screen.
  new IntersectionObserver((seen, me) => {
    if (!seen.some((x) => x.isIntersecting)) return;
    me.disconnect();
    $$('[role="tab"]', show).slice(1).forEach((t) => { new Image().src = t.href; });
  }).observe(show);
  $$('[data-tabs]').forEach((box) => {
    const panels = $$('pre', box);
    tabs($$('[role="tab"]', box), (t, i) => panels.forEach((p, n) => p.toggleAttribute('data-off', n !== i)));
  });

  // ---- a picture, larger ----
  const zoom = $('#zoom');
  frame.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || !zoom.showModal) return;
    e.preventDefault();
    const big = $('img', zoom); big.src = frame.href; big.alt = picture.alt;
    zoom.showModal();
  });
  zoom.addEventListener('click', () => zoom.close());

  // ---- copy an example ----
  $$('[data-copy]').forEach((b) => {
    const label = $('span', b), icon = $('use', b), text = label.textContent;
    let back = 0;
    b.addEventListener('click', async () => {
      const code = $('pre:not([data-off])', b.closest('.code'));
      try { await navigator.clipboard.writeText(code.textContent); } catch {
        // Not allowed to copy (an http page): the text is left selected, ready for Ctrl+C.
        getSelection().selectAllChildren(code); return;
      }
      b.classList.add('done'); label.textContent = b.dataset.done; icon.setAttribute('href', '#i-check');
      clearTimeout(back);
      back = setTimeout(() => { b.classList.remove('done'); label.textContent = text; icon.setAttribute('href', '#i-copy'); }, 1800);
    });
  });

  // ---- "Your PC": what the browser says of its system ----
  const pc = $('#pc'), say = JSON.parse(pc.dataset.texts), ua = navigator.userAgent;
  const system = (navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) ? 'phone'
    : /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : /Linux|X11|CrOS/.test(ua) ? 'linux' : 'other';
  pc.dataset.tone = system === 'windows' ? 'ok' : 'warn';
  $('#pc-state span').textContent = say[system];
  $('#pc-system').textContent = { windows: 'Windows', mac: 'macOS', linux: 'Linux', phone: say['phone.name'], other: say['other.name'] }[system];
  pc.hidden = false;

  // ---- what comes into view appears ----
  const come = new IntersectionObserver((seen) => seen.forEach((x) => {
    if (x.isIntersecting) { x.target.classList.add('seen'); come.unobserve(x.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-in]').forEach((e) => come.observe(e));
})();
