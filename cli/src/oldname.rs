//! The project's first name. Up to 0.3.7-beta.1 VI-DINO was called VI:MP: its programs were `vimp.exe` and `vimp.asi`,
//! its settings were under `[vimp]` and its folders were `ViMP`. A player who had it keeps everything (settings, saved
//! servers, the key servers know them by, what was downloaded): this module finds what is left under that name and
//! gives it the new one. docs/RENAME.md lists every old name that still works, and why.
//!
//! The client in the game picks its folders and its settings the same way (client/oldname.h).

use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::ini::Ini;

/// VI-DINO's folder in %APPDATA% and %LOCALAPPDATA%, and the one it had.
const FOLDER: &str = "VI-DINO";
const OLD_FOLDER: &str = "ViMP";

/// The section of config.ini and of the client's settings, and the one it had.
pub const SECTION: &str = "vidino";
pub const OLD_SECTION: &str = "vimp";

/// The client's files in a layer's mods under the old name. Two clients cannot run in one game, so these leave as
/// ours go in.
pub const OLD_CLIENT: [&str; 2] = ["vimp.asi", "vimp_stream.dll"];
/// The client's settings under the old name, beside vimp.asi.
pub const OLD_CLIENT_INI: &str = "vimp.ini";

/// What a release under the old name had beside its launcher and this one has under another name. `vimp.exe` and
/// `vimp-server.exe` are not here: a release brings programs of those names that start ours (cli/src/bin/vimp.rs).
const OLD_RELEASE: [&str; 4] = ["vimp.asi", "vimp_stream.dll", "vimp-bot.exe", "vimp.ini.example"];

/// VI-DINO's folder in `base` (%APPDATA% or %LOCALAPPDATA%). The old one while it is the only one there: it moves as
/// the window opens (`move_folders`), and until then nobody may start a second one beside it.
pub fn folder(base: &Path) -> PathBuf {
    pick(base.join(OLD_FOLDER), base.join(FOLDER))
}

fn pick(old: PathBuf, new: PathBuf) -> PathBuf {
    if !new.exists() && old.is_dir() {
        old
    } else {
        new
    }
}

/// Gives the folders in %APPDATA% and %LOCALAPPDATA% their new name, whole. Only the window calls it, as it opens and
/// with no game running (`may_move`). One that a program still holds keeps its old name and is used as it is
/// (`folder`): the next start tries again. Returns what moved, for the log.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn move_folders() -> Vec<String> {
    ["APPDATA", "LOCALAPPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(PathBuf::from)
        .filter_map(|base| {
            let (old, new) = (base.join(OLD_FOLDER), base.join(FOLDER));
            // The browser of a launcher that just closed (an update) lets go of its files a moment later.
            for _ in 0..15 {
                match take_over(&old, &new) {
                    Took::Moved => return Some(format!("{} is now {}", old.display(), new.display())),
                    Took::Nothing => return None,
                    Took::Held => std::thread::sleep(Duration::from_millis(200)),
                }
            }
            Some(format!("{} is in use: it keeps its old name for now", old.display()))
        })
        .collect()
}

/// Whether the folders can move now: not while a game runs. A game from before the change has its files open there,
/// or would look for its key under the old name when it reconnects.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn may_move() -> bool {
    !crate::client_held() && !crate::modguard::runs("game_scarlett_master.exe")
}

#[derive(Debug, PartialEq)]
enum Took {
    Moved,
    Nothing,
    Held,
}

fn take_over(old: &Path, new: &Path) -> Took {
    if new.exists() || !old.is_dir() {
        return Took::Nothing;
    }
    match std::fs::rename(old, new) {
        Ok(()) => Took::Moved,
        Err(_) if new.exists() => Took::Nothing,
        Err(_) => Took::Held,
    }
}

