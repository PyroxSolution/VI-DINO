# Updates and release channels

`vidino.exe` updates itself from this repo's GitHub releases (`cli/src/update.rs`). There are two channels:

| Channel | Built from | GitHub release | Tag | Who gets it |
|---|---|---|---|---|
| Stable | `main` | a normal release ("Set as the latest release") | `v0.2.3` | who has a normal release, or picks Stable |
| Beta | `develop` | a **pre-release** ("Set as a pre-release") | `v0.2.3-beta.1`, `-beta.2`... | who has a beta, or picks Beta |

Until the player picks one, the channel is that of the version they have (`channel_at` in `cli/src/update.rs`): who installed
a beta gets the next one, and the stable release after it, without setting anything.

- Stable asks for `/releases/latest`, which GitHub never points at a pre-release or a draft. While there are only betas it
  answers "not found": that counts as up to date.
- Beta asks for the last 30 releases (`/releases`) and takes the newest version of all, pre-releases
  included. When the stable `v0.2.3` comes out it is newer than every `v0.2.3-beta.N`, so testers land
  on it too.
- Versions compare as semver: `0.2.3-beta.1 < 0.2.3-beta.2 < 0.2.3-rc.1 < 0.2.3 < 0.2.4-beta.1`.
- Updates never go backwards: a tester on `0.2.3-beta.2` who goes back to Stable stays there until a stable
  version newer than that comes out (`0.2.3`). Picking a version (below) is what goes back.

Testers pick the channel in Settings > Updates > Channel, or with `vidino config update_channel beta`
(`stable` to go back). `vidino update --beta` / `--stable` uses a channel for one run.

Settings > Updates shows the last successful release check for the selected channel and, if checks are currently
failing, when the first failure in that series occurred. Any successful check clears that channel's failure streak.
The launcher and `vidino update` share two small local files alongside `config.ini` (`update-health-stable.txt` and
`update-health-beta.txt`), with timestamps only. A successful check means GitHub returned a usable release listing,
not that a download or installation succeeded. The history is not sent anywhere, does not make any additional
network requests, and cannot block Play, updates, or version selection.

## Picking a version (Stable, Staging, or one release)

To play on a server that runs another version, or to leave a beta for Stable at once, a player picks the
version to play: Settings > Updates > Version to play (the version beside the name opens it), "Play vX.Y.Z"
in the details of a server that runs another version, or `vidino update --to stable|staging|X.Y.Z`
(`vidino update --list` shows them). The pick is installed like an update (same SHA-256 checks), older than
this one or not, and VI-DINO restarts on it.

- **Stable** / **Staging** (beta): the newest release of that channel. `update_channel` becomes `stable`
  or `beta`, so it keeps following that channel.
- **One version**: `update_pin=X.Y.Z` in config.ini, and nothing updates it away (the window says a newer
  one is out, status `pinned`). Because an older vidino.exe knows no pin, `auto_update=auto` becomes
  `notify` meanwhile (the old mode waits in `update_pin_mode`). The Status card then says "Pinned",
  "vX.Y.Z is out" and "Resume updates": Resume updates (also in Settings > Updates) takes the pin away, gives
  the mode back and checks again, so with auto the newest of the channel installs. Picking Stable or
  Staging again does the same; so does any other way of leaving that version (a pin that is not the
  running version is dropped when the window or `vidino update` starts, and only then: the window that
  installs the pick still runs as the version it was until it restarts, and must not take the new pin
  away).
- **The server's version**: `vidino play` reads the oldest game a server lets in (`minClient` in its `/info.json`,
  from `vidino_min_client_version`) and stops before the game opens when this one is older. With `--match-version` it
  installs the server's version and joins: by its channel when it is the newest there, else pinned. A server that
  says no `minClient` (`off`, or older than this) is joined as always.
- Releases older than 0.2.2 (`OLDEST_PICK` in `cli/src/update.rs`) cannot be picked: they have no updater,
  so VI-DINO could not come back from them.
- The game's client (vidino.asi, ViceHook.dll in the layer's mods) follows on the next Connect, as after any
  update: a file that differs from the one beside vidino.exe is replaced, older or newer.

## Branches

```
feature branches ──> develop ──(beta pre-release v0.2.3-beta.N)──> testers
                        │
                        └──(merge when it is good)──> main ──(release v0.2.3)──> everyone
```

1. Features go into `develop`.
2. To hand testers a build: set `version` in `cli/Cargo.toml` (and `server`, `bot`) to `0.2.3-beta.1` (the
   next stable number with `-beta.N`; it is what the updater compares) and run `cargo update -w` so
   `Cargo.lock` follows, commit and push `develop`.
3. Fixes for testers: `-beta.2`, `-beta.3`... the same way.
4. When it is good: merge `develop` into `main`, set `version` to `0.2.3`, commit and push `main`.
   Stable and Beta both get it.

