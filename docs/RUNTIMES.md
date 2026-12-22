# Game layers ("builds")

VI-DINO runs on the game layers of the VIctory family. They all run the same game, the Xbox Series build 1.0.2.1
(`game_scarlett_master.exe`, PE stamp 1794606036), and ViceHook finds the game under each one, so `vidino.asi` is
the same everywhere. Only `vidino.exe` needs to know which layer it starts (`cli/src/runtime.rs`).

| Build | Program | Variables | Where VI-DINO puts the client | Tested |
|---|---|---|---|---|
| DinoLauncher (a launcher of its own around a larp fork, its engine) | the engine, in `motor\` or where its settings say | `LARP_*` | `mods` beside `DinoLauncher.exe`, named to the engine in `LARP_MODS_DIR` (see [DinoLauncher](#dinolauncher)) | yes |
| larp (larpcity/larp, "CNF") and its forks: larp-amd, GIMZZY's... | `bin\larp.exe` | `LARP_*` | `<folder>\mods` (larp loads it); for AmericasLauncher CNF installs, `OneClickCnfConsole` (`--console`) and `<folder>\options.ini` (`frame_rate`, `stream_budget`, `fsr_fg_version`) are forwarded, plus `LARP_FSR_PATH` when `bin\fsr` exists | yes |
| DinoLauncher's engine by itself, without DinoLauncher | its program, alone in its folder | `LARP_*` | `mods` beside the program; saves, settings.ini and caches where its own launcher puts them (`data` and `cache` in that launcher's folder of `%APPDATA%` by default, read from its `launcher-config.json`), else `%LOCALAPPDATA%\larp`. The output resolution, console, VSync and Allow Tearing chosen in its launcher (`launch.resolution`, `launch.console`, `launch.vsync`, `launch.allowTearing` there) are passed as its launcher does (`LARP_RESOLUTION`, `--console`, `LARP_VSYNC=1`, `LARP_NO_TEARING=1`). Its Built-in MFG-Unlocker (`launch.useMfgUnlocker`, `launch.mfgUnlocker`; DLSS frame generation on RTX 20/30/40) goes in `LARP_MFG_UNLOCKER` (the player's own DLL, else `mfg\MFGUnlocker.dll` beside the engine), and the `streamline`, `xess` and `fsr` folders beside it in `LARP_STREAMLINE_DIR`, `LARP_XESS_PATH` and `LARP_FSR_PATH`| yes |
| that engine's fork for AMD cards | the same program, in a folder with `rdna` in its name | `LARP_*` | as the engine by itself, with a folder of its own in `%APPDATA%` | no |
| minixs and any other larp fork that renamed its program | `minixs.exe`, or any program that reads `LARP_DATA_DIR` (`bin\`, the folder or `target\release\`) | `LARP_*` | `mods` by the program | no |
| an older larp without its own mods loader | `bin\larp.exe` | `LARP_*` | `<folder>\mods` + ViceHook's loader `bin\xinput1_4.dll` | no |
| VIctory and its forks (VIctory Raptor, VIcious Scarlett...) | `victory.exe` (the folder, `bin\` or `target\release\`) | `VICTORY_*` | `mods` by the program + ViceHook's loader beside it | no |
| Darner | `bin\darner.exe` | `DARNER_*` | `%DARNER_HOME%\mods`, else `%LOCALAPPDATA%\darner\mods` | no |
| anything else | `runtime_command` | - | `runtime_mods` | no |

Every build VI-DINO knows by name is one row of `BUILDS` in `cli/src/runtime.rs`: its name, its family, its program
names and the words of its folder name (for ports that kept their family's program, such as larp-amd, GIMZZY or
VIctory Raptor). Adding a port of a family VI-DINO already knows is one row there: the family says how it starts,
where its mods and files go and which variables it reads. The row gives it its name in the launcher ("DinoLauncher ·
My games") and lets the quick setup look for its folder on the PC.

DinoLauncher's engine keeps the file name its author gave it, and so does its folder in `%APPDATA%`: `engine` in
`cli/src/runtime.rs` is the one place that says them. The quick setup offers DinoLauncher, not that engine in a folder by
itself; one picked by hand plays. An engine that AmericasLauncher installed (it leaves `.launcher-source` or
`.al-release.txt` in the folder) starts with the console and resolution chosen in AmericasLauncher (`ConsoleMode` and
`Resolution` in its `config.json`), not with those of the engine's own launcher. One it built from source uses the data
folder chosen there, else `%LOCALAPPDATA%\larp`.

A program with a name VI-DINO does not know is told by what is inside it: one that reads `LARP_DATA_DIR` is larp,
`DARNER_DATA_DIR` Darner, `VICTORY_DATA_DIR` VIctory (larp first, since larp forks may keep VIctory's names). So a
new larp fork plays without a VI-DINO release; the names in the table are only the quick way. VI-DINO looks at up to 8
programs in each place, skipping the game, `vidino*.exe`, installers, `DinoLauncher.exe` and `AmericasLauncher.exe` (it
holds `LARP_DATA_DIR` because it starts LarpCity's larp, but it is the launcher: started by VI-DINO, it asked for
administrator rights and Windows refused it, os error 740). The quick setup also offers the larp folders
AmericasLauncher installed (the `Cnf*Folder` paths of `%LOCALAPPDATA%\AmericasLauncher\config.json` and
`%LOCALAPPDATA%\cnf-larp*`).

All three programs start the game the same way: `<program> run <game> --console series-x --execute`.

## DinoLauncher

DinoLauncher keeps everything in its own folder, or where its settings (`config\dinolauncher.json`, `paths`) say:

| | In its folder | Its setting |
|---|---|---|
| the engine | its program in `motor` | `engineExe` |
| saves, settings.ini, key bindings | `datos` | `dataDir`, `bindings` |
| caches | `cache` | `cacheDir` |
| mods | `mods` | `modsDir` |
| the game | - | `gameDir` |

- **Picking it**: its folder, `DinoLauncher.exe` or its engine all mean the same. It is told by its program or its
  settings, not by the folder's name. Other engines kept in that folder are not the one it starts. When its settings name
  a place that is gone (the folder was moved), VI-DINO takes the one in the folder. A DinoLauncher in Program Files keeps
  its files in `%LOCALAPPDATA%\DinoLauncher`, and so does VI-DINO. When it has no engine yet, VI-DINO sends the player to its
  "Instalar el motor" button (DinoLauncher 3.2.6 or later), which downloads and checks the engine DinoLauncher is tested with.
- **Its options**: VI-DINO asks `DinoLauncher.exe --plan play` what it would start the engine with, and passes the same
  variables, console and memory budgets, so every option chosen there counts in VI-DINO too. That command starts nothing,
  changes nothing and takes about a second. If it does not answer (a version without the command, a setup it refuses,
  10 seconds), VI-DINO says so and passes only the console, resolution, VSync, tearing, MFG-Unlocker and key bindings of its
  settings.
- **What VI-DINO decides**: the saves (`<folder>\vidino\<name>\data`, like for any larp), the game exe, the mods folder the
  client is in, and that mods load: `LARP_NO_MODS` is not passed on, since the client is a mod.
- The engine loads that `mods` folder only when `LARP_MODS_DIR` names it. An engine without that variable, or settings
  with no mods folder, use the `mods` beside the engine.

## Picking one

- The quick setup asks only for the folder: it lists the builds it found on the PC (and fills in the first),
  and says which build the folder is. It never asks which build you play with.
- Settings > Game folder: the layer's folder (Browse: pick its program). Settings > Build: found by itself, or
  pick one when a folder holds more than one.
- From a terminal: `vidino config larp <folder>` (the key keeps its old name) and `vidino config runtime
  auto|larp|victory|darner|custom`, or `--larp` and `--runtime` on `install`, `status`, `remove` and `play`.
- Custom: `vidino config runtime custom`, `vidino config runtime_command "C:\X\x.exe run {game} --execute"` (`{game}`
  is the game exe) and `vidino config runtime_mods C:\X\mods` (where that layer, or ViceHook's loader, loads
  `ViceHook.dll` from). VI-DINO only adds its own `VIDINO_*` variables there.

## What differs

- **Intro movies**: always skipped. For larp and its forks (DinoLauncher's engine, minixs...) `vidino play` passes the game's own
  `-skipToIIS` as its first argument (after `--`, which those layers hand to the game), with no option to turn it
  off. A game build that does not know the switch plays them; other layers get nothing.
- **Graphics and controls**: the layer's own. VI-DINO sets none of them: the game plays with what the
  layer's menu (larp's F10) and its settings.ini say, as when it starts by itself. In freeroam without a save game,
  every start takes the layer's settings.ini files over VI-DINO's copy of its data folder. VI-DINO only points the layer
  at its own files, as its own launcher does: `<prefix>DLSS_PATH` (its `bin\dlss`), `LARP_FSR_PATH` (its `bin\fsr`), and, for larp, `LARP_CONTROLS_INI`
  (its `controls.ini`). Settings > Console profile (or `vidino config console auto|x|s`) follows the layer's launcher by default and can override it. `vidino play --set KEY=VALUE` still passes any of the layer's variables for one start.
- **Saves**: freeroam without a save game copies the layer's data folder (without the saves) to a folder of VI-DINO's
  own: `<larp>\vidino\<name>\data` for larp, `%LOCALAPPDATA%\VI-DINO\<layer>\<name>\data` for VIctory and Darner, and
  for a larp or an engine built from its source (a folder with `Cargo.toml` or `.git`, as AmericasLauncher installs
  some): VIctory and newer larp builds refuse game data inside their source tree. A custom layer plays from your
  save.
- **The game exe**: `--game`, `vidino config game`, else the one the layer knows (larp's `game-dir.txt`, Raptor's
  `game-path.txt`, DinoLauncher's settings).
- **ViceHook's loader** (`xinput1_4.dll`): for a layer that loads no mods by itself. The layer's program imports
  `xinput1_4.dll` and Windows takes the copy beside it first; the loader hands XInput on to the system's and loads
  `ViceHook.dll` from the `mods` folder above the program, else beside it. VI-DINO brings it in `loader\` beside
  `vidino.exe` (ViceHook's `ViceHookLoader` target) and never overwrites another mod's `xinput1_4.dll`.
- **Keys**: larp uses F5-F10, Darner F1, ViceHook F4; VI-DINO uses F2 (menu), F11 (debug) and Enter (chat).
- **Network**: every layer here cuts the game's own connections (loopback only); `vidino.asi` uses the host's Winsock,
  which goes out under all of them.

A game build other than 1.0.2.1 is not supported: ViceHook binds natives by id for that build, and `vidino.asi` reads
a few of its addresses.