/// The folder where a layer keeps the players' data for VI-DINO (`<layer>\vimp`), under its new name (`<layer>\vidino`):
/// made once per player from the layer's own data, which can take minutes. One a game holds stays in use as it is.
pub fn layer_folder(root: &Path) -> PathBuf {
    let (old, new) = (root.join(OLD_SECTION), root.join(SECTION));
    // Ours has one folder per player, each with its `data`. Anything else of that name is not ours to move.
    let ours = std::fs::read_dir(&old).is_ok_and(|d| d.flatten().any(|e| e.path().join("data").is_dir()));
    if ours {
        take_over(&old, &new);
        return pick(old, new);
    }
    new
}

/// The player's in-game settings under the old name (`vimp.ini`, in the first folder of `from` that has one) become
/// `mods\vidino.ini`: their values, on top of the example with its explanations. The old file goes once they are
/// written, as nothing reads it any more. True if there were any.
pub fn take_client_ini<'a>(from: impl Iterator<Item = &'a Path>, mods: &Path, example: Option<&Path>) -> Result<bool, String> {
    let new = mods.join("vidino.ini");
    let Some(old) = from.map(|m| m.join(OLD_CLIENT_INI)).find(|p| p.is_file()).filter(|_| !new.exists()) else {
        return Ok(false);
    };
    let was = Ini::load(&old);
    let mut ini = example.map(Ini::load).unwrap_or_default();
    for (k, v) in was.pairs(SECTION) {
        ini.set(SECTION, &k, &v);
    }
    ini.save(&new).map_err(|e| format!("cannot write {}: {e}", new.display()))?;
    let _ = std::fs::remove_file(&old);
    Ok(true)
}

/// Takes the client under its old name out of a layer's mods. Err: the file a running game holds.
pub fn take_out_client(mods: &Path) -> Result<Vec<PathBuf>, PathBuf> {
    let mut gone = Vec::new();
    for p in OLD_CLIENT.iter().map(|f| mods.join(f)).filter(|p| p.is_file()) {
        if std::fs::remove_file(&p).is_err() {
            return Err(p);
        }
        gone.push(p);
    }
    Ok(gone)
}

/// The same in the `mods` beside DinoLauncher's engine, when DinoLauncher has a folder of its own for them and ours goes
/// there (`Runtime::engine_mods`): the engine loads both. The ViceHook.dll the old client brought leaves with it, unless
/// another plugin (.asi) there may need it.
pub fn take_out_of_engine(mods: &Path) -> Result<Vec<PathBuf>, PathBuf> {
    let mut gone = take_out_client(mods)?;
    let plugin = |e: std::fs::DirEntry| e.path().extension().is_some_and(|x| x.eq_ignore_ascii_case("asi"));
    let hook = mods.join("ViceHook.dll");
    if !gone.is_empty() && hook.is_file() && !std::fs::read_dir(mods).is_ok_and(|d| d.flatten().any(plugin)) {
        std::fs::remove_file(&hook).map_err(|_| hook.clone())?;
        gone.push(hook);
    }
    Ok(gone)
}

