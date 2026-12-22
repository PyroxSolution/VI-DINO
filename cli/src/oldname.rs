//! VI:MP, the project VI-DINO is based on (docs/RENAME.md), on the same PC. Both can be installed and used: each has its
//! own programs, folders, settings and client in the game. The first time VI-DINO runs it copies what a player of
//! VI:MP has (settings, saved servers, the key servers know them by), and nothing here moves, changes or deletes a file
//! of VI:MP's. Its client is set aside while a game of VI-DINO runs, as any other multiplayer's (modguard.rs).
//!
//! The client in the game picks its folders the same way (client/oldname.h).

use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::ini::Ini;

/// VI-DINO's folder in %APPDATA% and %LOCALAPPDATA%, and VI:MP's.
const FOLDER: &str = "VI-DINO";
const OLD_FOLDER: &str = "ViMP";

/// The section of config.ini and of the client's settings, and the one it has in VI:MP's.
pub const SECTION: &str = "vidino";
pub const OLD_SECTION: &str = "vimp";

/// VI:MP's client in a layer's mods.
pub const OLD_CLIENT: [&str; 2] = ["vimp.asi", "vimp_stream.dll"];
/// Its settings, beside vimp.asi.
pub const OLD_CLIENT_INI: &str = "vimp.ini";

/// What a player of VI:MP finds in VI-DINO too. Not what can be made again (downloads, the browser's data), nor what is
/// VI:MP's own business: the list of files it put in the game (mods-installed.txt), the server it hosts (which can be
/// large, docs/RENAME.md says how to bring it), its sign-ins.
const BRING: [(&str, &[&str]); 2] = [
    // The settings and saved servers; the player's own pages and theme.
    ("APPDATA", &["config.ini", "personal"]),
    // Who the player is to the servers they know (docs/SERVER-KEYS.md); what those servers' scripts saved on this PC.
    ("LOCALAPPDATA", &["license.key", "server-keys.key", "license-servers.txt", "profiles"]),
];

/// VI-DINO's folder in `base` (%APPDATA% or %LOCALAPPDATA%).
pub fn folder(base: &Path) -> PathBuf {
    base.join(FOLDER)
}

/// Copies what a player of VI:MP has into VI-DINO's folders: once, before anything makes them. Returns what it did, for the
/// log.
pub fn bring_over() -> Vec<String> {
    BRING
        .iter()
        .filter_map(|(var, what)| Some((PathBuf::from(std::env::var_os(var)?), what)))
        .filter_map(|(base, what)| match bring(&base, what) {
            Ok(got) if got.is_empty() => None,
            Ok(got) => Some(format!("copied from VI:MP ({}): {}", base.join(OLD_FOLDER).display(), got.join(", "))),
            Err(e) => Some(format!("could not copy from VI:MP: {e}")),
        })
        .collect()
}

/// `what` of VI:MP's folder in `base`, copied into ours, which it makes: all of it or nothing. Nothing if ours is there.
fn bring(base: &Path, what: &[&str]) -> Result<Vec<String>, String> {
    let (theirs, ours) = (base.join(OLD_FOLDER), base.join(FOLDER));
    let found: Vec<&str> = what.iter().copied().filter(|n| theirs.join(n).exists()).collect();
    if ours.exists() || found.is_empty() {
        return Ok(Vec::new());
    }
    // In a folder of its own first: two programs that start at once never see, or leave, half of it.
    let part = base.join(format!("{FOLDER}.{}.part", std::process::id()));
    let _ = std::fs::remove_dir_all(&part);
    let copied = std::fs::create_dir_all(&part)
        .map_err(|e| format!("cannot make {}: {e}", part.display()))
        .and_then(|()| found.iter().try_for_each(|n| copy(&theirs.join(n), &part.join(n))))
        .and_then(|()| if found.contains(&"config.ini") { only_the_players(&part.join("config.ini")) } else { Ok(()) });
    let done = match copied {
        Ok(()) => match std::fs::rename(&part, &ours) {
            Ok(()) => Ok(found.iter().map(|n| n.to_string()).collect()),
            Err(_) if ours.exists() => Ok(Vec::new()),
            Err(e) => Err(format!("cannot make {}: {e}", ours.display())),
        },
        Err(e) => Err(e),
    };
    let _ = std::fs::remove_dir_all(&part);
    done
}

/// Takes out of a copy of VI:MP's config.ini what it says of VI:MP itself: the version it stays on and its channel, what
/// its server.cfg was given, where its own files are.
fn only_the_players(config: &Path) -> Result<(), String> {
    let mut ctx = crate::Ctx { cfg: Ini::load(config), cfg_path: config.to_path_buf() };
    crate::unpin(&mut ctx);
    for key in ["update_channel", "server_cfg_moved", "asi", "stream_dll", "vicehook", "loader"] {
        ctx.cfg.remove(SECTION, key);
    }
    ctx.save()
}

