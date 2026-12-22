# VI-DINO and VI:MP

VI-DINO is based on **[VI:MP](https://github.com/VI-MP/VI-MP)**, the community multiplayer for GTA VI that @bcortezf
started, and is a project of its own. This page says where it comes from, how the two live on one PC, which names of VI:MP
VI-DINO still answers to and why, and which services of VI:MP it uses.

- [Where it comes from](#where-it-comes-from)
- [What has another name](#what-has-another-name)
- [If you come from VI:MP](#if-you-come-from-vimp): players, server owners, resource authors
- [Both on one PC](#both-on-one-pc)
- [Names of VI:MP that work here](#names-of-vimp-that-work-here)
- [Names of VI:MP that stay](#names-of-vimp-that-stay)
- [Services of VI:MP](#services-of-vimp)

## Where it comes from

VI-DINO is a modified version of VI:MP. It starts from the `develop` branch of VI:MP at commit
[`7fe28770`](https://github.com/VI-MP/VI-MP/commit/7fe287702f8770fc2323d3b770a4ff7e36c71d9e), which came after the
release 0.3.7-beta.1, and it has been modified since 2026-12-21.
This repository begins with the source of VI:MP as it was then. Who wrote each part of it is in the
[history of VI:MP](https://github.com/VI-MP/VI-MP/commits/7fe287702f8770fc2323d3b770a4ff7e36c71d9e). The notes of its
[releases](releases/) up to 0.3.7-beta.1 are here. The versions after that one are numbered by each project on its own.

Both are free software under the GNU General Public License, version 3 or later ([LICENSE](../LICENSE)); this page and
[THIRD_PARTY.md](../THIRD_PARTY.md) are the notice its section 5 asks for. The people of VI:MP do not make VI-DINO: what
fails in VI-DINO is reported [here](https://github.com/PyroxSolution/VI-DINO/issues), not to them.

## What has another name

| | In VI:MP | In VI-DINO |
|---|---|---|
| The launcher and command line | `vimp.exe`, `vimp play ...` | `vidino.exe`, `vidino play ...` |
| The client in the game | `vimp.asi`, `vimp_stream.dll`, `vimp.ini`, `vimp.log` | `vidino.asi`, `vidino_stream.dll`, `vidino.ini`, `vidino.log` |
| The server and the test players | `vimp-server`, `vimp-bot` | `vidino-server`, `vidino-bot` |
| A player's folders | `%APPDATA%\ViMP`, `%LOCALAPPDATA%\ViMP`, `<layer>\vimp` | `%APPDATA%\VI-DINO`, `%LOCALAPPDATA%\VI-DINO`, `<layer>\vidino` |
| The section of `config.ini` and of the client's settings | `[vimp]` | `[vidino]` |
| The server's own convars | `vimp_*` | `vidino_*` |
| Environment variables | `VIMP_*` | `VIDINO_*` |
| Script functions of its own | `Vimp...`, `TakeVimpScreenshot`, `GetVimpServerTime` | `Vidino...`, `TakeVidinoScreenshot`, `GetVidinoServerTime` |
| Links that join a server | `vimp://connect/...` | `vidino://connect/...` |
| The identifier with a player's name | `vimp:<name>` | `vidino:<name>` |
| The server's database | `vimp.db` | `vidino.db` |
| A release's files | `VI-MP-v<version>-...`, `VI-MP-Setup-v<version>-...` | `VI-DINO-v<version>-...`, `VI-DINO-Setup-v<version>-...` |

The wire protocol, the ports and the resource format are the same: a player of one can join a server of the other, if
the server lets that version in ([below](#if-you-come-from-vimp)).

## If you come from VI:MP

**Players.** Install VI-DINO: it goes beside VI:MP and takes nothing from it. The first time it opens, it copies from
VI:MP's folders your settings, your saved servers, your own pages and theme, and the key servers know you by, so you are
the same player to the servers you know. The client's settings in the game (`vimp.ini`) are copied into the first
`vidino.ini`. From then on each one has its own. What is not copied: downloaded files (they are downloaded again), the
Discord link, and the server you host: to bring that one, copy `%APPDATA%\ViMP\server` to `%APPDATA%\VI-DINO\server`.

**Server owners.** `vidino-server` runs what `vimp-server` ran: put your `server.cfg`, `vimp.db`, `bans.json` and
resources where the example ones are. Players of VI:MP see the server in their launcher, and the other way round. A server
lets in its own version number or a newer one, whichever of the two projects it is of; to let players of VI:MP in,
set `vidino_min_client_version` to the oldest number you accept ([HOSTING.md](HOSTING.md#7-versions-and-updates)). When you next
edit `server.cfg`, write `vidino_*`: if a file says both names of a convar, the last line wins, as with any convar.

**Resource authors.** A resource for VI:MP runs unchanged. The [LuaLS package](LUA-SDK.md) and
[NATIVES.md](NATIVES.md) list only the names of VI-DINO; a resource meant for both uses those of VI:MP.

## Both on one PC

- **They are two programs for Windows:** each has its own installer, folder, shortcuts and entry in Settings > Apps.
  `vimp://` links open VI:MP and `vidino://` links open VI-DINO.
- **A game loads one multiplayer client.** If VI:MP's (`vimp.asi`) is in your build's `mods` folder, VI-DINO sets it aside
  for as long as its own game runs, with the `ViceHook.dll` that came with it, and puts everything back after
  (`cli/src/modguard.rs`). The same goes for the `mods` folder beside DinoLauncher's engine. A game you open without
  VI-DINO's launcher is VI:MP's, as before. `vidino install`, which leaves VI-DINO's client in for good, says no while
  VI:MP's is there.
- **In a game of VI:MP, VI-DINO's client stays off** if it is in the `mods` folder too (it stays there after a game when
  VI:MP's was not there first): `vidino.log` says so. `vidino remove` takes it out.
- Apart from setting its client aside for a game, VI-DINO never changes, moves or deletes a file of VI:MP's, and neither
  do its installer and uninstaller.

## Names of VI:MP that work here

Servers, players and scripts of VI:MP meet VI-DINO's, so each of these has to answer. Keep them in any change that touches
them.

| What | Where |
|---|---|
| `vimp_*` convars in a `server.cfg`, from a script or in the console are the `vidino_*` ones. A change listener on `vimp_*` hears them by the name it asked for | `proto/src/names.rs`, `server/src/resources.rs`, `server/src/script.rs`, `server/src/prelude_compat.lua`, `client/oldname.h` |
| On the wire a replicated convar is sent as `vimp_*`, the only name a game or server of VI:MP knows, and read under both | `proto/src/blob.rs`, `client/scripts.cpp` |
| `Vimp...` script functions are the `Vidino...` ones, in Lua, JavaScript and C# | `server/src/prelude_compat.lua`, `client/scripts.cpp`, `server/src/js_api.js`, `cli/src/game_view.js`, `dotnet/` |
| A player has both `vidino:<name>` and `vimp:<name>`: access lists, bans and databases say the second one | `name_identifiers` in `server/src/lib.rs`, `server/src/ace.rs` |
| `vidino_db` not set: a `vimp.db` beside `server.cfg` is used when there is no `vidino.db`. It is people's data: never remove this | `default_db` in `server/src/main.rs` |
| `/info.json` says `"server":"VI-DINO <version>"`; `VI:MP <version>` is read too | `server_version` in `proto/src/names.rs`, `client/oldname.h`, `launcher/macos/ServerArt.swift` |
| A `vimp://` link that is given to `vidino.exe` is read as a `vidino://` one. It never registers them | `cli/src/link.rs` |
| What a player of VI:MP has is copied, the first time | `cli/src/oldname.rs` |
| VI:MP's client is set aside while VI-DINO plays; ours stays off beside it | `cli/src/modguard.rs`, `client/vidino.cpp` |
| The game files check lets in a clean game of a release of either project, if `vidino_min_client_version` does | `server/src/integrity.rs` |
| A page reads the player's state as `vidino:state` and as `vimp:state` | `client/personal.h` |
| `vidino-bot --replay` plays a recording that starts with `vimp-rec 2`, made by a server of VI:MP | `proto/src/rec.rs` |

The updater does not install a release that has no `VI-DINO-v<version>-windows-x64.zip` (`cli/src/update.rs`), and one of
VI:MP has no `vidino.exe` in it.

## Names of VI:MP that stay

These are not shown to anyone, and changing one loses something:

- **What keys and storage are worked out from:** `vimp-license:`, `vimp-server-key:`, `VI:MP session 1`,
  `vimp-client-kvp-v2:`, the `vimp-kvp-*` files, the `vimp_kvp` table. With another text, every player would be a
  stranger to every server, or a resource's data would be gone.
- **The wire and HTTP names both sides must agree on:** `/vimp/files.json`, `/vimp/file/`, `/vimp/stream.json`,
  `/vimp/stream/`, `/vimp/loadscreen.json`, `/vimp/loadscreen/`, the header `X-VIMP-Password`, `vimpChat` in
  `/info.json`, `__vimp_internal:chatFallback`, `__vimp_ui_page`, `__vimp_maps`, `__vimp_loadscreen`.
- **What a loading screen's page is told:** the messages `vimpServer` and `vimpConnecting` ([NUI.md](NUI.md#the-servers-loading-screen)).
- **The resource hub's format:** `vimp-resource.json`, `.vimp-hub.json`, `minVimp`, and the resources published under
  their own names (`vimp-speedometer`, `vimp-trainer`, `vimp-timeweather`, and the default `vimp-loadscreen`...).
- **Other people's work:** gecko-vimp and elaaabozak's VI-MP are other projects. Their credits in
  [THIRD_PARTY.md](../THIRD_PARTY.md) and in the code keep their names.
- **What was already published:** the [notes](releases/) of VI:MP's releases, up to 0.3.7-beta.1.

## Services of VI:MP

VI-DINO asks these, which belong to VI:MP's team and which that team runs, pays for and may change or close. Each one is
named as VI:MP's where a player sees it, and can be pointed somewhere else.

| Service | What for | Another address |
|---|---|---|
| `masterlist.vimp.app` | the Public tab, and a server's own listing with `sv_master 1`. It lists any server whose port answers, whatever name it says | `masterlist` in `config.ini`, `sv_masterUrl` in `server.cfg`. In the code: `cli/src/masterlist.rs`, `server/src/master.rs`, `launcher/macos/Masterlist.swift` |
| `resources.vimp.app` | the Resources tab, linking a Discord account | `resources_hub` in `config.ini`. In the code: `cli/src/hub.rs`, `server/src/script.rs` |
| `github.com/VI-MP/server-data` | the default resources, a git submodule at one commit | `.gitmodules` |
| `vimp.app/natives` | a searchable catalog of the natives, linked from the docs, with the names of VI:MP's functions | the docs |

VI-DINO does not use VI:MP's news, its Discord application, its invite page (`vimp.app/join/`) or its communities: it has its
own [news](NEWS.md), [invite page](INSTALLER.md#vidino-links) and [Discord](https://discord.gg/KKd2qZfa9u). It has no Discord
application yet: `APP_ID` in `cli/src/discord.rs` is empty.
