<p align="center">
  <img src="design/screenshots/banner.png" alt="VI-DINO multiplayer: dedicated servers, FiveM-style resources" width="820">
</p>

<p align="center">
  <b>Multiplayer for GTA VI, in the spirit of FiveM and alt:V.</b><br>
  <a href="https://github.com/PyroxSolution/VI-DINO/releases">Download</a> &middot;
  <a href="https://dinolauncher.lat/vi-dino/">dinolauncher.lat</a> &middot;
  <a href="https://discord.gg/KKd2qZfa9u">Discord</a> &middot;
  <a href="docs/README.md">Docs</a>
</p>

VI-DINO lets you play GTA VI (Xbox Series 1.0.2.1, running on PC under DinoLauncher, larp or a similar game layer) with other
people on dedicated servers. Servers run **resources** shaped like FiveM's (`fxmanifest.lua`, `server.cfg`, Lua,
events, exports, state bags), so moving a FiveM server over takes as little work as possible.

VI-DINO is based on **[VI:MP](https://github.com/VI-MP/VI-MP)** and is a project of its own since 2026-12-21: both can be
on one PC, and a player of one can join the other's servers ([docs/RENAME.md](docs/RENAME.md)).

> **Early and experimental.** Expect bugs and back up your saves. VI-DINO is a fan project, not affiliated with
> Rockstar Games or Take-Two Interactive. It contains no game files: you need your own copy of the game.

## Contents

- [What works today](#what-works-today)
- [For players](#for-players): install, play, update
- [For server owners](#for-server-owners): host a server
- [For developers](#for-developers): how it is built, build and test
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Community](#community) · [License](#license) · [Credits](#credits)

## What works today

```text
  [x] Other players walk, drive, aim and shoot in your game; shared NPCs near each player
  [x] Name tags, player list (F3), text chat (Enter), voice chat (hold N, or an open microphone): each on
      while the server runs its resource (chat, playerlist, playernames, voice...)
  [x] Cars: drive, get in as a passenger (G), cars made by resources; PvP rules, dropped weapons
  [x] Lua, JavaScript and C# resources, FiveM-style server.cfg, ACE permissions, kick and ban
  [x] A launcher with public, saved and local servers, Host server, and self-update (Stable / Beta)
  [ ] Most of FiveM's natives and resources: see docs/FIVEM-COMPAT.md
```

The notes of every release are in [docs/releases/](docs/releases/). The latest version is always on the
[Releases](https://github.com/PyroxSolution/VI-DINO/releases) page.

<p align="center">
  <img src="design/screenshots/ingame.png" alt="In the game: other players with their name tags, the player list and the connection badge" width="820"><br>
  <sub>In the game: other players with name tags, the player list (F3) and the connection badge.</sub>
</p>

## For players

**You need** Windows 10 or 11 (64-bit), your own GTA VI 1.0.2.1 and a game layer that already starts it
(DinoLauncher and larp are the tested ones; VIctory, Raptor and Darner should work too, see [docs/RUNTIMES.md](docs/RUNTIMES.md)).

1. Download `VI-DINO-Setup-v<version>-windows-x64.exe` from [Releases](https://github.com/PyroxSolution/VI-DINO/releases) and
   open it (no admin needed). Prefer a plain folder? Take the zip and unzip it anywhere.
2. Open **VI-DINO**. The first time, a quick setup asks for your game layer, its folder and your player name.
3. Pick a server (Public, Favorites, Local...) or type `IP:port` in *Direct connect*, then press **Connect**.
   The launcher installs the client into the game for you and starts it in freeroam.

| Key | In the game |
|---|---|
| `Enter` | Text chat |
| `N` (hold) | Talk (or turn on *Open microphone* in F2) |
| `G` | Get in a car as a passenger |
| `F2` | Settings menu |
| `F3` | Player list |
| `F8` | Console |

<p align="center">
  <img src="design/screenshots/launcher.png" alt="The VI-DINO launcher: the server list and the selected server's details with Connect" width="820"><br>
  <sub>The launcher: the server list and the selected server's details with Connect (sample servers).</sub>
</p>

VI-DINO updates itself. A normal release follows the Stable channel and a test version Beta: pick the one you want in
*Settings > Updates*. All of this in detail, plus playing from a terminal: **[docs/PLAYING.md](docs/PLAYING.md)**. What VI-DINO does
on your PC and why an antivirus may warn: [docs/SECURITY.md](docs/SECURITY.md).

## For server owners

- **Easiest:** press **Host server** in the launcher. It writes a `server.cfg` and runs the server while the window
  is open.
- **Always on:** run `vidino-server --bind 0.0.0.0:7788 --cfg server.cfg` on a PC, a VPS or a panel
  ([Pterodactyl](examples/pterodactyl/)).
- Open port **7788**, both **UDP** and **TCP**.

The full guide, from the first start to the launcher's Public tab (ports, `server.cfg`, admins, bans, resources,
backups): **[docs/HOSTING.md](docs/HOSTING.md)**. Every setting is in
[packaging/server.cfg.example](packaging/server.cfg.example). The default resources (chat, player list, name tags,
blips, admin...) are VI:MP's: they live in [server-data](https://github.com/VI-MP/server-data).

## For developers

```text
         PLAYER'S PC                                     HOST (a PC, a VPS or a panel)

 +-----------------------------+    TCP 7788       +-----------------------------+
 | vidino.exe (cli, launcher)  |------------------>| vidino-server (server/)     |
 |  server list, Connect,      |  info, resources  |  players, culling, snapshots|
 |  Host server, self-update   |                   |  Lua / JS / C# resources    |
 +--------------+--------------+                   +-----------------------------+
                | installs the client                ^             | heartbeat
                v                                    | UDP 7788    v
 +-----------------------------+                     |    +----------------------+
 | GTA VI under DinoLauncher   |<====================+    | masterlist.vimp.app  |
 |  mods\ViceHook.dll          |  poses, events,          | (the Public tab)     |
 |  mods\vidino.asi (client/)  |  chat, voice             +----------------------+
 +-----------------------------+
```

| Folder | What it is | Language |
|---|---|---|
| [`client/`](client/) | `vidino.asi`, the in-game client: a ViceHook plugin | C++ |
| [`server/`](server/) | `vidino-server`, the dedicated server and its scripting hosts | Rust |
| [`proto/`](proto/) | The wire protocol both sides share ([docs/PROTOCOL.md](docs/PROTOCOL.md)) | Rust |
| [`cli/`](cli/) | `vidino.exe`: the launcher window, the `vidino` command line and the updater | Rust |
| [`launcher/`](launcher/) | The launcher's page, shown by `vidino.exe` in WebView2 | HTML, JS |
| [`web/`](web/README.md) | A web page that presents VI-DINO, with the launcher's look: a folder ready to upload | HTML, JS |
| [`bot/`](bot/) | `vidino-bot`, fake players for testing on one PC | Rust |
| [`server-data/`](https://github.com/VI-MP/server-data) | Example server and default resources, VI:MP's (git submodule) | Lua |
| [`dotnet/`](dotnet/) | The C# API for resources | C# |
| [`packaging/`](packaging/), [`tools/`](tools/) | Release files, build, install, fetch and test scripts | |
| [`docs/`](docs/README.md), [`design/`](design/) | Documentation, identity and screenshots | |

Quick start (Windows, with Rust, Visual Studio 2022 Build Tools and CMake):

```bat
git clone --recurse-submodules https://github.com/PyroxSolution/VI-DINO
cd VI-DINO
powershell -ExecutionPolicy Bypass -File tools\fetch-vicehook.ps1 -Dest C:\vicehook
powershell -ExecutionPolicy Bypass -File tools\fetch-opus.ps1
tools\build.cmd C:\vicehook
tools\test-bots.cmd
```

The Rust crates also build and test on Linux (`cargo test --release`). Everything else, from optional
JavaScript and C# support to packaging a release: **[docs/BUILDING.md](docs/BUILDING.md)**.

## Documentation

All documents, sorted by who they are for: **[docs/README.md](docs/README.md)**. The most used ones:

| | |
|---|---|
| Playing | [PLAYING](docs/PLAYING.md) · [SECURITY](docs/SECURITY.md) · [RUNTIMES](docs/RUNTIMES.md) |
| Hosting | [HOSTING](docs/HOSTING.md) · [SERVER-KEYS](docs/SERVER-KEYS.md) · [MASTERLIST](docs/MASTERLIST.md) |
| Scripting | [RESOURCES](docs/RESOURCES.md) · [SERVER-API](docs/SERVER-API.md) · [CLIENT-API](docs/CLIENT-API.md) · [NATIVES](docs/NATIVES.md) · [FIVEM-COMPAT](docs/FIVEM-COMPAT.md) |
| Internals | [BUILDING](docs/BUILDING.md) · [PROTOCOL](docs/PROTOCOL.md) · [UPDATES](docs/UPDATES.md) |

## Contributing

Pull requests are welcome. In short: branch from `develop`, keep everything in English, use
[Conventional Commits](https://www.conventionalcommits.org/), and open the pull request into `develop` without
bumping the version. Read **[CONTRIBUTING.md](CONTRIBUTING.md)** first; the technical rules are in
**[docs/RULES.md](docs/RULES.md)**.

Bugs and ideas go to [GitHub issues](https://github.com/PyroxSolution/VI-DINO/issues). Security problems go privately, as
[docs/SECURITY.md](docs/SECURITY.md) explains. The launcher can be translated into your language:
[docs/TRANSLATING.md](docs/TRANSLATING.md).

## Community

[Discord](https://discord.gg/KKd2qZfa9u) · [dinolauncher.lat](https://dinolauncher.lat/vi-dino/) · [Issues](https://github.com/PyroxSolution/VI-DINO/issues)

Of VI:MP: [vimp.app](https://vimp.app) · [Resource hub](https://resources.vimp.app)

## License

Copyright (C) 2026 VI-DINO contributors, VI:MP contributors.

VI-DINO is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as
published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. It
comes with no warranty; see [LICENSE](LICENSE) for the full text. It is a modified version of VI:MP, since 2026-12-21:
[docs/RENAME.md](docs/RENAME.md#where-it-comes-from) says from which commit. VI:MP's first releases were under the MIT license and
stay under it.

VI-DINO builds on ViceHook, CfxLua, the GTA VI NativeDB, FiveM, SixM, gecko-vimp, ReVIved-MP, viper, Kerosene, Modmee
Character Editor, **KLVS and Z-ROX** (the body controls of `SetPedBodyShape`) and others; every notice is in
[THIRD_PARTY.md](THIRD_PARTY.md). No game files are included. Grand Theft Auto and Rockstar
Games are trademarks of Take-Two Interactive.

## Credits

VI-DINO is made by [@PyroxSolution](https://github.com/PyroxSolution), who also makes DinoLauncher, on top of VI:MP. Most of
the work in it is that of VI:MP's community. Thanks to everyone there who has sent code, tests and ideas:

- [@bcortezf](https://github.com/bcortezf): started VI:MP and leads it; most of the core, the sync, the server and
  the releases.
- [@Atomik0](https://github.com/Atomik0): the launcher and its design, the resource hub (resources.vimp.app),
  vimp.app, the website's guides, the release process and much of the sync work.
- [@ultimateroleplayragemp](https://github.com/ultimateroleplayragemp): script events and natives for servers
  (`chatMessage`, `SetPlayerModel`, `SetPlayerDisplayName`, weapons, deaths), turning off the built-in interface,
  server icons, banners, regions and long names in the list, outfit fixes, the full map in freeroam.
- [@marquezlale-creator](https://github.com/marquezlale-creator): smoother remote players on foot, sync settings from
  the server, pages that behave like a game's interface, opening links from pages, the passenger key.
- [@zGxgTa](https://github.com/zGxgTa): JavaScript and C# for resources.
- [@SirKingg](https://github.com/SirKingg): chat moderation, ACE permission fixes, safe UTF-8 in the SQL layer.
- [@BIGxMIGS](https://github.com/BIGxMIGS): `SetPlayerOutfitItem`, changing one piece of the player's clothes.
- [@T0YY](https://github.com/T0YY): a fix to how the game's outfit functions are called.
- [@Konosaiko](https://github.com/Konosaiko): `GetEntityModelNameHash` and `GetLoadedVehicleModels` for scripts.
- [@kanalia7355](https://github.com/kanalia7355): the measured ping in `GetPlayerPing` and `players.json`.
- [@wesjj](https://github.com/wesjj): triggers in `VidinoDbQuery` (a `;` inside `BEGIN ... END`).
- [@OussyAb](https://github.com/OussyAb): the launcher reading AmericasLauncher and `options.ini` settings for
  LarpCity.

Want to be on this list? See [CONTRIBUTING.md](CONTRIBUTING.md).
