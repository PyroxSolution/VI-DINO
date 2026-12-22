# VI-DINO documentation

Start with the row that describes you. Every document is listed once, under the reader it is mainly written for.

| I want to... | Start here |
|---|---|
| Play on a server | [PLAYING.md](PLAYING.md) |
| Host a server | [HOSTING.md](HOSTING.md) |
| Write a resource (scripts) for a server | [RESOURCES.md](RESOURCES.md) |
| Change VI-DINO itself | [../CONTRIBUTING.md](../CONTRIBUTING.md), then [BUILDING.md](BUILDING.md) |
| Come from VI:MP, as a player, a server owner or an author | [RENAME.md](RENAME.md#if-you-come-from-vimp) |
| See what changed in a version | [releases/](releases/) |

## Players

| Document | About |
|---|---|
| [PLAYING.md](PLAYING.md) | Install, join a server, keys, Stable and Beta, the `vidino` command line |
| [MACOS-INSTALL.md](MACOS-INSTALL.md) | Install and verify a staged macOS development preview |
| [RUNTIMES.md](RUNTIMES.md) | The game layers ("builds") VI-DINO runs under: larp, VIctory, Darner and their forks |
| [SECURITY.md](SECURITY.md) | What VI-DINO does on your PC, antivirus warnings, checking a download, reporting a vulnerability |
| [VOICE.md](VOICE.md) | Voice chat |
| [CONSOLE.md](CONSOLE.md) | The in-game F8 console |

## Server owners

| Document | About |
|---|---|
| [HOSTING.md](HOSTING.md) | From the first start to the Public tab: ports, `server.cfg`, admins, bans, resources, backups |
| [../packaging/server.cfg.example](../packaging/server.cfg.example) | Every setting the server reads, with its default |
| [SERVER-KEYS.md](SERVER-KEYS.md) | Per-server keys: how players' licenses are protected and what to back up |
| [DISCORD.md](DISCORD.md) | Players' Discord accounts on servers: the checked `discord:` identifier, for roles and permissions |
| [MASTERLIST.md](MASTERLIST.md) | Showing a server in the launcher's Public tab |
| [../examples/](../examples/) | Running the server elsewhere: a Pterodactyl egg and a node updater |

## Resource developers

| Document | About |
|---|---|
| [RESOURCES.md](RESOURCES.md) | Resources and scripts: `fxmanifest.lua`, events, exports, the default resources |
| [SERVER-API.md](SERVER-API.md) | Server functions, events, commands, ACE and `server.cfg` convars |
| [CLIENT-API.md](CLIENT-API.md) | Client functions, game helpers and client settings |
| [NATIVES.md](NATIVES.md) | GTA VI natives and the VI-DINO API |
| [NUI.md](NUI.md) | Resource pages (HTML menus and HUDs) |
| [LUA-SDK.md](LUA-SDK.md) | LuaLS autocomplete and side-aware checks for Lua resources |
| [MAPS.md](MAPS.md) | Custom maps: map files (`map` in `fxmanifest.lua`), `CreateObject`, and streamed game files (`stream/`) |
| [JAVASCRIPT.md](JAVASCRIPT.md), [CSHARP.md](CSHARP.md) | JavaScript and C# resources (both off by default) |
| [FIVEM-COMPAT.md](FIVEM-COMPAT.md), [FIVEM-NATIVES.md](FIVEM-NATIVES.md) | What of FiveM works today, counted from the code |

## Contributors to VI-DINO

Rules first: [../CONTRIBUTING.md](../CONTRIBUTING.md), and the technical ones in [RULES.md](RULES.md).

| Document | About |
|---|---|
| [RULES.md](RULES.md) | Where each thing is, how a change and a release get out, what must not be broken |
| [BUILDING.md](BUILDING.md) | Build, install, test, package; the repository layout |
| [MACOS-LAUNCHER.md](MACOS-LAUNCHER.md) | Build and verify the macOS launcher, native NUI helpers and preview artifacts |
| [PROTOCOL.md](PROTOCOL.md) | Every message on the wire. Read it before touching `proto/` or any networking |
| [SYNC-V2.md](SYNC-V2.md) | The design of the sync: why VI-DINO copies players through natives |
| [SYNC-TEST-CHECKLIST.md](SYNC-TEST-CHECKLIST.md) | What to check in the game for each sync feature, and its switch |
| [STATUS-SUITE.md](STATUS-SUITE.md) | Bot lane selection, evidence captures, and coverage by public sync ID |
| [RECORDING.md](RECORDING.md) | `record` on the server and `vidino-bot --replay`: a bot that drives (or walks) the way you did |
| [RELOAD-SYNC-VALIDATION.md](RELOAD-SYNC-VALIDATION.md) | Reload and held item identity, expected skips, and two-client test steps |
| [ROADMAP.md](ROADMAP.md) | What is planned next (Now, Next, Later) |
| [SYNC-STATUS.md](SYNC-STATUS.md) | How far the sync has got, situation by situation |
| [ENGINE-ADDRESSES.md](ENGINE-ADDRESSES.md) | Every fixed game address the client depends on, and how each is checked |
| [NATIVE-HUNT.md](NATIVE-HUNT.md) | Finding what an unnamed native does: ViceHook's tracer and `tools/native_hunt.py` |
| [TRACE.md](TRACE.md) | The client's trace channel (logs and sync snapshots as JSONL) |
| [NETBENCH.md](NETBENCH.md), [NETBENCH-PHASE0.md](NETBENCH-PHASE0.md) | The network benchmark and its first report |
| [UI.md](UI.md), [IDENTITY.md](IDENTITY.md) | The in-game interface and the visual identity (logo, palette, typefaces) |
| [TRANSLATING.md](TRANSLATING.md) | Adding or fixing a launcher language |
| [UPDATES.md](UPDATES.md) | The updater, the Stable and Beta channels, how a release is made |
| [INSTALLER.md](INSTALLER.md) | The Windows installer and `vidino://` links |
| [RENAME.md](RENAME.md) | VI-DINO is based on VI:MP: from which commit, both on one PC, the names and services of VI:MP it uses |
| [NEWS.md](NEWS.md) | The launcher's News tab and where its items come from |
| [notes/](notes/README.md) | Design notes and research. Dated, not kept up to date |

## Keeping this folder tidy

- **One topic, one file, listed here.** A new document gets a row in the right table above in the same change.
- **Files keep their names.** Code comments, release notes and links people have shared point at
  `docs/<NAME>.md`. Do not rename or move a reference document; add to it or replace its content.
- **Generated files are not edited by hand:** `NATIVES.md`, `natives-named.json` and `natives-unnamed.json` come
  from `tools/gen_docs_catalog.py`, and `FIVEM-NATIVES.md` from `tools/compat_report.py`.
- **`releases/` is history.** One file per version, read by the release workflow as the release's notes. Never
  edit the notes of a version that is already out. (Those up to 0.3.7-beta.1 are VI:MP's releases:
  [RENAME.md](RENAME.md).)
- **Notes that explain a past decision** go to [notes/](notes/README.md), not here. A note nobody needs any more
  is deleted: git keeps it.
- Everything is in English.
