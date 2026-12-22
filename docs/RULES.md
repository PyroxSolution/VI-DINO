# The rules of this repository

Where everything is, how a change gets in and what must not be broken. Start at [CONTRIBUTING.md](../CONTRIBUTING.md), which
says the same in fewer words; when the two differ, this file wins and the other one has a bug.

VI-DINO is a community multiplayer for GTA VI on PC: a dedicated server, a client plugin in each game (`vidino.asi`),
and a launcher (`vidino.exe`). Scripts are resources in FiveM's model (`fxmanifest.lua`, `server.cfg`, events,
exports). It is based on VI:MP ([RENAME.md](RENAME.md)). It is a fan project: never add game files, dumped game
code or Rockstar / Take-Two assets.

## The rules in one screen

- **English everywhere:** code, comments, commits, docs, pull requests, release notes.
- **Branch from `develop`, pull request into `develop`.** Never from or into `main`.
- **Never bump the version** unless you were asked to cut a release: a version change on `develop` or `main`
  publishes a release.
- **[Conventional Commits](https://www.conventionalcommits.org/):** `feat(client): ...`, `fix(server): ...`,
  `docs: ...`, `chore: ...`.
- **Commit with a GitHub noreply address** (`<id>+<login>@users.noreply.github.com`), never a personal email.
  Check `git config user.email` before the first commit.
- **Before testing:** `git submodule update --init` (the server's tests read `server-data/`).
- **No loose `vidino.ini` keys:** every client option is settable in the launcher's Settings
  ([Client options](#client-options)).
- **A resource's settings live in that resource:** in a config file inside its folder (`config.lua`), never in a
  `vidino_*` convar of the core ([Resource options](#resource-options)).
- **Old clients and servers keep working:** new wire messages go behind a `HELLO_<feature>` handshake (section 4).
- **Never guess** a game native, hash or address. Check it.
- **Sync changes say which situation:** `Sync: F9, V5` in the pull request, only when it touches the sync.
- **Docs move with the code**, and a new document gets a row in `docs/README.md`.
- **Report what you really tested.** If you could not run something (the game, Windows), say so in the pull
  request instead of implying it passed.

## 1. Where things live

| Repo | What it holds |
|---|---|
| `PyroxSolution/VI-DINO` (this one) | The core, below |
| `VI-MP/VI-MP` | VI:MP, the project this one is based on. Not ours |
| `VI-MP/server-data` | The example server and the default resources (chat, playerlist, playernames, playerblips, pvp, admin...). A git submodule here, at `server-data/`. VI:MP's |
| `VI-MP/masterlist`, `VI-MP/resources` | The public server list the launcher reads and the resource hub: services of VI:MP that VI-DINO uses ([RENAME.md](RENAME.md#services-of-vimp)) |

This repository's address is written in many files. `node tools/repository.mjs` says which one it is, and
`node tools/repository.mjs OWNER/NAME` changes it everywhere.

| Folder | What it is |
|---|---|
| `client/` | `vidino.asi`, the in-game client: a ViceHook plugin in C++ (MSVC). Windows only |
| `server/` | `vidino-server` (Rust): players, culling, snapshots, the Lua / JS / C# hosts |
| `proto/` | The wire protocol (Rust). `client/wire.h` is the same protocol in C++: they change together |
| `cli/` | `vidino.exe` (Rust): the launcher window, the `vidino` command line, the updater. Windows only |
| `launcher/` | The launcher's page (HTML, CSS, JS, `locales/`), shown by `vidino.exe` in WebView2 |
| `web/` | A static page that presents VI-DINO, with the launcher's look. `node web/build.mjs` writes `web/public/`, the folder to upload; run it again when the version changes |
| `bot/` | `vidino-bot`, fake players for tests |
| `dotnet/` | The C# API for resources |
| `server-data/` | Submodule, VI:MP's. To change a default resource: a pull request to `VI-MP/server-data`, then move the pointer here (or fork it and change `.gitmodules`) |
| `packaging/` | What a release adds: `server.cfg.example`, `README-RELEASE.txt`, `installer.iss`, and for the server-only archives `README-SERVER.txt`, `start-server.*`, `server-resources.txt`, `server-names.txt` |
| `tools/` | Build, install, fetch dependencies, package a release, netbench, test scripts, doc generators |
| `testdata/`, `examples/` | Test servers and recordings; other ways to run the server (Pterodactyl) |
| `docs/` | Documentation, indexed in `docs/README.md`. `docs/releases/` holds the notes of every release |

Docs to open before you work in an area:

- `docs/BUILDING.md`: build, test, what runs on Linux and what needs Windows.
- `docs/PROTOCOL.md`: every message on the wire. Read it before touching `proto/`, `server/` or `client/` networking.
- `docs/HOSTING.md`: running a server.
- `docs/SECURITY.md`: what the launcher and the client trust, and why.
- `docs/UPDATES.md`: how releases and the updater work.
- `docs/RENAME.md`: where VI-DINO comes from, how it lives beside VI:MP, and the names and services of VI:MP it uses.
- `docs/ENGINE-ADDRESSES.md`: every game address the client uses. Nothing in `client/` may use one that is not there.
- `docs/NETBENCH.md`, `docs/TRANSLATING.md`, `docs/CONSOLE.md`: the network benchmark, launcher languages, the F8 console.

## 2. How a change gets in

1. Branch from `develop`. Never from `main`, never straight to `main`.
2. Make the change with tests where the code has them. `git submodule update --init`, then
   `cargo test --release`. On Linux only `proto`, `server` and `bot` build
   (`cargo test --release -p vidino-proto -p vidino-server -p vidino-bot`); the client and the launcher need Windows.
   A pull request runs `.github/workflows/test.yml`: those Linux tests, the client's file report test, and the
   launcher's tests on Windows. Nothing runs the game: say what you tested there, and what you did not.
3. A new feature is on by default and has no on/off switch, not even a "test" one: if the tests in the game show it
   is bad, it is discarded. Only numbers that really tune something (a range, a rate, a limit) are settings, with a
   sensible non-zero default: a `vidino_*` convar for the server (documented in `packaging/server.cfg.example`), a
   launcher setting for the client (below). Say in the pull request which numbers can be tuned. Old clients and servers
   are protected by the `HELLO_<feature>` handshake (section 4), not by switches.
4. Update the docs the change touches, in the same change. A change that moves a situation of
   `docs/SYNC-STATUS.md` also changes its row there and says so in the pull request description with a
   `Sync: F9, V5` line (optional for anything else; `tools/sync_tag.py` labels the pull request and rejects an
   ID that is not in the list).
5. Open a pull request into `develop`, without changing any `version`. Fill in the template.

Once a change is merged into `develop`, the VI-DINO team builds it, tests it in the game and puts it in a release.

### Client options

Players never edit `vidino.ini` by hand, so a key that exists only there is not accepted. A client option needs all
four:

1. The key, read in `client/vidino.cpp` (`g_cfg`), and described in `client/vidino.ini.example`.
2. A row in `GAME_SETTINGS` in `cli/src/window.rs` (the key and its default), so the launcher reads and writes it.
3. A row in `GAME()` (everyday options) or `ADVANCED()` (everything else, including experiments) in
   `launcher/app.js`.
4. Its label `game.<key>`, and `game.<key>.hint` when it needs one, in `launcher/locales/en.json`. Other languages
   fall back to English (`docs/TRANSLATING.md`).

Add as few as possible, and never one that only turns a feature on or off (see step 3 of section 2). Prefer a
good default to an option, and prefer a server convar (`setr`, which the server sends to its players) when the
server should decide a real setting. An existing on/off switch is debt: when you touch its feature, make the
feature always on and remove the switch, its launcher row and its docs in the same change.

### Resource options

Everything that belongs to one resource (chat, playerblips, voice, a game mode...) is set in a config file inside
that resource's folder: `config.lua` with a `Config` table, loaded with `shared_script 'config.lua'` (see
`server-data/resources/playerblips` and `vimp-speedometer`). Not in `server.cfg`, not in a `vidino_*` convar, not in
`vidino.ini`. A server owner turns the feature off by not starting the resource, and changes it by editing that file
and `restart <resource>`.

When the core has to act on such a setting (the server or the client does the work), the core exposes a function
and the resource's script hands its `Config` value to it at start, like `VidinoSetGlobalBlips(Config.Global)` in
`playerblips/server.lua`. Guard the call (`if VidinoSetGlobalBlips then ... end`) so the resource still loads on an
older server. A `vidino_*` convar that only configures what one resource does is debt: when you touch it, move it into
that resource's config file and make the server ignore the old convar with a log line.

### Commits and pull requests

- Conventional Commits, one logical change per commit. Scopes are the folders (`client`, `server`, `proto`, `cli`,
  `launcher`, `bot`, `tools`).
- The author's email is a GitHub noreply address. Never commit with, or write anywhere in the repository, a
  maintainer's or contributor's personal email.
- Do not rewrite the history of `develop` or `main`, and do not push to either directly unless a maintainer asked
  for exactly that.
- A pull request says what changed, why, what was tested and how, and what was not tested.

## 3. How a release comes out

Releases are made by the VI-DINO team. Contributors do not bump versions unless a maintainer asks for a
release.

1. Set the same `version` in `cli/Cargo.toml`, `server/Cargo.toml`, `bot/Cargo.toml` and `proto/Cargo.toml`,
   and update `Cargo.lock` to match.
2. Run `cargo test --release --workspace`, and add the notes as `docs/releases/v<version>.md`, in English.
3. Push. `.github/workflows/release.yml` runs when `version` in `cli/Cargo.toml` changes on `develop` or `main`.
   It runs the tests, makes the tag `v<version>`, builds, and publishes the zip, the installer
   (`VI-DINO-Setup-v<version>-windows-x64.exe`) and `SHA256SUMS.txt` as a GitHub release.

| | Version | Pushed to | Published as | Who gets it |
|---|---|---|---|---|
| **Beta** | `0.4.0-beta.1` (any `-` suffix) | `develop` | a pre-release | players on the Beta channel |
| **Stable** | `0.4.0` | `main` first, then `main` is merged back into `develop` | the latest release | everyone |

A stable release is `develop` (or the beta that was tested) brought into `main` with the version bumped. Push it
to `main` first so the workflow tags that commit, then merge `main` into `develop`.

## 4. Rules that must not be broken

**The updater's trusted repos.** Installed launchers only download updates from the GitHub releases of the repos
listed in `cli/src/update.rs` (`REPO`, the one asked, and `REPO_OLD`, `REPO_MOVED`, `REPO_FINAL`, the names of VI:MP's;
checked by `trusted_url`). Do not remove names from that list, and do not rename or move this repo without adding
the new name to it in a release first: GitHub redirects the old name only while nobody makes another repo with it. Never
create a repo with a name another project had (`bcortezf/VI-MP`): it would break the updates of its old versions.

**VI-DINO meets VI:MP** (`vimp` in file names): its players, servers and resources, and its launcher on the same PC. The
names of VI:MP in the code are there on purpose: `docs/RENAME.md` lists each one and why it has to answer. Never replace
them, never use one for something new, and never move, change or delete a file of VI:MP's on a player's PC.

**The installer's AppId never changes.** `AppId` in `packaging/installer.iss` is how Windows knows VI-DINO is
installed (`cli/src/link.rs` relies on it too). A new AppId would install a second copy next to the old one.

**Old clients keep working.** Players and servers do not update at the same time, so every protocol change must
work against the previous version on the other side. The way to do that is the handshake. A game joins with
HELLO and the server answers WELCOME. After that, each side announces what it can do with a `HELLO_<feature>`
message (`HELLO_CHAT`, `HELLO_COMBAT`, `HELLO_WORLD` and so on, listed in `docs/PROTOCOL.md`). A side only sends
the new messages of a feature once the other side has said that `HELLO_<feature>`. A side that does not know a
message ignores it. So a new feature needs:

- its own `HELLO_<feature>` message, sent after WELCOME;
- the server keeping the old behaviour for a client that never said it, and the client doing the same for a
  server that never answered;
- the change written into `docs/PROTOCOL.md`.

Do not change the layout of an existing message. Add new fields at the end, or add a new message. The protocol
version in HELLO is raised only for a change old clients cannot survive, and then they are refused with a
message telling them to update.

**Other rules.** The code is GPL-3.0-or-later; code ported from elsewhere is credited in `THIRD_PARTY.md` in the
same change. Secrets (tokens, Cloudflare ids, client secrets) never go into a file, a commit or a PR. Never add
game files, dumped game code or Rockstar / Take-Two assets.

## 5. The C++ client

- **A native is checked before it is called:** its name, hash and argument types, in ViceHook's `sdk/inc/natives.h`.
- **Game calls go under SEH** (`__try` / `__except`) in small helpers that take plain values or handles: MSVC refuses
  `__try` (`C2712`) in a function that makes C++ objects with destructors, such as `std::vector` or `std::string`.
- **Each sync subsystem logs one summary line every 60 seconds** with its counters (sent, received, applied, errors), so
  what happened in a game can be read in `vidino.log`.
- **`proto/` and `client/wire.h` say the same:** a change of the wire in `proto/src/lib.rs` or `proto/src/blob.rs` is made in
  `client/wire.h` too, and covered by `cargo test -p vidino-proto` and `wire_test`.

## 6. Adding a sync feature, step by step

1. **The wire** (`proto/src/lib.rs`, `proto/src/blob.rs`, `client/wire.h`): a new `NODE_*`, `EVENT_*` or `KIND_*` blob, or
   optional fields at the end, so older games and servers go on as before. A `KIND_HELLO_<FEATURE>` when the server has to send
   new messages, or keep something, for the games that know the feature. Round-trip tests in `proto/`.
2. **The server** (`server/src/`): on for whoever said the `HELLO_<feature>`. Limits on reach, rate (`combat::Bucket`) and
   size, so memory does not grow. Tests in the module, and one from end to end in `server/tests/sim.rs`.
3. **The client** (`client/`): runs once the server answered the `HELLO_<feature>`, with the rules of section 5.
4. **The docs:** the messages in `docs/PROTOCOL.md`, what to check in the game in `docs/SYNC-TEST-CHECKLIST.md`, and the
   situation's row in `docs/SYNC-STATUS.md`.

Only a number that really tunes the feature becomes an option (section 2).

## 7. Pending work

Known open items, so you do not start them by accident. Ask the VI-DINO team before picking one up.

- A sync plan for players, vehicles and NPCs, worked through in batches. The first batch is in `develop`; the
  rest is paused.
- Server-controlled time and weather (`vidino_world` and friends): in `develop`, not finished.
- A base save so a server can open the map without each player's own savegame.
- In-game testing of what 0.3.0 brought.