/// A file, or a folder with all it has (no links: they could lead out of it).
fn copy(from: &Path, to: &Path) -> Result<(), String> {
    let kind = std::fs::symlink_metadata(from).map_err(|e| format!("cannot read {}: {e}", from.display()))?;
    if kind.is_dir() {
        std::fs::create_dir_all(to).map_err(|e| format!("cannot make {}: {e}", to.display()))?;
        for e in std::fs::read_dir(from).map_err(|e| format!("cannot read {}: {e}", from.display()))?.flatten() {
            copy(&e.path(), &to.join(e.file_name()))?;
        }
    } else if kind.is_file() {
        // A program may hold it for a moment (VI:MP saving its settings).
        let mut tries = 0;
        while let Err(e) = std::fs::copy(from, to) {
            tries += 1;
            if tries == 10 {
                return Err(format!("cannot copy {}: {e}", from.display()));
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
    Ok(())
}

/// The player's in-game settings in VI:MP (`vimp.ini`, in the first folder of `from` that has one) as the first
/// `mods\vidino.ini`: their values, on top of the example with its explanations. True if there were any.
pub fn copy_client_ini<'a>(from: impl Iterator<Item = &'a Path>, mods: &Path, example: Option<&Path>) -> Result<bool, String> {
    let new = mods.join("vidino.ini");
    let Some(old) = from.map(|m| m.join(OLD_CLIENT_INI)).find(|p| p.is_file()).filter(|_| !new.exists()) else {
        return Ok(false);
    };
    let mut ini = example.map(Ini::load).unwrap_or_default();
    // Not where its launcher is: the game asks that program for the server list and for pages.
    for (k, v) in Ini::load(&old).pairs(SECTION).into_iter().filter(|(k, _)| k != "nui_host") {
        ini.set(SECTION, &k, &v);
    }
    ini.save(&new).map_err(|e| format!("cannot write {}: {e}", new.display()))?;
    Ok(true)
}

/// Whether VI:MP's client is in this mods folder: the ViceHook.dll beside it, and its loader, are then VI:MP's too.
pub fn client_in(mods: &Path) -> bool {
    mods.join(OLD_CLIENT[0]).is_file()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("vidino-oldname-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    /// Every file under a folder with what it says, to see that nothing in it changed.
    fn all(dir: &Path) -> Vec<(PathBuf, String)> {
        let mut out = Vec::new();
        for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            match e.path() {
                p if p.is_dir() => out.extend(all(&p)),
                p => out.push((p.clone(), std::fs::read_to_string(&p).unwrap())),
            }
        }
        out.sort();
        out
    }

    #[test]
    fn a_new_player_gets_an_empty_start() {
        let base = tmp("new");
        assert_eq!(folder(&base), base.join("VI-DINO"));
        assert_eq!(bring(&base, &["config.ini"]), Ok(vec![]));
        // A VI:MP that has nothing to bring makes no folder either.
        std::fs::create_dir_all(base.join("ViMP").join("cache")).unwrap();
        assert_eq!(bring(&base, &["config.ini"]), Ok(vec![]));
        assert!(!base.join("VI-DINO").exists(), "nothing is made by looking");
        let _ = std::fs::remove_dir_all(&base);
    }

    /// The key servers know the player by comes along, and VI:MP keeps everything it had.
    #[test]
    fn a_player_of_vi_mp_is_copied_once_and_keeps_vi_mp() {
        let base = tmp("copy");
        let (theirs, ours) = (base.join("ViMP"), base.join("VI-DINO"));
        std::fs::create_dir_all(theirs.join("profiles").join("a server").join("kvp")).unwrap();
        std::fs::create_dir_all(theirs.join("cache")).unwrap();
        for (f, text) in [("license.key", "the player"), ("cache/big", "0"), ("profiles/a server/kvp/data", "1"), ("link.txt", "x")] {
            std::fs::write(theirs.join(f), text).unwrap();
        }
        let before = all(&theirs);
        let what = ["license.key", "server-keys.key", "profiles"];
        assert_eq!(bring(&base, &what), Ok(vec!["license.key".to_string(), "profiles".to_string()]));
        assert_eq!(std::fs::read_to_string(ours.join("license.key")).unwrap(), "the player");
        assert_eq!(std::fs::read_to_string(ours.join("profiles").join("a server").join("kvp").join("data")).unwrap(), "1");
        assert!(!ours.join("cache").exists() && !ours.join("link.txt").exists(), "only what is on the list");
        assert_eq!(all(&theirs), before, "VI:MP's folder is as it was");
        // Once: what changes in VI:MP later stays there.
        std::fs::write(theirs.join("license.key"), "another").unwrap();
        assert_eq!(bring(&base, &what), Ok(vec![]));
        assert_eq!(std::fs::read_to_string(ours.join("license.key")).unwrap(), "the player");
        assert_eq!(std::fs::read_dir(&base).unwrap().count(), 2, "no folder of its own is left");
        let _ = std::fs::remove_dir_all(&base);
    }

    /// The settings come under today's section; a version VI:MP was told to stay on, and where its files are, do not.
    #[test]
    fn the_settings_come_without_what_is_vi_mp_s() {
        let base = tmp("config");
        let theirs = base.join("ViMP").join("config.ini");
        std::fs::create_dir_all(theirs.parent().unwrap()).unwrap();
        let text = "[vimp]\nname=Alex\nlarp=C:\\larp\nauto_update=notify\nupdate_pin=0.3.6\nupdate_pin_mode=auto\nupdate_channel=beta\n\
                    server_cfg_moved=voice\nasi=C:\\ViMP\\vimp.asi\n\n[servers]\nHome=1.2.3.4:7788\n";
        std::fs::write(&theirs, text).unwrap();
        assert_eq!(bring(&base, &["config.ini"]), Ok(vec!["config.ini".to_string()]));
        let ours = Ini::load(&base.join("VI-DINO").join("config.ini"));
        assert_eq!(ours.pairs(SECTION), [("name".to_string(), "Alex".to_string()), ("larp".into(), "C:\\larp".into())]);
        assert_eq!(ours.get("servers", "Home").as_deref(), Some("1.2.3.4:7788"));
        assert_eq!(std::fs::read_to_string(&theirs).unwrap(), text);
        let _ = std::fs::remove_dir_all(&base);
    }

    /// Half a copy would make the player a stranger to the servers they know: it is all or nothing, and tried again.
    #[cfg(windows)]
    #[test]
    fn what_cannot_be_read_stops_the_copy_whole() {
        use std::os::windows::fs::OpenOptionsExt;
        let base = tmp("held");
        let theirs = base.join("ViMP");
        std::fs::create_dir_all(&theirs).unwrap();
        std::fs::write(theirs.join("license.key"), "k").unwrap();
        std::fs::write(theirs.join("server-keys.key"), "s").unwrap();
        let what = ["license.key", "server-keys.key"];
        let held = std::fs::OpenOptions::new().read(true).share_mode(0).open(theirs.join("server-keys.key")).unwrap();
        assert!(bring(&base, &what).unwrap_err().contains("server-keys.key"));
        assert_eq!(std::fs::read_dir(&base).unwrap().count(), 1, "nothing of ours is left behind");
        drop(held);
        assert_eq!(bring(&base, &what).unwrap().len(), 2);
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn the_in_game_settings_are_copied() {
        let mods = tmp("ini");
        let example = mods.join("example.ini");
        std::fs::write(&example, "; How it works\n[vidino]\n; how big the texts are\nui_scale=1.0\nvoice=1\n").unwrap();
        let here = || std::iter::once(mods.as_path());
        assert_eq!(copy_client_ini(here(), &mods, Some(&example)), Ok(false), "nothing to copy");
        let theirs = "; old words\n[vimp]\nui_scale=1.25\nnui_host=C:\\x\\vimp.exe\nempty=\n";
        std::fs::write(mods.join("vimp.ini"), theirs).unwrap();
        assert_eq!(copy_client_ini(here(), &mods, Some(&example)), Ok(true));
        assert_eq!(std::fs::read_to_string(mods.join("vimp.ini")).unwrap(), theirs, "VI:MP's stays as it is");
        let ini = Ini::load(&mods.join("vidino.ini"));
        assert_eq!(ini.get("vidino", "ui_scale").as_deref(), Some("1.25"));
        assert_eq!(ini.get("vidino", "voice").as_deref(), Some("1"));
        assert_eq!(ini.get("vidino", "nui_host"), None, "its launcher is not ours");
        let text = std::fs::read_to_string(mods.join("vidino.ini")).unwrap();
        assert!(text.contains("; How it works") && !text.contains("old words") && !text.contains("[vimp]"), "{text}");
        // Settings of ours are never written over.
        std::fs::write(mods.join("vimp.ini"), "[vimp]\nui_scale=3\n").unwrap();
        assert_eq!(copy_client_ini(here(), &mods, Some(&example)), Ok(false));
        assert_eq!(Ini::load(&mods.join("vidino.ini")).get("vidino", "ui_scale").as_deref(), Some("1.25"));
        // From the mods beside DinoLauncher's engine to DinoLauncher's own.
        let own = mods.join("own");
        std::fs::create_dir_all(&own).unwrap();
        assert_eq!(copy_client_ini([own.as_path(), &mods].into_iter(), &own, Some(&example)), Ok(true));
        assert_eq!(Ini::load(&own.join("vidino.ini")).get("vidino", "ui_scale").as_deref(), Some("3"));
        let _ = std::fs::remove_dir_all(&mods);
    }

    #[test]
    fn its_client_is_known_by_its_plugin() {
        let mods = tmp("client");
        std::fs::write(mods.join("vimp.ini"), "[vimp]\n").unwrap();
        assert!(!client_in(&mods) && !client_in(&mods.join("none")));
        std::fs::write(mods.join("vimp.asi"), "x").unwrap();
        assert!(client_in(&mods));
        let _ = std::fs::remove_dir_all(&mods);
    }
}