A push to `main` or `develop` that changes `version` in `cli/Cargo.toml` to one with no tag yet (or
pushing a tag `v<version>` by hand) runs `.github/workflows/release.yml` on GitHub: it builds everything on Windows
(`vidino.exe`, `vidino-server.exe`, `vidino-bot.exe`, `vidino.asi`, and ViceHook from `ACDevkit/vicehook` at a
pinned commit with `third_party/vicehook-patches` applied), runs the Rust tests, packs the zip with
`tools/package-release.ps1`, makes the tag `v<version>` on that commit and publishes the release with
the zip attached. A job of its own builds `vidino-server` on Linux (x64 and arm64, on Ubuntu 22.04) and packs it with
`tools/package-server.sh`; the release carries those archives too ([below](#what-a-release-needs)). A tag with a `-` suffix
becomes a pre-release; one without becomes a normal release marked latest. The tag must match
`version` in `cli/Cargo.toml`. Release notes come from `docs/releases/<tag>.md` if that file exists
(write it before tagging), otherwise GitHub writes them from the commits; the SHA-256 list is added
at the end. To change the ViceHook commit, edit `VICEHOOK_COMMIT` in the workflow.

The same zip can be built by hand: `tools\build.cmd <ViceHook folder>`, then
`tools\package-release.ps1 -Version 0.2.3 -ViceHook <ViceHook folder>` (the zip lands in `dist\`).

## What a release needs

- One asset named `VI-DINO-v<version>-windows-x64.zip`, with `vidino.exe` at its root or inside one folder (as
  `VI-DINO-v0.2.3-windows-x64/`), and `SHA256SUMS.txt` beside it (the workflow uploads both).
- A release of VI:MP ([RENAME.md](RENAME.md)) is never installed by this updater: there is no `vidino.exe` in it.
- On exact `-beta.N` releases, an experimental `VI-DINO-Launcher-v<version>-macos-universal-preview.zip`
  is published with its own SHA-256 row, in a repository whose variable `MACOS_RELEASE` is `true` (off by default). It bundles the own-source NUI helpers, is ad-hoc signed and not notarized.
  Apple silicon gets experimental Play with a separate compatible macOS runtime and Windows client; Intel is browse-only.
  It never matches the Windows updater suffix and does not replace the Windows asset. Stable is unchanged.
- The installer `VI-DINO-Setup-v<version>-windows-x64.exe` (docs/INSTALLER.md) is for new players
  (VI-DINO's page hands it out). The updater never takes it: it does not end in `.zip`.
- The server alone, for people who host without the launcher ([HOSTING.md](HOSTING.md#1-start-a-server)):
  `VI-DINO-server-v<version>-win64.zip`, `VI-DINO-server-v<version>-linux-x64.tar.gz` and
  `VI-DINO-server-v<version>-linux-arm64.tar.gz`, each with its line in `SHA256SUMS.txt`. No updater takes them: the
  Windows one does not end in `-windows-x64.zip`, which is the asset the updater looks for first (and the release
  always has it, so its fallback to any `.zip` is never used). Keep it that way when naming a new asset.
- Before installing, `vidino.exe` checks the zip's SHA-256 (worked out in `cli/src/update.rs`, no other program)
  against GitHub's digest of the asset and the zip's line in `SHA256SUMS.txt`. Both must agree when both are
  there; a release with neither is refused, and so is a file that does not match (it is deleted).
- Only HTTPS addresses under `https://github.com/PyroxSolution/VI-DINO/releases/download/` are downloaded (GitHub's
  redirect to its download host must be HTTPS too), except in a test with `VIDINO_UPDATE_URL` (below). The names VI:MP's
  repository has and had (`VI-MP/VI-MP`, `bcortezf/VI-MP`, `VI-MP/vimp`) stay on the list of trusted ones, which only
  grows; the updater never asks them.
- **To move the repository** (another name or owner), a release that trusts the new one goes out first:
  `node tools/repository.mjs OWNER/NAME` changes the address everywhere; keep the one it had in `cli/src/update.rs`, as
  another trusted name. Never make another repository with the old name: GitHub would stop redirecting it.
- Updates replace the files beside `vidino.exe`. Never replaced: `config.ini`, `vidino.ini`, and any file
  already in the `server` folder (`server.cfg`, resources).
- A `vidino.exe` built in the repo (`target\release`) does not update itself.

## Testing an update without GitHub

`VIDINO_UPDATE_URL` replaces the API address and `VIDINO_FAKE_VERSION` the version vidino.exe believes it is:

```
set VIDINO_UPDATE_URL=file:///C:/test/fake-api.json
set VIDINO_FAKE_VERSION=0.2.0
vidino update
```

`fake-api.json` is one release object, or a list of them for Beta, with `tag_name`, `prerelease`, and an
asset with `name`, `size`, `digest` (`sha256:...`) and a `browser_download_url` (`file:///...` works, and so does
any host: only while `VIDINO_UPDATE_URL` is set). It may also list a `SHA256SUMS.txt` asset. Without a SHA-256 the
update is refused, in a test too.