/// After a launcher with the old name updated itself to this one: what it left beside us that has another name now
/// goes, and the fingerprints it wrote (of the files it knew) are written again with ours. Only in a release's folder
/// that has the new client; returns whether there was anything to do.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn tidy_release(dir: &Path) -> bool {
    use crate::client_digest;
    if !dir.join("vidino.asi").is_file() || !client_digest::manifest_path(dir).is_file() {
        return false;
    }
    let gone = OLD_RELEASE.iter().filter(|f| std::fs::remove_file(dir.join(f)).is_ok()).count();
    if gone > 0 {
        let _ = client_digest::write_digest(dir);
    }
    gone > 0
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

    #[test]
    fn a_new_player_gets_the_new_folder() {
        let base = tmp("new");
        assert_eq!(folder(&base), base.join("VI-DINO"));
        assert_eq!(take_over(&base.join("ViMP"), &base.join("VI-DINO")), Took::Nothing);
        assert!(!base.join("VI-DINO").exists(), "nothing is made by looking");
        let _ = std::fs::remove_dir_all(&base);
    }

    /// The key servers know the player by is in that folder: it must come along, and never be made twice.
    #[test]
    fn the_old_folder_moves_whole() {
        let base = tmp("move");
        let (old, new) = (base.join("ViMP"), base.join("VI-DINO"));
        std::fs::create_dir_all(old.join("cache").join("files")).unwrap();
        std::fs::write(old.join("license.key"), "the player").unwrap();
        assert_eq!(folder(&base), old, "until it moves, it is the one used");
        assert_eq!(take_over(&old, &new), Took::Moved);
        assert_eq!(folder(&base), new);
        assert!(!old.exists());
        assert_eq!(std::fs::read_to_string(new.join("license.key")).unwrap(), "the player");
        assert!(new.join("cache").join("files").is_dir());
        // An old launcher opened again makes its own: ours stays, and nothing is mixed.
        std::fs::create_dir_all(&old).unwrap();
        assert_eq!(take_over(&old, &new), Took::Nothing);
        assert_eq!(folder(&base), new);
        let _ = std::fs::remove_dir_all(&base);
    }

    #[cfg(windows)]
    #[test]
    fn a_folder_in_use_stays_as_it_is() {
        use std::os::windows::fs::OpenOptionsExt;
        let base = tmp("held");
        let (old, new) = (base.join("ViMP"), base.join("VI-DINO"));
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("license.key"), "k").unwrap();
        let f = std::fs::OpenOptions::new().read(true).share_mode(1).open(old.join("license.key")).unwrap();
        assert_eq!(take_over(&old, &new), Took::Held);
        assert_eq!(folder(&base), old);
        drop(f);
        assert_eq!(take_over(&old, &new), Took::Moved);
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn the_players_data_in_a_layer_moves_once() {
        let root = tmp("layer");
        assert_eq!(layer_folder(&root), root.join("vidino"));
        // A folder of that name that is not ours stays.
        std::fs::create_dir_all(root.join("vimp").join("src")).unwrap();
        assert_eq!(layer_folder(&root), root.join("vidino"));
        assert!(root.join("vimp").join("src").is_dir());
        std::fs::create_dir_all(root.join("vimp").join("Alex").join("data")).unwrap();
        std::fs::write(root.join("vimp").join("Alex").join("data.made"), "from").unwrap();
        assert_eq!(layer_folder(&root), root.join("vidino"));
        assert!(root.join("vidino").join("Alex").join("data").is_dir() && root.join("vidino").join("Alex").join("data.made").is_file());
        assert!(!root.join("vimp").exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn the_in_game_settings_come_along() {
        let mods = tmp("ini");
        let example = mods.join("example.ini");
        std::fs::write(&example, "; How it works\n[vidino]\n; how big the texts are\nui_scale=1.0\nvoice=1\n").unwrap();
        let here = || std::iter::once(mods.as_path());
        assert_eq!(take_client_ini(here(), &mods, Some(&example)), Ok(false), "nothing to take");
        std::fs::write(mods.join("vimp.ini"), "; old words\n[vimp]\nui_scale=1.25\nnui_host=C:\\x\\vimp.exe\nempty=\n").unwrap();
        assert_eq!(take_client_ini(here(), &mods, Some(&example)), Ok(true));
        assert!(!mods.join("vimp.ini").exists());
        let ini = Ini::load(&mods.join("vidino.ini"));
        assert_eq!(ini.get("vidino", "ui_scale").as_deref(), Some("1.25"));
        assert_eq!(ini.get("vidino", "voice").as_deref(), Some("1"));
        assert_eq!(ini.get("vidino", "nui_host").as_deref(), Some("C:\\x\\vimp.exe"));
        let text = std::fs::read_to_string(mods.join("vidino.ini")).unwrap();
        assert!(text.contains("; How it works") && !text.contains("old words") && !text.contains("[vimp]"), "{text}");
        // Settings under the new name are never written over.
        std::fs::write(mods.join("vimp.ini"), "[vimp]\nui_scale=3\n").unwrap();
        assert_eq!(take_client_ini(here(), &mods, Some(&example)), Ok(false));
        assert_eq!(Ini::load(&mods.join("vidino.ini")).get("vidino", "ui_scale").as_deref(), Some("1.25"));
        // From the mods beside DinoLauncher's engine to DinoLauncher's own.
        let own = mods.join("own");
        std::fs::create_dir_all(&own).unwrap();
        assert_eq!(take_client_ini([own.as_path(), &mods].into_iter(), &own, Some(&example)), Ok(true));
        assert_eq!(Ini::load(&own.join("vidino.ini")).get("vidino", "ui_scale").as_deref(), Some("3"));
        assert!(!mods.join("vimp.ini").exists());
        let _ = std::fs::remove_dir_all(&mods);
    }

    #[test]
    fn the_old_client_leaves_the_mods() {
        let mods = tmp("mods");
        for f in ["vimp.asi", "vimp_stream.dll", "ViceHook.dll", "vimp.log"] {
            std::fs::write(mods.join(f), f).unwrap();
        }
        assert_eq!(take_out_client(&mods).unwrap(), vec![mods.join("vimp.asi"), mods.join("vimp_stream.dll")]);
        assert!(mods.join("ViceHook.dll").is_file() && mods.join("vimp.log").is_file());
        assert_eq!(take_out_client(&mods).unwrap(), Vec::<PathBuf>::new());
        let _ = std::fs::remove_dir_all(&mods);
    }

    #[test]
    fn the_old_client_leaves_the_engine_s_mods_too() {
        let mods = tmp("engine-mods");
        let put = |names: &[&str]| names.iter().for_each(|f| std::fs::write(mods.join(f), f).unwrap());
        // Another plugin there needs ViceHook.
        put(&["vimp.asi", "ViceHook.dll", "other.asi"]);
        assert_eq!(take_out_of_engine(&mods).unwrap(), vec![mods.join("vimp.asi")]);
        // Without the old client, ViceHook.dll is not ours to take.
        std::fs::remove_file(mods.join("other.asi")).unwrap();
        assert_eq!(take_out_of_engine(&mods).unwrap(), Vec::<PathBuf>::new());
        put(&["vimp.asi"]);
        assert_eq!(take_out_of_engine(&mods).unwrap(), vec![mods.join("vimp.asi"), mods.join("ViceHook.dll")]);
        assert_eq!(take_out_of_engine(&mods.join("none")).unwrap(), Vec::<PathBuf>::new());
        let _ = std::fs::remove_dir_all(&mods);
    }

    #[test]
    fn an_update_from_the_old_name_is_tidied_up() {
        let dir = tmp("tidy");
        for f in ["vimp.exe", "vimp-server.exe", "vimp.asi", "vimp_stream.dll", "vimp-bot.exe", "vimp.ini.example", "ViceHook.dll"] {
            std::fs::write(dir.join(f), f).unwrap();
        }
        assert!(!tidy_release(&dir), "an old install is left alone");
        assert!(dir.join("vimp.asi").is_file());
        // The old launcher put our files in and wrote the fingerprints of the names it knew.
        std::fs::write(dir.join("vidino.asi"), "asi").unwrap();
        std::fs::write(dir.join("client.sha256"), format!("{}\tvimp.asi\n", "a".repeat(64))).unwrap();
        assert!(tidy_release(&dir));
        assert!(!dir.join("vimp.asi").exists() && !dir.join("vimp_stream.dll").exists());
        assert!(!dir.join("vimp-bot.exe").exists() && !dir.join("vimp.ini.example").exists());
        assert!(dir.join("vimp.exe").is_file() && dir.join("vimp-server.exe").is_file(), "ours, under the old names");
        let sums = std::fs::read_to_string(dir.join("client.sha256")).unwrap();
        assert!(sums.contains("\tvidino.asi\n") && sums.contains("\tViceHook.dll\n") && !sums.contains("vimp.asi"), "{sums}");
        assert!(!tidy_release(&dir), "once");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
