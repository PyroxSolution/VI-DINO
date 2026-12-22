# From VI:MP to VI-DINO

Up to 0.3.7-beta.1 this project was called **VI:MP**, `vimp` in file names. From the release after it, it is
**VI-DINO**, `vidino` in file names. This page says what changed, which old names still work and why, and which addresses keep the
old name until their owner changes them.

- [What changed](#what-changed)
- [If you come from VI:MP](#if-you-come-from-vimp): players, server owners, resource authors
- [Old names that still work](#old-names-that-still-work)
- [Old names that stay](#old-names-that-stay)
- [Addresses with the old name](#addresses-with-the-old-name)

## What changed

| | Before | Now |
|---|---|---|
| The name | VI:MP, VI-MP | VI-DINO |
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

The wire protocol, the ports, the resource format and the license did not change.

## If you come from VI:MP

**Players.** Update as always. The launcher keeps your settings, saved servers, downloaded files and the key servers
know you by: it gives the folders their new name as it opens, once no game is running, and copies the client's settings
(`vimp.ini`) into `vidino.ini`. The old client leaves the game's `mods` folder as the new one goes in: two of them cannot
run in one game. An old shortcut still opens the launcher. A version of VI:MP cannot be picked in *Settings > Updates >
Version to play*.

**Server owners.** Put the new files in place of the old ones and start `vidino-server`. Your `server.cfg`, `vimp.db`,
`bans.json` and resources stay as they are. On Windows `vimp-server.exe` still starts the server; on Linux, change the
program's name in your unit file or script (`ExecStart=`). Players who still have VI:MP see the server in their launcher.
Like every new version, it lets in its own version or a newer one and tells the others to update; to let VI:MP players in
for a while, set `vidino_min_client_version` ([HOSTING.md](HOSTING.md#7-versions-and-updates)). On a Pterodactyl panel,
import the new egg ([how](../examples/pterodactyl/README.md#set-up-a-node-once-per-wings-node-as-root)). When you next
edit `server.cfg`, write `vidino_*`: if a file says both names of a convar, the last line wins, as with any convar.

**Resource authors.** A resource for VI:MP runs unchanged. New ones should use the new names; the
[LuaLS package](LUA-SDK.md) and [NATIVES.md](NATIVES.md) list only those.

## Old names that still work

Players, servers and scripts do not update on the same day, so each of these has to answer. Keep them in any change
that touches them. *Until* says when one may go.

| What | Where | Until |
|---|---|---|
| `vimp_*` convars in a `server.cfg`, from a script or in the console are the `vidino_*` ones. A change listener on `vimp_*` hears them by the name it asked for | `proto/src/names.rs`, `server/src/resources.rs`, `server/src/script.rs`, `server/src/prelude_compat.lua`, `client/oldname.h` | servers and resources out there stop using them |
| On the wire a replicated convar is sent as `vimp_*`, and read under both names | `proto/src/blob.rs`, `client/scripts.cpp` | no client or server of 0.3.7-beta.1 or older plays |
| `Vimp...` script functions are the `Vidino...` ones, in Lua, JavaScript and C# | `server/src/prelude_compat.lua`, `client/scripts.cpp`, `server/src/js_api.js`, `cli/src/game_view.js`, `dotnet/` | as above |
| A player has both `vidino:<name>` and `vimp:<name>`: access lists, bans and databases say the old one | `name_identifiers` in `server/src/lib.rs`, `server/src/ace.rs` | as above |
| `vidino_db` not set: a `vimp.db` beside `server.cfg` is used when there is no `vidino.db` | `default_db` in `server/src/main.rs` | never: it is people's data |
| `/info.json` says `"server":"VI-DINO <version>"`; `VI:MP <version>` is read too | `server_version` in `proto/src/names.rs`, `client/oldname.h`, `launcher/macos/ServerArt.swift` | no server of 0.3.7-beta.1 or older is listed |
| `vimp://` links | `cli/src/link.rs`, `packaging/installer.iss` | pages out there stop having them |
| `vimp.exe` and `vimp-server.exe` in a Windows release: a small program that starts ours. The updater of 0.3.7-beta.1 and older looks for `vimp.exe` in the zip and opens it after updating | `cli/src/bin/vimp.rs`, `tools/package-release.ps1` | nobody updates from 0.3.7-beta.1 or older |
| `VIMP_*` variables and `--vimp key=value`, for a launcher or script that starts the game through `vimp.exe` | `cli/src/bin/vimp.rs`, `cli/src/main.rs` | as above |
| The `ViMP` folders and `[vimp]` settings are taken over | `cli/src/oldname.rs`, `client/oldname.h` | nobody updates from 0.3.7-beta.1 or older |
| The old client (`vimp.asi`) is taken out of the game's `mods`, and of the `mods` beside DinoLauncher's engine; ours stays off beside it | `cli/src/modguard.rs`, `client/vidino.cpp` | as above |
| The game files check lets in a clean game of 0.3.7-beta.1 or older, if `vidino_min_client_version` does | `server/src/integrity.rs` | as above |
| A page reads the player's state as `vidino:state` and as `vimp:state` | `client/personal.h` | pages on the hub stop using it |
| `vidino-bot --replay` plays a recording that starts with `vimp-rec 2`, made by a server of VI:MP | `proto/src/rec.rs` | nobody has one to play |

The updater does not install a release that has no `VI-DINO-v<version>-windows-x64.zip` (`cli/src/update.rs`): those are
VI:MP's, and have no `vidino.exe` in them.

## Old names that stay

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
- **The installer's `AppId`**, and the macOS bundle ids (`app.vimp.launcher`): they are how the system knows it is the
  same program.
- **Other people's work:** gecko-vimp and elaaabozak's VI-MP are other projects. Their credits in
  [THIRD_PARTY.md](../THIRD_PARTY.md) and in the code keep their names.
- **What was already published:** the [notes](releases/) of a version keep the name it came out with, and the files and
  commands of then.

## Addresses with the old name

The code moves with a pull request; these need their owner to act first. Each row says what to do and where the
address is written, so the change here is a small one once the new address answers.

| Address | Used for | To change it |
|---|---|---|
| `github.com/VI-MP/VI-MP` and the organization's other repositories | releases, source, issues | Rename them on GitHub, which redirects the old names. **First** publish a release that trusts the new name: add it in `cli/src/update.rs` (`REPO`, `trusted_url`) and in `cli/src/news.rs` (`GITHUB`), and keep every old one. Never reuse an old name for another repository |
| `vimp.app` | the site, the news (`news.json`), the Join page and picture of Discord's presence, native and status pages | `cli/src/news.rs`, `cli/src/discord.rs`, `launcher/`, `web/texts/`, the docs. Keep the old domain redirecting: launchers out there ask for it |
| `resources.vimp.app` | the resource hub, linking Discord accounts | `cli/src/hub.rs`, `server/src/script.rs` |
| `masterlist.vimp.app` | the Public tab | `cli/src/masterlist.rs`, `server/src/master.rs`, `launcher/macos/Masterlist.swift`. The worker lists any server whose port answers, whatever name it says, so VI-DINO's are listed as they are. Its count of launchers (`src/metrics.js`) looks for `VI-MP-launcher/` in the User-Agent: until it also takes `VI-DINO-launcher/`, the new ones are not counted |
| The Discord application's name | what a profile shows as "Playing ..." | Discord's developer portal, on the same application: its id (`APP_ID` in `cli/src/discord.rs`) does not change |
| `ghcr.io/bcortezf/vimp-pterodactyl` | the Pterodactyl image, built on each node | `examples/pterodactyl/build-egg.py`, then import the egg again |
