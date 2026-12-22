# Contributing to VI-DINO

Thanks for helping. This page is everything you need to get a change merged. The technical rules, and where each thing
is, are in [docs/RULES.md](docs/RULES.md).

- [Ways to help](#ways-to-help)
- [The short version](#the-short-version)
- [Branches and pull requests](#branches-and-pull-requests)
- [Commits](#commits)
- [Testing](#testing)
- [New options and switches](#new-options-and-switches)
- [Rules that must not be broken](#rules-that-must-not-be-broken)
- [Releases](#releases)

## Ways to help

| You want to... | Do this |
|---|---|
| Report a bug | Open an [issue](https://github.com/PyroxSolution/VI-DINO/issues/new/choose) with your VI-DINO version, your game layer and `vidino.log` |
| Suggest something | Open an issue, or talk it over on [Discord](https://discord.gg/KKd2qZfa9u) first |
| Report a security problem | **Not** in a public issue: follow [docs/SECURITY.md](docs/SECURITY.md) |
| Translate the launcher | One JSON file: [docs/TRANSLATING.md](docs/TRANSLATING.md) |
| Send screenshots | Real captures from a running game or launcher (never renders or generated images), in a pull request to `design/screenshots/` |
| Share what you found out about a native | Add a note on VI:MP's catalog, [vimp.app/natives](https://vimp.app/natives), through [VI-MP/natives](https://github.com/VI-MP/natives#contribute-what-you-found), without sharing your script. Natives whose effect other players should see are what VI-DINO needs to sync |
| Share a resource | Publish it on [resources.vimp.app](https://resources.vimp.app), VI:MP's hub, which the launcher's Resources tab shows; the default resources are VI:MP's too, in [VI-MP/server-data](https://github.com/VI-MP/server-data) |
| Change the server list or the hub | They are VI:MP's: [masterlist](https://github.com/VI-MP/masterlist), [resources](https://github.com/VI-MP/resources) |
| Change the page that presents VI-DINO | It is here, in [`web/`](web/README.md) |
| Change VI-DINO itself | Read on |

## The short version

1. Branch from `develop`.
2. Make one change, in English, with tests where the code has them.
3. Commit with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`...).
4. Open a pull request into `develop`. **Do not change the version.**
5. Say what you tested and how. If it changes the game, say whether you tried it in the game.

## Branches and pull requests

- `develop` is where work goes. `main` is the last stable release. Never branch from `main` and never open a pull
  request into it.
- One pull request does one thing. A fix and an unrelated clean-up are two pull requests.
- Fill in the pull request template: what changed, why, how it was tested, and which switch turns it on if it has
  one.
- A pull request that moves a situation of [docs/SYNC-STATUS.md](docs/SYNC-STATUS.md) says which on a line of its
  description, `Sync: F9, V5`, and changes those rows in the same pull request. The line is optional: leave it empty
  when the change has nothing to do with the sync. A check labels the pull request `sync:<area>`
  (not one from a fork) and fails only for an ID that is not in the list.
- Docs change with the code, in the same pull request: a new convar goes into
  [packaging/server.cfg.example](packaging/server.cfg.example), a wire change into
  [docs/PROTOCOL.md](docs/PROTOCOL.md), a new document into the index in [docs/README.md](docs/README.md).
- Code copied or ported from another project is credited in [THIRD_PARTY.md](THIRD_PARTY.md) in the same pull
  request, and its licence must be compatible with GPL-3.0-or-later.
- Never add game files, dumped game code or Rockstar / Take-Two assets.

After the merge, the VI-DINO team builds `develop`, tests it in the game and puts it in a release.

## Commits

- [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): what it does`, for example
  `fix(client): keep the passenger seat when the driver leaves`. Types in use: `feat`, `fix`, `docs`, `style`,
  `refactor`, `perf`, `test`, `chore`. Scopes are the folders: `client`, `server`, `proto`, `cli`, `launcher`,
  `bot`, `tools`.
- Everything is in English: code, comments, commit messages, docs, pull requests.
- Commit with your GitHub **noreply** address, not a personal email: a public repository keeps every address for
  good. Turn on *Keep my email addresses private* in GitHub's email settings and use the address it shows:

  ```
  git config user.email "<id>+<login>@users.noreply.github.com"
  ```

- Never commit a secret (a token, a key, a Cloudflare id, a `resources.key`, a `server-keys` file).

## Testing

How to build and run everything is in [docs/BUILDING.md](docs/BUILDING.md). The minimum before a pull request:

```
git submodule update --init
cargo test --release
```

The submodule (`server-data`) comes first: the server's tests read it and fail without it. The Rust crates
(`proto`, `server`, `bot`) also test on Linux; the client (`client/`, C++) and the launcher need Windows. A pull
request runs the Linux tests and the launcher's on Windows by itself; nothing runs the game, so write in the pull
request what you tested there. Say what was really tested: "it compiles" and "I played it for ten minutes with a friend" are
both fine answers; a claim that was never checked is not.

## New options and switches

Everything new goes in **on by default**, even while it is still a test, with **no switch** to turn it on or
off. It is tried in the game on `develop`: if it works it stays; if it does not, it is fixed or removed. The only
options accepted are real settings that tune something (a range, a rate, a key, a volume). Where one is needed:

- **Server:** a `vidino_*` convar for what the core itself does, documented in [packaging/server.cfg.example](packaging/server.cfg.example).
- **Client:** an option the player can set **in the launcher's Settings**. A key that exists only in `vidino.ini`
  is not accepted: players should never have to edit a file by hand. Everyday options go in the *In game* list,
  the rest under *Advanced*. [docs/RULES.md](docs/RULES.md#client-options) lists the four places to touch.
- **Resource:** anything that belongs to one resource (chat, player blips, voice, a game mode...) goes in a config
  file inside that resource's folder (`config.lua`), never in a `vidino_*` convar or `vidino.ini`. If the core has to
  act on it, the resource's script hands the value to a function of the core at start
  ([docs/RULES.md](docs/RULES.md#resource-options)).

Fewer options is better. Before adding one, ask whether the right default would do. An on/off switch for a feature
is not accepted; an old one is removed (feature always on) the next time its feature is touched.

## Rules that must not be broken

These protect people who already have VI-DINO installed. [docs/RULES.md](docs/RULES.md#4-rules-that-must-not-be-broken) has
the full text of each.

- **Old clients and servers keep working.** Never change the layout of an existing message; add a new one behind
  a `HELLO_<feature>` handshake.
- **The updater's trusted repositories** in `cli/src/update.rs` are never removed.
- **The installer's `AppId`** in `packaging/installer.iss` never changes.
- **The names of VI:MP that work here** (the project VI-DINO is based on) stay as [docs/RENAME.md](docs/RENAME.md) lists them.
- **Game natives, hashes and addresses are never guessed:** they are checked against ViceHook's `natives.h` or
  [docs/ENGINE-ADDRESSES.md](docs/ENGINE-ADDRESSES.md).

## Releases

Releases are made by the VI-DINO team. **Contributors never bump the version**: a pull request that changes
`version` in a `Cargo.toml` would publish a release the moment it is merged.

- **Beta:** the team sets a version such as `0.4.0-beta.1` on `develop`; the release workflow publishes it as a
  pre-release for players on the Beta channel.
- **Stable:** when a beta is good, `develop` goes into `main` with the version set to `0.4.0`; the workflow
  publishes it as the latest release for everyone.

The details are in [docs/RULES.md](docs/RULES.md#3-how-a-release-comes-out) and [docs/UPDATES.md](docs/UPDATES.md).
