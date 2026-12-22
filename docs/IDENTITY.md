# The VI-DINO identity

The multiplayer is called **VI-DINO**. This document defines how it looks: the name, the logo and the mascot are the
same everywhere. The launcher's window, the web page and the brand images are in graphite, orange and cream, described in
[The window](#the-window); the overlay in the game has a palette of its own, below.

| What | Where |
|---|---|
| Brand sheet and banner | `design/brand.html`, `design/banner.html` (images in `design/screenshots`) |
| The icon, in every place it is used | `cli/vidino.ico` (`vidino.exe`, its window, the installer), `launcher/art/logo.webp`, `web/public/icon-*.png`, `web/public/art/logo.webp`: all made from `design/art/source/mark.webp` by `design/art/icons.cjs` |
| The brand's colours and type for HTML | `design/vidino.css` |
| The same colours, and the overlay drawing code | `client/ui_kit.h` |
| The window, with data and keyboard | `launcher/index.html`, `launcher.css` (its colours and type are at the top), `app.js` |
| The window's and the page's illustrations | `launcher/art`, `web/public/art`, both made from `design/art/source` by `design/art/export.cjs` |
| The web page | `web/` ([web/README.md](../web/README.md)) |
| Fonts and their licences | `assets/fonts`, `assets/fonts/LICENSES.md` |

To redo an image: `sh design/shot.sh banner.html 1280 640` or `sh design/shot.sh brand.html 1600 1000`; the icon:
`node design/art/icons.cjs`. To take the pictures of the window again, the README's and the web page's, after a change of
its look: `node design/shots.mjs` (it uses the real page with sample servers).

`design/screenshots/ingame.png` is a picture of the game taken with VI:MP. Only its connection badge was
redrawn, with `ui_preview`, to show today's logo: take a new one the next time several players are together.

## Brand

- **Name:** VI-DINO, always in capitals and with the hyphen, never split between two lines. In file names and commands
  it is `vidino`. It is based on VI:MP, another project with a name and a look of its own: [RENAME.md](RENAME.md).
- **Mascot:** a little orange T-rex in sunglasses and a headset, of the same family as DinoLauncher's, which has neither.
  Each lens has one slanted orange bar. Every new picture of it is made with `design/art/source/mark.webp` as the
  reference, so it is always the same character.
- **Icon:** the mascot's head over a sunset in four flat bands, on a rounded tile. Up to 40 px the head is bigger.
- **Logo:** Barlow Condensed Black Italic, with a hyphen that is a thick bar slanted like the letters: orange in the
  window's colours, half flamingo and half aqua in the overlay's. On a coloured background everything goes in a single ink,
  as in the game. The "VI" in bands is for covers only. Where the text is set in Figtree (the side menu, the page), the
  name is "VI-" in cream and "DINO" in orange.
- **The stripe:** three slanted bands in a 5 : 2 : 1 ratio: flamingo, sunset and aqua over the panels of the overlay;
  orange, light orange and cream in the brand images.
- **Shapes** (the overlay): sharp rectangles with one end slanted 12 degrees, like the italic of
  the logo. No rounded corners, no frosted glass, no gradients (except darkening a photo so text reads on it).

## Palette

The overlay's. The window's own colours are [below](#its-look).

| Name | Hex | Use |
|---|---|---|
| Night 0 to 3 | `#0B0914` `#131022` `#1C1730` `#2A2344` | backgrounds, from deepest to highest |
| Flamingo | `#FF4F8B` | the accent: selection, main button, focus |
| Sunset | `#FF9A4D` | second accent; in game, "armed" |
| Aqua | `#27D3C3` | third accent; arrival notices |
| Sun | `#FFD166` | yourself, favorites |
| Sand | `#FFF3E4` | text |
| Mist | `#A99FC2` `#6F668C` | secondary text |
| OK, Warning, Danger | `#3EE0A1` `#FFC247` `#FF5A3C` | health, ping and connection |

Flamingo never means an error: the danger red leans orange so the two are not confused.

## Typography

- **Barlow Condensed** (SemiBold, Bold, ExtraBold, Black Italic): the logo, and the whole overlay (headings, spaced
  capital labels, figures).
- **Barlow**: small labels of the brand images.
- **Mr Dafoe**: only the "multiplayer" signature under the logo.
- **Figtree** (ExtraBold, Medium) and **Inter** (Regular to Bold): the window and the web page, titles and everything
  else.

All of them are under the SIL Open Font License 1.1.

## The overlay

ViceHook only draws rectangles, text in Segoe UI, and images. To use our own typeface and the slanted shapes,
`ui_kit.h` draws each string and each shape once with GDI+ into a small PNG (`%TEMP%\vidino-ui\<pid>`) and hands it to
ViceHook as a texture. The fonts are embedded in `vidino.asi` (`ui_fonts.rc`), so installing it does not change.

- A new string is drawn the first time it appears (up to 24 per frame); for that frame it shows in Segoe UI.
- ViceHook never frees textures. There is a cap of 6000 per session; past it, new strings show in Segoe UI. A long
  chat would reach it: before building chat, ViceHook needs a `drawText` that takes a font, or a way to free
  textures.
- `build\client\Release\ui_preview.exe <background.jpg> <out.png> [width height] [scene]` draws the same interface
  over an image, without the game (scene 0: everything; 1: connecting; 2: no answer; 3: refused).
- The chat and its input line are drawn (`kit::chatLine`, `kit::chat`) but nothing feeds them yet: the protocol has
  no chat message.

## The window

### Its look

Warm graphite, one vivid orange and cream: soft cards on a dark frame, with matte 3D illustrations. It is DinoLauncher's
look, and the web page uses the same.

- **Frame:** a side menu (272 px: brand and version, the player's profile, the pages, the state of the game, the
  community links), a bar on top (where you are, search, the window's buttons) and a floating bar at the bottom with
  what can be done now: Connect, Save, Start.
- **Colours:** frame `#1f1e1d`, page `#262624`, cards `#30302e`, lines `#42413d`; text `#f5f4ee`, `#bfbdb2` and
  `#9c9a90`. Orange `#ff5e06` is for the main button, what is selected and the focus; text in orange is `#ff9457`, which
  reads on a card. A second button is cream (`#f5f4ee` with dark text), the others only have a line. Green, amber and
  red are for states alone.
- **Shapes:** rounded corners (cards 20 px, buttons and fields 10 to 14), thin lines, soft shadows, and a faint orange
  glow behind an illustration. The two slanted orange bars over a title are what is left of the stripe.
- **Type:** Figtree ExtraBold for titles, Inter for everything else.
- **Icons:** drawn with a line of 1.8 on a 24 px square, in the sprite at the top of `launcher/index.html`.
- **Illustrations:** charcoal, orange and warm white, like clay. Their masters are in `design/art/source`, and
  `design/art/export.cjs` writes the files both pages use. They are generated: no game picture, logo or character in
  them. The mascot is in the page's first picture and in the community's.
- **Movement:** short (0.15 to 0.4 s), and none when the system asks for less.

### How it works

`launcher/` is the whole window: a list with search, filters, favorites, server detail, direct connect, and keyboard
control (arrows, Enter, Ctrl K). It does nothing on its own: it talks to the program that shows it.

- The program calls `window.vidino.state({ profile, game, client, vicehook, servers })`, `window.vidino.server({ id, ... })`
  when one changes, and `window.vidino.notice({ kind: 'ok'|'bad'|'info', text, key, vars, lines })` for a short notice
  (`lines`: `[{ key, vars, text }]`, when it is several sentences). A server
  has: `id, name, addr, sub, place, mode, language, players, slots, ping (null: no answer), fav, recent, local, locked,
  photo, description, about, resources[], who[]`. `description` is the server's own words; `about` (`{ key, vars, text }`)
  is what the launcher says when the server gives none, and `place` (`pc`, `lan` or `internet`) is where it is.
- A line of the program's that has a `key` (a notice, a check of the quick setup, a step of the join screen) is worded by
  the page in the player's language, from `launcher/locales` with its `vars`; its `text` is the same line in English
  ([TRANSLATING.md](TRANSLATING.md)).
- The window sends `{cmd:'play', id}`, `{cmd:'direct', addr}`, `{cmd:'fav', id, on, name}`, `{cmd:'copy', text}`,
  `{cmd:'win', what}` (`min`, `max`, `close`, `drag`), `{cmd:'host_save', name, port, lan, max, password, spawn, resources,
  ensure, convars, start}` (ensure and convars as lines), `{cmd:'host_stop'}`, `{cmd:'open', link}` (`site`, `discord`, `github`,
  `vimp`: the links under the side menu, opened in the browser; the program has the addresses and opens nothing else),
  `{cmd:'refresh'}` and `{cmd:'ready'}`, through
  `window.ipc.postMessage(JSON)` when there is one (wry), else `chrome.webview.postMessage`.
- Opened in a browser, it uses sample data.

`vidino.exe` with no command shows it (`cli/src/window.rs`: wry and tao, a frameless WebView2 with the page and the fonts
inside the exe). It lists the saved servers (favorites), the ones on this PC (ports 7700 to 7999 and 17900 to 17999),
the ones on the local network that answer a broadcast on 7788, and recent ones. Connect runs `vidino play <addr> --name
<profile>` (with `--password` for a locked server). "Host server" opens a screen that edits a FiveM-style
`server.cfg` beside config.ini (`server\server.cfg`, resources in `server\resources`) and runs `vidino-server --cfg` with
it until the window closes; `state.host` is that file, `state.hosting` the running server with the end of its log. `VIDINO_UI_DIR=<repo>` serves the page
from disk while working on it, `VIDINO_UI_DEVTOOLS=1` opens the inspector (debug builds), and `VIDINO_UI_EVAL=<js>` runs a script once
after the first list (for tests).

Settings edits the `[vidino]` keys of config.ini: `language`, `name`, `larp`, `runtime`, `game` (Browse opens Windows'
file picker), `auto_update` and `update_channel`. Graphics, controls and intro movies are not there: the game takes them
from the layer's own settings (larp's F10 menu, settings.ini). Older launchers' `resolution`, `upscaler`, `quality`,
`fg`, `controls` and `skip_intro` keys are ignored and dropped on the next save. The profile menu (top of the side
menu) keeps the names in `[profiles]`: picking one sets `name`, typing a new one adds
it. The page sends `{cmd:'settings', language, name, larp, runtime, game, auto_update, update_channel, <in-game keys>}`,
`{cmd:'profile', name, remove}` and `{cmd:'browse', what}`; the host answers a pick with `window.vidino.picked({ what,
path })`.

Quick setup: on the first run (`state.setup` is true while config.ini has no `setup` key and no game layer works) the
window covers itself with a wizard of four steps: the folder of the build (DinoLauncher, larp, VIctory, Darner...: VI-DINO
finds out which one it is), the game, the name, and a summary. Each step gets a tick when the host finds what it needs:
the page sends `{cmd:'setup_check',
seq, larp, game, runtime, name}` a moment after each change and the host answers `window.vidino.setupCheck({ seq, layer,
game, client, name })`, each `{ ok, text, key, vars, ... }`, without saving anything. `{cmd:'setup_scan'}` looks for builds in
folders named like one (on local disks, their Games folder, the desktop, Downloads, Documents) and answers
`window.vidino.setupFound([{ family, label, root, exe }])`; `{cmd:'browse', what, runtime}` narrows the picker to that
build's program. Save sends `settings` with `setup:'done'`; Skip sends `{cmd:'setup_done'}`. Settings has "Run quick
setup" to open it again.
