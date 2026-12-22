//! The game layers ("builds") VI-DINO can start the game with, and what differs between them.
//!
//! Every layer here runs the same game (Xbox Series 1.0.2.1, `game_scarlett_master.exe`), and ViceHook finds
//! it under each one (by its PDB name, or a `<layer>-image-*` module), so vidino.asi is the same everywhere. What
//! differs is the program, the prefix of its variables, where it loads mods from and where it keeps its files:
//!
//! | family  | program (in the folder)        | variables  | mods                                              |
//! |---------|--------------------------------|------------|---------------------------------------------------|
//! | larp    | `bin\larp.exe`                 | `LARP_*`   | `<folder>\mods` (larp loads it; an older larp     |
//! |         |                                |            | without its own loader gets ViceHook's loader)    |
//! | victory | `victory.exe`, `bin\`, `target\release\` | `VICTORY_*` | none of its own: ViceHook's loader beside the program, `mods` by it |
//! | bogdy   | `victory-amd.exe`, `bogdy.exe` | `BOGDY_*`  | `<folder>\mods` (loads its own; else ViceHook's loader) |
//! | darner  | `bin\darner.exe`               | `DARNER_*` | `%DARNER_HOME%\mods`, else `%LOCALAPPDATA%\darner\mods` |
//! | custom  | a command line (`runtime_command`) | -      | `runtime_mods`                                    |
//!
//! larp's forks (larp-amd, GIMZZY's build, ...) are larp: same program name, same variables, same folders.
//! DinoLauncher is larp too: a launcher of its own around a larp fork, its engine. The folder people pick is the one with
//! `DinoLauncher.exe`, with the engine in its `motor\`, saves and settings.ini in `datos\`, caches in `cache\` and mods in
//! `mods\`, unless its settings say otherwise ([`Dino`]). The engine loads those mods only when `LARP_MODS_DIR` names
//! them, and the options chosen there are asked of it (`DinoLauncher.exe --plan play`, which starts nothing).
//! The engine by itself plays too ([`engine`] has its files' names): alone in its folder, `mods` beside it, saves,
//! settings.ini and caches where its own launcher puts them (`paths.dataDir` / `cacheDir` in the `launcher-config.json`
//! it has in %APPDATA%, by default that folder's `data` and `cache`), else in `%LOCALAPPDATA%\larp`. For one
//! AmericasLauncher installed, its config.json says the console and resolution (`Runtime::launcher_choices`).
//! VIctory Bogdy (`ByBogdy/victory-bogdy`, `victory-amd.exe` / `bogdy.exe`) has its own `mods` loader
//! (`BOGDY_NO_MODS`), `BOGDY_*` variables, `game-folder.txt` (or `%LOCALAPPDATA%\VIctoryBogdy\launcher\config.json`),
//! and saves/caches under `%LOCALAPPDATA%\VIctoryBogdy\` (`data` and `bogdy-cache`, or `<folder>\data` / `cache`).
//! Other forks that renamed the program (minixs, ...) are found by what is inside it: a program that reads
//! `LARP_DATA_DIR` is larp, `DARNER_DATA_DIR` Darner, `BOGDY_DATA_DIR` VIctory Bogdy, `VICTORY_DATA_DIR` VIctory
//! (`family_by_signature`), so a new fork plays without a VI-DINO release; the names above are only the quick way.
//! All programs start the game the same way: `<exe> run <game> --console series-x --execute`.
//! Their networks only cut the game's own connections; vidino.asi's Winsock is the host's and goes out.
//!
//! config.ini: `larp` is the layer's folder (the key keeps its old name), `runtime` = auto (default) | larp |
//! victory | bogdy | darner | custom; for custom, `runtime_command` (`{game}` stands for the game exe) and `runtime_mods`.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use crate::update::Json;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Family {
    Larp,
    Victory,
    Bogdy,
    Darner,
    Custom,
}

impl Family {
    pub fn word(self) -> &'static str {
        match self {
            Family::Larp => "larp",
            Family::Victory => "victory",
            Family::Bogdy => "bogdy",
            Family::Darner => "darner",
            Family::Custom => "custom",
        }
    }

    /// A family from config.ini or `--runtime`; None for "auto" (or an empty value).
    pub fn parse(s: &str) -> Result<Option<Family>, String> {
        match s.trim().to_ascii_lowercase().as_str() {
            "" | "auto" => Ok(None),
            "larp" | "larpcity" | "cnf" | "larp-amd" | "gimzzy" => Ok(Some(Family::Larp)),
            "victory" | "raptor" | "victory-nvidia" | "vicious" => Ok(Some(Family::Victory)),
            "bogdy" | "victory-bogdy" | "victory_bogdy" | "victory-amd" | "victory_amd" => Ok(Some(Family::Bogdy)),
            "darner" => Ok(Some(Family::Darner)),
            "custom" => Ok(Some(Family::Custom)),
            o => Err(format!("runtime: {o} is not auto, larp, victory, bogdy, darner or custom")),
        }
    }

    /// The program's file names: those of every known build of the family ([`BUILDS`]).
    fn exe_names(self) -> Vec<&'static str> {
        BUILDS.iter().filter(|b| b.family == self).flat_map(|b| b.exes.iter().copied()).collect()
    }

    /// The family's name for people.
    pub fn name(self) -> &'static str {
        match self {
            Family::Larp => "larp",
            Family::Victory => "VIctory",
            Family::Bogdy => "VIctory Bogdy",
            Family::Darner => "Darner",
            Family::Custom => "a custom layer",
        }
    }

    /// The prefix of the layer's variables (none for custom).
    pub fn prefix(self) -> &'static str {
        match self {
            Family::Larp => "LARP_",
            Family::Victory => "VICTORY_",
            Family::Bogdy => "BOGDY_",
            Family::Darner => "DARNER_",
            Family::Custom => "",
        }
    }

    /// Whether it takes the folder of NVIDIA's DLSS files in `<prefix>DLSS_PATH` (larp, Darner and VIctory Bogdy;
    /// upstream VIctory forks such as Raptor find theirs themselves).
    pub fn has_dlss_path(self) -> bool {
        matches!(self, Family::Larp | Family::Darner | Family::Bogdy)
    }
}

/// A known build ("port"): one row per build in [`BUILDS`]. A new port of a family VI-DINO already knows is one row
/// there and nothing else: the family says how it starts, where its mods and files go and which variables it
/// reads. A port that is not in the table still plays when its program reads a family's `<PREFIX>DATA_DIR`
/// ([`family_by_signature`]); the row only gives it its name and lets VI-DINO find it by its file name.
pub struct Build {
    /// What people call it: "DinoLauncher", "VIctory Raptor"...
    pub name: &'static str,
    pub family: Family,
    /// Its program's file names, lower case. Empty for a port that kept its family's program name: it is then
    /// told by its folder's name.
    pub exes: &'static [&'static str],
    /// Words in its folder's name (lower case): how a port that kept its family's program name is named, and
    /// which folders the quick setup looks into on this PC.
    pub words: &'static [&'static str],
}

/// DinoLauncher's engine, by the names its files have on disk. This is the one place that says them: code has to match
/// them as they are, and everything VI-DINO shows or writes says "DinoLauncher" or "DinoLauncher's engine".
///
/// People have that engine without DinoLauncher too: alone in a folder, with the settings its own launcher keeps in
/// %APPDATA%, or as AmericasLauncher installs it. The quick setup does not offer a folder like that (it offers
/// DinoLauncher), but one already chosen plays as it did.
pub mod engine {
    /// Its program.
    pub const EXE: &str = "vodka.exe";
    /// Its own launcher's folder in %APPDATA%. The `launcher-config.json` there is written as DinoLauncher's settings.
    pub const HOME: &str = "app.skuza.vodka";
    /// The fork of it for AMD cards has the same program name: its folder in %APPDATA%, and the word in the name of the
    /// folder it is in.
    pub const HOME_RDNA: &str = "app.vglalala.vodka-rdna";
    pub const RDNA: &str = "vodka-rdna";
    /// What AmericasLauncher calls the two in its config.json, and its key for the folder of the first one's data.
    pub const AMERICAS: &str = "vodka";
    pub const AMERICAS_RDNA: &str = RDNA;
    pub const AMERICAS_ROOT: &str = "VodkaRoot";

    /// Whether `exe` is that engine.
    pub fn is(exe: &std::path::Path) -> bool {
        exe.file_name().is_some_and(|n| n.eq_ignore_ascii_case(EXE))
    }
}

/// Every build VI-DINO knows by name. Ports that kept the program name of their family go before the family's own
/// row (their folder name is what tells them apart).
pub const BUILDS: &[Build] = &[
    Build { name: "larp-amd", family: Family::Larp, exes: &[], words: &["larp-amd", "larp_amd"] },
    Build { name: "GIMZZY", family: Family::Larp, exes: &[], words: &["gimzzy"] },
    Build { name: DINO, family: Family::Larp, exes: &[], words: &["dinolaunch"] },
    Build { name: "larp", family: Family::Larp, exes: &["larp.exe"], words: &["larp"] },
    Build { name: "DinoLauncher engine", family: Family::Larp, exes: &[engine::EXE], words: &[] },
    Build { name: "minixs", family: Family::Larp, exes: &["minixs.exe"], words: &["minixs"] },
    Build { name: "VIctory Bogdy", family: Family::Bogdy, exes: &["victory-amd.exe", "bogdy.exe"], words: &["bogdy"] },
    Build { name: "VIctory Raptor", family: Family::Victory, exes: &[], words: &["raptor"] },
    Build { name: "VIcious Scarlett", family: Family::Victory, exes: &[], words: &["vicious"] },
    Build { name: "VIctory", family: Family::Victory, exes: &["victory.exe"], words: &["victory"] },
    Build { name: "Darner", family: Family::Darner, exes: &["darner.exe"], words: &["darner"] },
];

/// The known build a program of `family` in `root` is: a port named in the folder's name first (it kept the
/// family's program name), else the one whose program it is.
pub fn build_of(family: Family, exe: &Path, root: &Path) -> Option<&'static Build> {
    let folder = root.file_name().map(|n| n.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    let program = exe.file_name().map(|n| n.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    let mine = || BUILDS.iter().filter(move |b| b.family == family);
    mine()
        .find(|b| b.exes.is_empty() && b.words.iter().any(|w| folder.contains(w)))
        .or_else(|| mine().find(|b| b.exes.contains(&program.as_str())))
}

/// The layer VI-DINO plays with.
#[derive(Clone, Debug)]
pub struct Runtime {
    pub family: Family,
    /// The folder picked in Settings (config `larp`): where logs and VI-DINO's own data go.
    pub root: PathBuf,
    /// The program (custom: the first word of the command).
    pub exe: PathBuf,
    /// Where ViceHook.dll, vidino.asi and vidino.ini go.
    pub mods: PathBuf,
    /// ViceHook's loader (`xinput1_4.dll`) goes beside the program: the layer has no mods loader of its own.
    pub loader: bool,
    /// For custom: the whole command line, `{game}` for the game exe.
    pub command: Option<String>,
    /// The engine loads `mods` only when `LARP_MODS_DIR` names it: DinoLauncher keeps them apart from its engine.
    pub mods_named: bool,
    /// The `mods` beside that engine, which it loads too. VI:MP did not know DinoLauncher and put its client there.
    pub engine_mods: Option<PathBuf>,
    /// The DinoLauncher this engine belongs to.
    dino: Option<Dino>,
}

/// The places a layer keeps its program: `bin\`, the folder itself, `target\release\`, `target\amd\`.
fn places(dir: &Path) -> [PathBuf; 4] {
    let target = dir.join("target");
    [dir.join("bin"), dir.to_path_buf(), target.join("release"), target.join("amd")]
}

/// The program of `family` in `dir`, or in the usual places under it, by its known names.
fn find_exe(dir: &Path, family: Family) -> Option<PathBuf> {
    let places = places(dir);
    family.exe_names().iter().flat_map(|name| places.iter().map(move |d| d.join(name))).find(|p| p.is_file())
}

/// A program in the usual places under `dir` whose signature is one of `families` (a fork that renamed it),
/// earlier families first. Each program is read once.
fn find_by_signature(dir: &Path, families: &[Family]) -> Option<(Family, PathBuf)> {
    let found: Vec<(Family, PathBuf)> =
        places(dir).iter().flat_map(|d| candidates(d)).filter_map(|p| family_by_signature(&p).map(|f| (f, p))).collect();
    families.iter().find_map(|w| found.iter().find(|(f, _)| f == w).cloned())
}

/// Programs that are surely not a game layer: the game, VI-DINO itself, installers, runtimes and the launchers that
/// start a layer. AmericasLauncher holds `LARP_DATA_DIR` too (it starts LarpCity's larp), and players often put it
/// in the game's folder: taken for the layer, VI-DINO started the launcher, which asks for administrator rights, and
/// Windows refused it (os error 740). DinoLauncher holds it as well.
fn not_a_layer(name: &str) -> bool {
    // "vimp": VI-DINO's programs under the name they had before (docs/RENAME.md).
    const SKIP: [&str; 9] =
        ["game_scarlett_master", "vidino", "vimp", "unins", "vc_redist", "dxsetup", "crashpad", "americaslauncher", "dinolaunch"];
    SKIP.iter().any(|s| name.starts_with(s))
}

/// Whether two paths name the same file, whatever their case, slashes or links.
fn same_path(a: &Path, b: &Path) -> bool {
    let real = |p: &Path| p.canonicalize().unwrap_or_else(|_| p.to_path_buf()).to_string_lossy().to_lowercase();
    real(a) == real(b)
}

/// DinoLauncher's name in [`BUILDS`].
const DINO: &str = "DinoLauncher";

/// Its program, by its name and by the one it had before.
const DINO_EXES: [&str; 2] = ["DinoLauncher.exe", "DinoLaunch.exe"];

/// A DinoLauncher on this PC. Each of its folders is beside its program, or where its settings
/// (`config\dinolauncher.json`, `paths`) say.
#[derive(Clone, Debug)]
struct Dino {
    /// Where it keeps everything: its program's folder, or %LOCALAPPDATA%\DinoLauncher when it cannot write there.
    home: PathBuf,
    program: Option<PathBuf>,
    /// The settings file's text; empty before DinoLauncher was first opened.
    settings: String,
}

impl Dino {
    /// The one in `dir`: with its settings, or with its program.
    fn at(dir: &Path) -> Option<Dino> {
        let settings = |home: &Path| {
            ["dinolauncher.json", "dinolaunch.json"].iter().find_map(|f| std::fs::read_to_string(home.join("config").join(f)).ok())
        };
        let program = DINO_EXES.iter().map(|n| dir.join(n)).find(|p| p.is_file());
        if let Some(settings) = settings(dir) {
            return Some(Dino { home: dir.to_path_buf(), program, settings });
        }
        program.as_ref()?;
        // Not opened yet, or in a folder it cannot write in (Program Files): then nothing of it is here.
        let local = std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("DinoLauncher"));
        let away = local.filter(|_| [dir.join("motor"), dir.to_path_buf()].iter().all(|d| find_exe(d, Family::Larp).is_none()));
        Some(match away.and_then(|home| settings(&home).map(|s| (home, s))) {
            Some((home, settings)) => Dino { home, program, settings },
            None => Dino { home: dir.to_path_buf(), program, settings: String::new() },
        })
    }

    /// The one a player means by `path`, and the engine it starts: `path` is its folder, its program, or that engine
    /// (in `<folder>\motor\`): people pick that one too, and a game names it to change servers (client/lobby.h,
    /// `layerExe`). The folder is then DinoLauncher's, not `motor\`.
    fn find(path: &Path) -> Option<(Dino, PathBuf)> {
        let whole = |dir: &Path| Dino::at(dir).and_then(|d| d.engine().map(|e| (d, e)));
        let is_program = path.file_name().is_some_and(|n| DINO_EXES.iter().any(|d| n.eq_ignore_ascii_case(d)));
        let engine = if path.is_file() {
            if is_program {
                return whole(path.parent()?);
            }
            path.to_path_buf()
        } else {
            if let Some(found) = whole(path) {
                return Some(found);
            }
            find_exe(path, Family::Larp)?
        };
        engine.ancestors().skip(1).take(3).filter_map(whole).find(|(_, e)| same_path(e, &engine))
    }

    fn path(&self, key: &str) -> Option<PathBuf> {
        let paths = self.settings.find("\"paths\"").map(|at| &self.settings[at..])?;
        json_string(paths, key).map(PathBuf::from)
    }

    /// The engine it starts: the one its settings name, else the one in `motor\` (the settings of a folder that was
    /// moved or renamed still name the old place).
    fn engine(&self) -> Option<PathBuf> {
        self.path("engineExe").filter(|p| p.is_file()).or_else(|| find_exe(&self.home.join("motor"), Family::Larp))
    }

    /// A folder its settings name, or the one in its own folder when they name none, or one that is gone.
    fn folder(&self, key: &str, sub: &str) -> PathBuf {
        let own = self.home.join(sub);
        self.path(key).filter(|named| named.is_dir() || !own.is_dir()).unwrap_or(own)
    }

    /// Its mods folder, apart from the engine's. None when its settings name none: then only the engine's `mods` loads.
    fn mods(&self) -> Option<PathBuf> {
        self.path("modsDir")?;
        Some(self.folder("modsDir", "mods")).filter(|d| d.is_dir())
    }

    /// What it starts its engine with. DinoLauncher itself says it, so every option chosen there counts (some depend on
    /// the screen and the graphics card); if it does not, what its settings say.
    fn choices(&self) -> LauncherChoices {
        if let Some(said) = self.plan().and_then(|text| LauncherChoices::from_dino_plan(&text)) {
            return said;
        }
        let mut c = LauncherChoices::from_settings(&self.settings);
        c.console = c.console.or_else(|| Some("s".into())); // its default
        let keys = self.path("bindings").filter(|p| p.is_file());
        let keys = keys.unwrap_or_else(|| self.folder("dataDir", "datos").join("bindings.ini"));
        if keys.is_file() {
            c.env.push(("LARP_MNK_BINDINGS".into(), keys.display().to_string()));
        }
        c.note = Some("DinoLauncher did not say what it starts its engine with: of its options, only the console, resolution, VSync, tearing, MFG-Unlocker and key bindings count");
        c
    }

    /// What `DinoLauncher.exe --plan play` answers: the arguments and variables it would start its engine with, as JSON.
    /// It starts nothing, changes nothing and takes about a second. None: no program here, one from before it had that
    /// command (it would open its window), a setup it refuses to start, or no answer in 10 s.
    fn plan(&self) -> Option<String> {
        let program = self.program.as_ref().filter(|p| file_has(p, "--plan"))?;
        let answer = std::env::temp_dir().join(format!("vidino-dino-plan-{}.json", std::process::id()));
        let mut c = Command::new(program);
        c.args(["--plan", "play", "--out"]).arg(&answer).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = c.spawn().ok()?;
        let start = Instant::now();
        let well = loop {
            match child.try_wait() {
                Ok(Some(status)) => break status.success(),
                Ok(None) if start.elapsed() < Duration::from_secs(10) => std::thread::sleep(Duration::from_millis(20)),
                _ => {
                    let _ = child.kill();
                    let _ = child.wait();
                    break false;
                }
            }
        };
        let text = std::fs::read_to_string(&answer).ok();
        let _ = std::fs::remove_file(&answer);
        text.filter(|_| well)
    }
}

/// The folders AmericasLauncher installed a larp build in (LarpCity, CNF, larp-amd, GIMZZY): the ones its
/// `config.json` names (`CnfFolder`...), then the `cnf-larp*` folders of %LOCALAPPDATA%. For the quick setup, and
/// for the message to a player who chose AmericasLauncher itself.
pub fn americas_launcher_layers() -> Vec<PathBuf> {
    let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) else { return Vec::new() };
    let text = std::fs::read_to_string(local.join("AmericasLauncher").join("config.json")).unwrap_or_default();
    let mut out: Vec<PathBuf> = ["CnfFolder", "CnfCommunityFolder", "CnfAmdFolder", "CnfGimzzyFolder"]
        .iter()
        .filter_map(|k| json_string(&text, k))
        .map(PathBuf::from)
        .filter(|p| p.is_dir())
        .collect();
    if let Ok(entries) = std::fs::read_dir(&local) {
        out.extend(
            entries
                .flatten()
                .filter(|e| e.file_name().to_string_lossy().to_ascii_lowercase().starts_with("cnf-larp"))
                .map(|e| e.path())
                .filter(|p| p.is_dir()),
        );
    }
    let mut seen = std::collections::HashSet::new();
    out.retain(|p| seen.insert(p.to_string_lossy().to_ascii_lowercase()));
    out
}

/// The .exe files in `dir` that could be a layer's program, by name, at most a few (each one is read whole).
fn candidates(dir: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut exes: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe")) && p.is_file())
        .filter(|p| !not_a_layer(&p.file_name().unwrap_or_default().to_string_lossy().to_ascii_lowercase()))
        .collect();
    exes.sort();
    exes.truncate(8);
    exes
}

/// Which family a program is by what it reads: the data folder variable of each family (`LARP_DATA_DIR`...).
/// larp first: it comes from VIctory and may still hold VIctory's names. Bogdy before VIctory for the same reason.
pub fn family_by_signature(exe: &Path) -> Option<Family> {
    let Ok(bytes) = std::fs::read(exe) else { return None };
    [Family::Larp, Family::Darner, Family::Bogdy, Family::Victory]
        .into_iter()
        .find(|f| bytes_have(&bytes, &format!("{}DATA_DIR", f.prefix())))
}

/// A layer built from its source: `dir` or a folder above it is a Rust workspace or a git checkout (larp, or
/// DinoLauncher's engine as AmericasLauncher installs it, in `<repo>\target\release\`). Newer larp builds refuse to keep
/// game data anywhere inside that tree, so VI-DINO's own data folder cannot be there.
pub fn in_source_tree(dir: &Path) -> bool {
    dir.ancestors().any(|d| d.join("Cargo.toml").is_file() || d.join(".git").exists())
}

/// The folder people mean for a program: the one above `bin` or `target\<profile>`, else its own.
fn root_of(exe: &Path) -> PathBuf {
    let dir = exe.parent().map(Path::to_path_buf).unwrap_or_default();
    let is = |p: &Path, n: &str| p.file_name().is_some_and(|f| f.eq_ignore_ascii_case(n));
    if is(&dir, "bin") {
        return dir.parent().map(Path::to_path_buf).unwrap_or(dir);
    }
    if (is(&dir, "release") || is(&dir, "amd")) && dir.parent().is_some_and(|t| is(t, "target")) {
        return dir.parent().and_then(Path::parent).map(Path::to_path_buf).unwrap_or(dir);
    }
    dir
}

/// Which family a program is: by its file name, else by its signature.
fn family_of_exe(exe: &Path) -> Option<Family> {
    let n = exe.file_name()?.to_string_lossy().to_ascii_lowercase();
    BUILDS.iter().find(|b| b.exes.contains(&n.as_str())).map(|b| b.family).or_else(|| family_by_signature(exe))
}

/// Whether `path` is DinoLauncher's folder, or its program: when [`detect`] finds no build in it, what is missing is
/// the engine it starts.
pub fn is_dino(path: &Path) -> bool {
    if path.is_file() {
        return path.file_name().is_some_and(|n| DINO_EXES.iter().any(|d| n.eq_ignore_ascii_case(d)));
    }
    Dino::at(path).is_some()
}

/// Finds the layer in `path` (its folder, or its program): the family asked for, else the first that is there
/// (larp, then Darner, then VIctory Bogdy, then VIctory).
pub fn detect(path: &Path, want: Option<Family>) -> Result<(Family, PathBuf, PathBuf), String> {
    if matches!(want, None | Some(Family::Larp)) {
        if let Some((dino, exe)) = Dino::find(path) {
            return Ok((Family::Larp, dino.home, exe));
        }
    }
    let no_engine = || {
        format!(
            "{} is DinoLauncher, the launcher, and the engine it starts is not there: open it and choose its engine, or \
             put the engine in its motor folder",
            path.display()
        )
    };
    if path.is_file() {
        let name = path.file_name().unwrap_or_default().to_string_lossy().to_ascii_lowercase();
        if name.starts_with("americaslauncher") {
            let found = americas_launcher_layers();
            return Err(format!(
                "{} is AmericasLauncher, the launcher, not the game layer: choose the larp folder it installed{}",
                path.display(),
                found.first().map(|p| format!(" ({})", p.display())).unwrap_or_default()
            ));
        }
        let f = family_of_exe(path).ok_or_else(|| format!(
                "{} is not a game layer VI-DINO knows: not larp (or a fork of it), VIctory, VIctory Bogdy or Darner \
                 (for another layer, `vidino config runtime custom` with runtime_command and runtime_mods)",
                path.display()
            ))?;
        if want.is_some_and(|w| w != f && w != Family::Custom) {
            return Err(format!("{} is {}, not {}", path.display(), f.word(), want.unwrap().word()));
        }
        if name.starts_with("dinolaunch") {
            return Err(no_engine());
        }
        return Ok((f, root_of(path), path.to_path_buf()));
    }
    let order: Vec<Family> = match want {
        Some(f) => vec![f],
        None => vec![Family::Larp, Family::Darner, Family::Bogdy, Family::Victory],
    };
    for &f in &order {
        if let Some(exe) = find_exe(path, f) {
            return Ok((f, path.to_path_buf(), exe));
        }
    }
    if let Some((f, exe)) = find_by_signature(path, &order) {
        return Ok((f, path.to_path_buf(), exe));
    }
    if Dino::at(path).is_some() {
        return Err(no_engine());
    }
    Err(match want {
        Some(f) => format!(
            "{} has no {} nor another {} program (looked in bin\\, the folder and target\\release\\)",
            path.display(),
            f.exe_names().join(" or "),
            f.word()
        ),
        None => format!(
            "{} is not a game folder VI-DINO knows: no DinoLauncher, larp (or a fork of it, such as minixs), VIctory, \
             VIctory Bogdy or Darner in it, its bin\\ or target\\release\\ (for another layer, \
             `vidino config runtime custom` with runtime_command and runtime_mods)",
            path.display()
        ),
    })
}

/// The builds on this PC, for the quick setup: `first` (asked for by name) leads, then the newest program. Looked
/// for in `known` (folders a build installs itself in) and in the folders of `dirs` whose name has a known build's
/// word ([`BUILDS`]: a new port there is looked for here too). A named folder that is not a build itself is a
/// wrapper around it (`C:\Minixs\minixs-win64`, or the folder a zip unpacks into): the folders in it are tried too.
/// Six at most.
pub fn scan(first: Option<&Path>, known: &[PathBuf], dirs: &[PathBuf]) -> Vec<Runtime> {
    let words: Vec<&str> = BUILDS.iter().flat_map(|b| b.words.iter().copied()).collect();
    let mut found: Vec<Runtime> = Vec::new();
    let mut add = |p: &Path| match Runtime::open(p, None, None, None) {
        Ok(rt) => {
            if !found.iter().any(|f| f.root == rt.root) {
                found.push(rt);
            }
            true
        }
        Err(_) => false,
    };
    for p in known {
        add(p);
    }
    for dir in dirs {
        let Ok(entries) = std::fs::read_dir(dir) else { continue };
        for e in entries.flatten() {
            let n = e.file_name().to_string_lossy().to_ascii_lowercase();
            let p = e.path();
            if !words.iter().any(|w| n.contains(w)) || !p.is_dir() || add(&p) {
                continue;
            }
            let Ok(inner) = std::fs::read_dir(&p) else { continue };
            for sub in inner.flatten().map(|s| s.path()).filter(|s| s.is_dir()).take(32) {
                add(&sub);
            }
        }
    }
    let written = |rt: &Runtime| std::fs::metadata(&rt.exe).and_then(|m| m.modified()).ok();
    found.sort_by_key(|rt| std::cmp::Reverse(written(rt)));
    if let Some(rt) = first.and_then(|p| Runtime::open(p, None, None, None).ok()) {
        found.retain(|f| f.root != rt.root);
        found.insert(0, rt);
    }
    found.truncate(6);
    found
}

/// Whether `file` holds `needle` (ASCII or UTF-16): how we tell a larp with its own mods loader, and ViceHook's
/// loader from another xinput1_4.dll.
pub fn file_has(file: &Path, needle: &str) -> bool {
    std::fs::read(file).is_ok_and(|bytes| bytes_have(&bytes, needle))
}

/// Whether `bytes` hold `needle`, in ASCII or UTF-16.
fn bytes_have(bytes: &[u8], needle: &str) -> bool {
    let a = needle.as_bytes();
    let w: Vec<u8> = needle.bytes().flat_map(|b| [b, 0]).collect();
    bytes.windows(a.len()).any(|x| x == a) || bytes.windows(w.len()).any(|x| x == w.as_slice())
}

impl Runtime {
    /// The layer in `path` (a folder or a program). `want`: the family from config/`--runtime` (None: auto).
    pub fn open(path: &Path, want: Option<Family>, command: Option<String>, mods: Option<String>) -> Result<Runtime, String> {
        if want == Some(Family::Custom) {
            let command = command.filter(|c| !c.trim().is_empty()).ok_or("runtime custom needs runtime_command (e.g. `C:\\X\\x.exe run {game} --execute`)")?;
            let mods = mods.map(PathBuf::from).ok_or("runtime custom needs runtime_mods: the folder its mods load from")?;
            let exe = PathBuf::from(split_command(&command).first().cloned().unwrap_or_default());
            return Ok(Runtime { family: Family::Custom, root: path.to_path_buf(), exe, mods, loader: false, command: Some(command), mods_named: false, engine_mods: None, dino: None });
        }
        let (family, root, exe) = detect(path, want)?;
        let dino = Dino::find(path).filter(|_| family == Family::Larp).map(|(d, _)| d);
        let exe_dir = exe.parent().map(Path::to_path_buf).unwrap_or_default();
        // A mods folder by the program: the one above bin\ or target\release\ (where larp's loader and ViceHook's
        // look first), else beside it.
        let by_exe = if root != exe_dir { exe_dir.parent().map(|p| p.join("mods")).unwrap_or_else(|| exe_dir.join("mods")) } else { exe_dir.join("mods") };
        let (mut mods_named, mut engine_mods) = (false, None);
        let (mods, loader) = match family {
            // larp 1.3 and its forks load <root>\mods themselves (LARP_NO_MODS turns that off); an older one
            // needs ViceHook's loader, which loads the same folder.
            // DinoLauncher's engine loads only the `mods` beside its program, also where that is in target\release\
            // (built from source, as AmericasLauncher does): target\mods was never loaded, so the game played as
            // without VI-DINO, a new game with its prologue.
            // DinoLauncher's own mods are apart from its engine, which loads them too when LARP_MODS_DIR names them (one
            // that does not know that variable loads only its own).
            Family::Larp => {
                let own = if engine::is(&exe) { exe_dir.join("mods") } else { by_exe };
                let apart = dino.as_ref().and_then(Dino::mods).filter(|m| !same_path(m, &own) && file_has(&exe, "LARP_MODS_DIR"));
                mods_named = apart.is_some();
                engine_mods = apart.is_some().then(|| own.clone());
                (apart.unwrap_or(own), !file_has(&exe, "LARP_NO_MODS"))
            }
            Family::Darner => {
                let home = std::env::var_os("DARNER_HOME").map(PathBuf::from).filter(|p| p.is_dir());
                let local = std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("darner"));
                (home.or(local).unwrap_or_else(|| root.clone()).join("mods"), false)
            }
            Family::Victory => (by_exe, true),
            // VIctory Bogdy loads <exe_dir>\mods itself (BOGDY_NO_MODS turns it off, and it leaves .asi files to ViceHook.dll).
            Family::Bogdy => (by_exe, !file_has(&exe, "BOGDY_NO_MODS")),
            Family::Custom => unreachable!(),
        };
        Ok(Runtime { family, root, exe, mods, loader, command: None, mods_named, engine_mods, dino })
    }

    /// Every folder this layer loads mods from: `mods` first.
    pub fn mods_loaded(&self) -> impl Iterator<Item = &Path> {
        std::iter::once(self.mods.as_path()).chain(self.engine_mods.as_deref())
    }

    /// Whether the program is DinoLauncher's engine, with DinoLauncher or by itself.
    pub fn is_engine(&self) -> bool {
        engine::is(&self.exe)
    }

    /// The program's name without .exe, lower case: "larp", "victory", "victory-amd"...
    pub fn variant(&self) -> String {
        self.exe.file_stem().map(|n| n.to_string_lossy().to_ascii_lowercase()).unwrap_or_else(|| self.family.word().into())
    }

    /// The build's name for people: a known build's ("DinoLauncher", "VIctory Raptor"), else its program's and family's
    /// ("newfork (larp)") for a port VI-DINO found by its signature.
    pub fn build_name(&self) -> String {
        match self.family {
            Family::Custom => "custom".into(),
            _ if self.dino.is_some() => DINO.into(),
            f => build_of(f, &self.exe, &self.root).map(|b| b.name.to_string()).unwrap_or_else(|| format!("{} ({})", self.variant(), f.name())),
        }
    }

    /// A short name for people: the build and its folder ("DinoLauncher · My games", "VIctory Raptor · VIctory-Raptor"),
    /// or the build alone in a folder of the same name ("DinoLauncher").
    pub fn label(&self) -> String {
        let build = self.build_name();
        let folder = self.root.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| self.root.display().to_string());
        if folder.eq_ignore_ascii_case(&build) { build } else { format!("{build} · {folder}") }
    }

    /// The program to show to people: the layer's own, or DinoLauncher for its engine, whose file's name says nothing to
    /// them (its folder, for an engine without DinoLauncher).
    pub fn shown(&self) -> PathBuf {
        match &self.dino {
            Some(d) => d.program.clone().unwrap_or_else(|| self.root.clone()),
            None if self.is_engine() => self.exe.parent().unwrap_or(&self.root).to_path_buf(),
            None => self.exe.clone(),
        }
    }

    /// What `vidino play` starts, for a message: the layer's program, or DinoLauncher's engine and the folder it is in.
    pub fn started(&self) -> String {
        match self.exe.parent() {
            Some(dir) if self.is_engine() => format!("DinoLauncher's engine in {}", dir.display()),
            _ => self.exe.display().to_string(),
        }
    }

    /// The layer's own name for a setting (`DATA_DIR` -> `LARP_DATA_DIR`); None when it has no such variable.
    pub fn var(&self, name: &str) -> Option<String> {
        match self.family {
            Family::Custom => None,
            Family::Victory if !matches!(name, "DATA_DIR" | "CACHE_DIR") => None,
            Family::Bogdy if !matches!(
                name,
                "DATA_DIR" | "CACHE_DIR" | "DLSS_PATH" | "FSR_PATH" | "SDL_PATH" | "GAME_DIR"
            ) => None,
            f => Some(format!("{}{name}", f.prefix())),
        }
    }

    /// The folder the engine's own launcher gives it (`paths.<key>` in its launcher-config.json, else `<sub>` beside that
    /// file) when it exists: where the saves, settings.ini and shader caches of those who play with it really are.
    fn engine_launcher_dir(&self, key: &str, sub: &str) -> Option<PathBuf> {
        let home = self.engine_launcher_home()?;
        let text = std::fs::read_to_string(home.join("launcher-config.json")).unwrap_or_default();
        json_string(&text, key).map(PathBuf::from).filter(|p| p.is_dir()).or_else(|| Some(home.join(sub)).filter(|p| p.is_dir()))
    }

    /// That launcher's folder in %APPDATA%, for the engine only; its fork for AMD cards has its own.
    fn engine_launcher_home(&self) -> Option<PathBuf> {
        if !self.is_engine() {
            return None;
        }
        let home = if self.is_engine_rdna() { engine::HOME_RDNA } else { engine::HOME };
        Some(PathBuf::from(std::env::var_os("APPDATA")?).join(home))
    }

    /// The fork for AMD cards keeps the engine's program name: its folder's name tells it.
    fn is_engine_rdna(&self) -> bool {
        self.is_engine() && self.root.file_name().is_some_and(|n| n.to_string_lossy().to_ascii_lowercase().contains(engine::RDNA))
    }

    /// AmericasLauncher's config.json, when it installed this engine: it leaves a state file in the
    /// folder, wherever that is. The config is two folders up (`<home>\sources\<id>`, also in a portable copy), else
    /// in %LOCALAPPDATA%\AmericasLauncher.
    fn americas_engine_config(&self) -> Option<String> {
        if !self.is_engine() || ![".launcher-source", ".al-release.txt"].iter().any(|f| self.root.join(f).is_file()) {
            return None;
        }
        let beside = self.root.parent().and_then(Path::parent).map(|h| h.join("config.json"));
        let local = std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("AmericasLauncher").join("config.json"));
        [beside, local].into_iter().flatten().find_map(|p| std::fs::read_to_string(p).ok())
    }

    /// Where AmericasLauncher keeps the `data` and `cache` of an engine it builds from source: the folder chosen there,
    /// else %LOCALAPPDATA%\larp. The engine's own launcher may also be on the PC, with another set.
    fn americas_engine_dir(&self, sub: &str) -> Option<PathBuf> {
        if self.is_engine_rdna() {
            return None;
        }
        let root = json_string(&self.americas_engine_config()?, engine::AMERICAS_ROOT)
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("larp")))?;
        Some(root.join(sub)).filter(|d| d.is_dir())
    }

    /// %LOCALAPPDATA%\AmericasLauncher, for LarpCity / CNF builds.
    fn americas_launcher_home(&self) -> Option<PathBuf> {
        if self.family != Family::Larp || self.is_engine() {
            return None;
        }
        Some(PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("AmericasLauncher"))
    }

    /// Whether `self.root` is a CNF / LarpCity install managed by AmericasLauncher.
    fn is_americas_cnf(&self, cfg_text: &str) -> bool {
        let same_dir = |a: &Path, b: &Path| {
            let norm = |p: &Path| p.to_string_lossy().trim_end_matches(['\\', '/']).to_ascii_lowercase();
            norm(a) == norm(b)
        };
        for key in ["CnfFolder", "CnfCommunityFolder", "CnfAmdFolder", "CnfGimzzyFolder"] {
            if let Some(dir) = json_string(cfg_text, key) {
                if same_dir(&self.root, Path::new(&dir)) {
                    return true;
                }
            }
        }
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            let local_p = PathBuf::from(local);
            if self.root.parent().is_some_and(|p| same_dir(p, &local_p))
                && self
                    .root
                    .file_name()
                    .is_some_and(|n| n.to_string_lossy().to_ascii_lowercase().starts_with("cnf-larp"))
            {
                return true;
            }
        }
        false
    }

    /// What the player chose in the layer's own launcher or options.ini that its launcher hands to the program
    /// at each start, not through settings.ini: DinoLauncher and the engine's own launcher keep output resolution and
    /// console profile in their settings (`launch.resolution`, `launch.console`) and passes them as `LARP_RESOLUTION` and
    /// `--console`; AmericasLauncher keeps LarpCity's console profile in `AmericasLauncher\config.json`
    /// (`OneClickCnfConsole`), and LarpCity's `launch.ps1` reads `<root>\options.ini` (`frame_rate`,
    /// `stream_budget`, `fsr_fg_version`). Started by VI-DINO, the program never sees them and falls back to the
    /// title's saved output size (3840x2160 on Series X), so VI-DINO passes them the same way.
    ///
    /// AmericasLauncher also installs that engine: for one of its own, its `ConsoleMode` and `Resolution` count, not those
    /// of the engine's launcher. In a DinoLauncher the engine starts as DinoLauncher starts it; asking it takes about a
    /// second.
    pub fn launcher_choices(&self) -> LauncherChoices {
        if let Some(dino) = &self.dino {
            return dino.choices();
        }
        if let Some(text) = self.americas_engine_config() {
            return LauncherChoices::from_americas_engine(&text, if self.is_engine_rdna() { engine::AMERICAS_RDNA } else { engine::AMERICAS });
        }
        if let Some(home) = self.engine_launcher_home() {
            return std::fs::read_to_string(home.join("launcher-config.json"))
                .ok()
                .map(|text| LauncherChoices::from_settings(&text))
                .unwrap_or_default();
        }
        if self.family != Family::Larp {
            return LauncherChoices::default();
        }
        let mut choices = self
            .americas_launcher_home()
            .and_then(|home| std::fs::read_to_string(home.join("config.json")).ok())
            .filter(|text| self.is_americas_cnf(text))
            .map(|text| LauncherChoices::from_americas_cnf(&text))
            .unwrap_or_default();
        if let Ok(ini) = std::fs::read_to_string(self.root.join("options.ini")) {
            choices.merge_options_ini(&ini);
        }
        choices
    }

    /// VIctory Bogdy's base folder under `%LOCALAPPDATA%\VIctoryBogdy`.
    fn bogdy_home() -> Option<PathBuf> {
        std::env::var_os("LOCALAPPDATA").map(|l| PathBuf::from(l).join("VIctoryBogdy"))
    }

    /// Where the layer keeps its saves and settings when nothing says otherwise.
    pub fn default_data(&self) -> Option<PathBuf> {
        if let Some(dino) = &self.dino {
            return Some(dino.folder("dataDir", "datos"));
        }
        let local = || std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
        match self.family {
            // larp's folder if it has one (VI-DINO's test install), then that of the engine's launcher, else where larp
            // and its forks keep them by default.
            Family::Larp => Some(self.root.join("data"))
                .filter(|d| d.is_dir())
                .or_else(|| self.americas_engine_dir("data"))
                .or_else(|| self.engine_launcher_dir("dataDir", "data"))
                .or_else(|| local().map(|l| l.join("larp").join("data"))),
            Family::Victory => local().map(|l| l.join("victory").join("data")),
            Family::Bogdy => Some(self.root.join("data"))
                .filter(|d| d.is_dir())
                .or_else(|| Self::bogdy_home().map(|h| h.join("data")).filter(|d| d.is_dir()))
                .or_else(|| local().map(|l| l.join("bogdy").join("data")).filter(|d| d.is_dir()))
                .or_else(|| Self::bogdy_home().map(|h| h.join("data"))),
            Family::Darner => local().map(|l| l.join("darner").join("data")),
            Family::Custom => None,
        }
    }

    pub fn default_cache(&self) -> Option<PathBuf> {
        if let Some(dino) = &self.dino {
            return Some(dino.folder("cacheDir", "cache"));
        }
        let local = || std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
        match self.family {
            Family::Larp => Some(self.root.join("cache"))
                .filter(|d| d.is_dir())
                .or_else(|| self.americas_engine_dir("cache"))
                .or_else(|| self.engine_launcher_dir("cacheDir", "cache"))
                .or_else(|| local().map(|l| l.join("larp").join("cache"))),
            Family::Victory => local().map(|l| l.join("victory").join("cache")),
            Family::Bogdy => Some(self.root.join("cache"))
                .filter(|d| d.is_dir())
                .or_else(|| {
                    let home = Self::bogdy_home()?;
                    let note = std::fs::read_to_string(home.join("launcher-cache-dir.txt")).ok()?;
                    let chosen = PathBuf::from(note.trim());
                    (chosen.file_name().is_some_and(|n| n == "bogdy-cache") && chosen.is_dir()).then_some(chosen)
                })
                .or_else(|| Self::bogdy_home().map(|h| h.join("bogdy-cache")).filter(|d| d.is_dir()))
                .or_else(|| local().map(|l| l.join("bogdy").join("cache")).filter(|d| d.is_dir()))
                .or_else(|| Self::bogdy_home().map(|h| h.join("bogdy-cache"))),
            Family::Darner => local().map(|l| l.join("darner").join("cache-next")),
            Family::Custom => None,
        }
    }

    /// Freeroam without a save uses VI-DINO's own data. A packaged larp keeps its portable layout;
    /// source builds need a profile outside the workspace because newer larp builds reject data in it.
    pub fn vidino_data(&self, player: &str) -> Result<PathBuf, String> {
        if self.family == Family::Larp && !in_source_tree(&self.root) {
            return Ok(crate::oldname::layer_folder(&self.root).join(player).join("data"));
        }
        let app_data = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
        #[cfg(target_os = "macos")]
        {
            let home = std::env::var_os("HOME").map(PathBuf::from);
            self.macos_vidino_data(player, app_data, home)
        }
        #[cfg(not(target_os = "macos"))]
        {
            Ok(app_data
                .map(|l| crate::oldname::folder(&l).join(self.family.word()))
                .unwrap_or_else(|| self.root.join("vidino"))
                .join(player)
                .join("data"))
        }
    }

    #[cfg(target_os = "macos")]
    fn macos_vidino_data(&self, player: &str, app_data: Option<PathBuf>, home: Option<PathBuf>) -> Result<PathBuf, String> {
        let path = |base: PathBuf| base.join("VI-DINO").join(self.family.word()).join(player).join("data");
        // Honour an absolute override, including one from a launcher with its own data directory.
        if let Some(app_data) = app_data.filter(|p| p.is_absolute()) {
            return Ok(path(app_data));
        }
        let home = home.filter(|p| p.is_absolute()).ok_or("cannot find the macOS home folder; set LOCALAPPDATA to an absolute directory outside the runtime's workspace")?;
        let new = path(home.join("Library").join("Application Support"));
        if new.starts_with(&self.root) {
            return Err("the macOS data folder would be inside the runtime's workspace; set LOCALAPPDATA to an absolute directory outside it".into());
        }
        let old = self.root.join("vidino").join(player).join("data");
        let exists = |p: &Path| p.try_exists().map_err(|e| format!("cannot check {}: {e}", p.display()));
        if !exists(&new)? && (exists(&old)? || exists(&old.with_extension("made"))?) {
            return Err(format!(
                "an older VI-DINO profile exists at {}; it has not been moved or changed. For a fresh profile, use another player name. To keep this one, back up and copy the profile folder outside the runtime's workspace, then use --save --data <copied data folder>. The default location for this player is {}.",
                old.display(),
                new.display(),
            ));
        }
        Ok(new)
    }

    /// The game the layer was pointed at: larp's game-dir.txt, Raptor's game-path.txt, VIctory Bogdy's
    /// game-folder.txt (or its launcher's config.json), DinoLauncher's settings.
    /// larp's configure.cmd writes it with Windows PowerShell's `Set-Content -Encoding utf8`, which starts it with a
    /// byte order mark: not part of the path.
    pub fn known_game(&self) -> Option<PathBuf> {
        let from_entry = |raw: &str| -> Option<PathBuf> {
            let p = PathBuf::from(raw.trim_start_matches('\u{feff}').lines().next().unwrap_or("").trim().trim_matches('"'));
            if p.as_os_str().is_empty() {
                return None;
            }
            let exe = if p.is_dir() { p.join("game_scarlett_master.exe") } else { p };
            exe.is_file().then_some(exe)
        };
        if let Some(exe) = self.dino.as_ref().and_then(|d| d.path("gameDir")).and_then(|dir| from_entry(&dir.to_string_lossy())) {
            return Some(exe);
        }
        for f in ["game-dir.txt", "game-path.txt", "game-folder.txt"] {
            let line = std::fs::read_to_string(self.root.join(f)).unwrap_or_default();
            if let Some(exe) = from_entry(&line) {
                return Some(exe);
            }
        }
        if self.family == Family::Bogdy {
            if let Some(cfg) = Self::bogdy_home().map(|h| h.join("launcher").join("config.json")) {
                let text = std::fs::read_to_string(cfg).unwrap_or_default();
                if let Some(dir) = json_string(&text, "game_dir") {
                    if let Some(exe) = from_entry(&dir) {
                        return Some(exe);
                    }
                }
            }
        }
        None
    }

    /// The program and its arguments, as one Windows command line after the program.
    pub fn command_line(&self, game: &Path, console: &str, extra: &[String]) -> (PathBuf, String) {
        let q = |s: &str| if s.contains(' ') || s.is_empty() { format!("\"{s}\"") } else { s.to_string() };
        if let Some(cmd) = &self.command {
            let words = split_command(&cmd.replace("{game}", &format!("\"{}\"", game.display())));
            let mut args: Vec<String> = words.iter().skip(1).map(|w| q(w)).collect();
            args.extend(extra.iter().map(|e| q(e)));
            return (PathBuf::from(words.first().cloned().unwrap_or_default()), args.join(" "));
        }
        let mut args = format!("run \"{}\" --console series-{} --execute", game.display(), if console == "s" { "s" } else { "x" });
        for e in extra {
            args.push(' ');
            args.push_str(&q(e));
        }
        (self.exe.clone(), args)
    }
}

/// Splits a command line into words: spaces separate, double quotes group.
pub fn split_command(s: &str) -> Vec<String> {
    let (mut words, mut cur, mut quoted, mut any) = (Vec::new(), String::new(), false, false);
    for c in s.chars() {
        match c {
            '"' => {
                quoted = !quoted;
                any = true;
            }
            c if c.is_whitespace() && !quoted => {
                if any || !cur.is_empty() {
                    words.push(std::mem::take(&mut cur));
                }
                any = false;
            }
            c => cur.push(c),
        }
    }
    if any || !cur.is_empty() {
        words.push(cur);
    }
    words
}

/// The game's own switch that skips the startup logos and intro movies (what larp's `series-x.cmd` and
/// DinoLauncher pass). The game only looks at its first argument, so it must come right after `--`.
pub const SKIP_INTRO: &str = "-skipToIIS";

/// `extra` (more arguments for the layer's `run`) with `-skipToIIS` as the game's first argument: larp and its
/// forks hand what follows `--` to the game. Kept as it is when it is already there.
pub fn with_skip_intro(mut extra: Vec<String>) -> Vec<String> {
    match extra.iter().position(|a| a == "--") {
        Some(d) if extra.get(d + 1).is_some_and(|a| a == SKIP_INTRO) => {}
        Some(d) => extra.insert(d + 1, SKIP_INTRO.into()),
        None => extra.extend(["--".into(), SKIP_INTRO.into()]),
    }
    extra
}

/// See [`Runtime::launcher_choices`].
#[derive(Default, Debug, PartialEq, Eq)]
pub struct LauncherChoices {
    /// `WIDTHxHEIGHT`, as the layer reads it in `<PREFIX>RESOLUTION`; None for the launcher's "Default".
    pub resolution: Option<String>,
    /// The engine's ultrawide mode, `<PREFIX>ULTRAWIDE=1` (AmericasLauncher offers it as a resolution).
    pub ultrawide: bool,
    /// "s" or "x".
    pub console: Option<String>,
    /// `launch.vsync`: on is `<PREFIX>VSYNC=1`, as the launcher passes it.
    pub vsync: Option<bool>,
    /// `launch.allowTearing`: off is `<PREFIX>NO_TEARING=1`.
    pub allow_tearing: Option<bool>,
    /// `options.ini` `frame_rate`, as `<PREFIX>FRAME_RATE`.
    pub frame_rate: Option<String>,
    /// `options.ini` `fsr_fg_version`, as `<PREFIX>FSR_FG_VERSION`.
    pub fsr_fg_version: Option<String>,
    /// `options.ini` `stream_budget` (MB), passed as `--stream-budget <n>`.
    pub stream_budget: Option<String>,
    /// DinoLauncher's `launch.cardBudget` (MB), passed as `--card-budget <n>`.
    pub card_budget: Option<String>,
    /// `launch.useMfgUnlocker` (Settings > Upscaling > Built-in MFG-Unlocker).
    pub use_mfg_unlocker: Option<bool>,
    /// `launch.mfgUnlocker`: the player's own MFGUnlocker.dll; None for the one that comes with the engine.
    pub mfg_unlocker: Option<String>,
    /// Variables of the layer passed as they are, by their full names (DinoLauncher's).
    pub env: Vec<(String, String)>,
    /// Something to say about them as the game starts.
    pub note: Option<&'static str>,
}

/// `WIDTHxHEIGHT`, digits only.
fn is_size(r: &str) -> bool {
    r.split_once('x').is_some_and(|(w, h)| [w, h].iter().all(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit())))
}

fn parse_console_mode(s: &str) -> Option<String> {
    match s.trim().to_ascii_lowercase().as_str() {
        "series-s" | "s" => Some("s".to_string()),
        "series-x" | "x" => Some("x".to_string()),
        _ => None,
    }
}

impl LauncherChoices {
    /// Reads the "launch" options of DinoLauncher's settings, or of the engine's own launcher: they are written alike.
    fn from_settings(text: &str) -> Self {
        // Only the "launch" object: "paths" holds no such keys today, but a key of the same name elsewhere must
        // not be taken for it.
        let launch = text.find("\"launch\"").map(|at| &text[at..]).unwrap_or("");
        let resolution = json_string(launch, "resolution").map(|r| r.trim().to_ascii_lowercase()).filter(|r| is_size(r));
        let console = json_string(launch, "console").and_then(|c| parse_console_mode(&c));
        LauncherChoices {
            resolution,
            console,
            vsync: json_bool(launch, "vsync"),
            allow_tearing: json_bool(launch, "allowTearing"),
            use_mfg_unlocker: json_bool(launch, "useMfgUnlocker"),
            mfg_unlocker: json_string(launch, "mfgUnlocker").filter(|p| !p.trim().is_empty()),
            ..Default::default()
        }
    }

    /// Reads what `DinoLauncher.exe --plan play` answers. Its folders for saves, caches and mods are left out: VI-DINO
    /// names those itself (its own saves, and the mods folder the client is in). So is `LARP_NO_MODS`, for a player who
    /// turned mods off there: the client is one of them.
    fn from_dino_plan(text: &str) -> Option<Self> {
        const OURS: [&str; 5] = ["LARP_DATA_DIR", "LARP_CACHE_DIR", "LARP_MODS_DIR", "LARP_NO_MODS", "NO_COLOR"];
        let plan = Json::parse(text.trim_start_matches('\u{feff}'))?;
        let (Json::Arr(args), Json::Obj(vars)) = (plan.get("args")?, plan.get("env")?) else { return None };
        // What follows `--` is for the game: its -skipToIIS, which VI-DINO always passes.
        let word = |a: &Json| if let Json::Str(s) = a { s.clone() } else { String::new() };
        let args: Vec<String> = args.iter().map(word).take_while(|a| a != "--").collect();
        let after = |flag: &str| args.windows(2).find(|w| w[0] == flag).map(|w| w[1].clone());
        let env = vars.iter().filter(|(k, _)| !OURS.contains(&k.as_str())).map(|(k, v)| (k.clone(), word(v))).collect();
        Some(LauncherChoices {
            console: after("--console").and_then(|c| parse_console_mode(&c)),
            stream_budget: after("--stream-budget"),
            card_budget: after("--card-budget"),
            // It is among the variables when the graphics card and the options there call for it, and only then.
            use_mfg_unlocker: Some(false),
            env,
            note: vars.iter().any(|(k, _)| k == "LARP_NO_MODS").then_some("mods are off in DinoLauncher; VI-DINO is one of them, so this game starts with them on"),
            ..Default::default()
        })
    }

    /// The MFG-Unlocker DLL the launcher hands its engine in `LARP_MFG_UNLOCKER` (what lets RTX 20/30/40 cards
    /// use DLSS frame generation): the player's own file, else `mfg\MFGUnlocker.dll` beside the engine, as its
    /// runtime manager installs it. The engine loads it only when that variable names it, so a game started without
    /// it falls back to FSR or no frame generation. None when the player turned it off or the file is not there.
    pub fn mfg_unlocker_dll(&self, exe_dir: &Path) -> Option<PathBuf> {
        if self.use_mfg_unlocker == Some(false) {
            return None;
        }
        let dll = match &self.mfg_unlocker {
            Some(own) => PathBuf::from(own),
            None => exe_dir.join("mfg").join("MFGUnlocker.dll"),
        };
        dll.is_file().then_some(dll)
    }

    /// Reads what AmericasLauncher starts `runner` (its name for one of the engines) with: `ConsoleMode` ("s", "x", or "pro",
    /// which is Series X with settings it writes to settings.ini itself) and `Resolution` ("1920x1080", "default", or
    /// "ultrawide", the engine's own ultrawide mode).
    fn from_americas_engine(text: &str, runner: &str) -> Self {
        let of = |map: &str| {
            let at = text.find(&format!("\"{map}\""))? + map.len() + 2;
            let object = text[at..].trim_start().strip_prefix(':')?.trim_start().strip_prefix('{')?;
            json_string(&object[..object.find('}')?], runner)
        };
        let resolution = of("Resolution").map(|r| r.trim().to_ascii_lowercase());
        LauncherChoices {
            console: of("ConsoleMode").and_then(|c| if c == "pro" { Some("x".into()) } else { parse_console_mode(&c) }),
            ultrawide: resolution.as_deref() == Some("ultrawide"),
            resolution: resolution.filter(|r| is_size(r)),
            ..Default::default()
        }
    }

    /// Reads LarpCity's console mode (`OneClickCnfConsole`) from AmericasLauncher's `config.json`.
    fn from_americas_cnf(text: &str) -> Self {
        let console = json_string(text, "OneClickCnfConsole").and_then(|c| parse_console_mode(&c));
        LauncherChoices { console, ..Default::default() }
    }

    /// Merges LarpCity's `options.ini` (`frame_rate`, `stream_budget`, `fsr_fg_version`), matching `bin\launch.ps1`.
    fn merge_options_ini(&mut self, text: &str) {
        for raw in text.lines() {
            let line = raw.split([';', '#']).next().unwrap_or("").trim();
            if line.is_empty() {
                continue;
            }
            let Some((k, v)) = line.split_once('=') else { continue };
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim().to_ascii_lowercase();
            if val.is_empty() || val == "default" {
                continue;
            }
            match key.as_str() {
                "frame_rate" if matches!(val.as_str(), "30" | "40" | "60" | "120" | "240") => {
                    self.frame_rate = Some(val);
                }
                "stream_budget"
                    if (1..=7).contains(&val.len())
                        && val.bytes().all(|b| b.is_ascii_digit())
                        && !val.starts_with('0') =>
                {
                    self.stream_budget = Some(val);
                }
                "fsr_fg_version"
                    if val.split('.').all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit())) =>
                {
                    self.fsr_fg_version = Some(val);
                }
                _ => {}
            }
        }
    }

    /// The layer variables (by their common names) these choices become, as its launcher sets them: only the
    /// ones it sets, so the layer's default stays for the rest.
    pub fn vars(&self) -> Vec<(&'static str, String)> {
        let mut v = Vec::new();
        if let Some(r) = &self.resolution {
            v.push(("RESOLUTION", r.clone()));
        }
        if self.ultrawide {
            v.push(("ULTRAWIDE", "1".to_string()));
        }
        if self.vsync == Some(true) {
            v.push(("VSYNC", "1".to_string()));
        }
        if self.allow_tearing == Some(false) {
            v.push(("NO_TEARING", "1".to_string()));
        }
        if let Some(fps) = &self.frame_rate {
            v.push(("FRAME_RATE", fps.clone()));
        }
        if let Some(ver) = &self.fsr_fg_version {
            v.push(("FSR_FG_VERSION", ver.clone()));
        }
        v
    }
}

/// The first `"key": true|false` in a JSON text.
fn json_bool(text: &str, key: &str) -> Option<bool> {
    let at = text.find(&format!("\"{key}\""))? + key.len() + 2;
    let rest = text[at..].trim_start().strip_prefix(':')?.trim_start();
    if rest.starts_with("true") {
        Some(true)
    } else if rest.starts_with("false") {
        Some(false)
    } else {
        None
    }
}

/// The first `"key": "value"` string in a JSON text, unescaped (enough for a path in a launcher's config).
fn json_string(text: &str, key: &str) -> Option<String> {
    let at = text.find(&format!("\"{key}\""))? + key.len() + 2;
    let rest = text[at..].trim_start().strip_prefix(':')?.trim_start().strip_prefix('"')?;
    let (mut out, mut chars) = (String::new(), rest.chars());
    while let Some(c) = chars.next() {
        match c {
            '"' => return Some(out).filter(|s| !s.is_empty()),
            '\\' => match chars.next()? {
                'n' => out.push('\n'),
                't' => out.push('\t'),
                o => out.push(o),
            },
            c => out.push(c),
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_launcher_path() {
        let t = r#"{ "paths": { "gameDir": "C:\\G", "dataDir" : "C:\\Users\\x\\AppData\\Local\\DinoLauncher\\datos", "bindings": "" } }"#;
        assert_eq!(json_string(t, "dataDir").as_deref(), Some(r"C:\Users\x\AppData\Local\DinoLauncher\datos"));
        assert_eq!(json_string(t, "bindings"), None);
        assert_eq!(json_string(t, "cacheDir"), None);
    }

    #[test]
    fn reads_the_launch_choices() {
        let t = r#"{ "paths": { "dataDir": "C:\\d" }, "launch": { "console": "series-s", "resolution": "1920x1080", "skipIntro": true } }"#;
        let c = LauncherChoices::from_settings(t);
        assert_eq!(c.resolution.as_deref(), Some("1920x1080"));
        assert_eq!(c.console.as_deref(), Some("s"));
        assert_eq!((c.vsync, c.allow_tearing), (None, None));
        assert_eq!(c.vars(), vec![("RESOLUTION", "1920x1080".to_string())]);
        let t = r#"{ "launch": { "console": "series-x", "resolution": "default", "allowTearing": false, "vsync": true } }"#;
        let c = LauncherChoices::from_settings(t);
        assert_eq!((c.resolution.as_deref(), c.console.as_deref()), (None, Some("x")));
        assert_eq!(c.vars(), vec![("VSYNC", "1".to_string()), ("NO_TEARING", "1".to_string())]);
        let c = LauncherChoices::from_settings(r#"{ "launch": { "allowTearing": true, "vsync": false } }"#);
        assert_eq!((c.vsync, c.allow_tearing), (Some(false), Some(true)));
        assert!(c.vars().is_empty());
        assert_eq!(LauncherChoices::from_settings(r#"{ "launch": { "resolution": "" } }"#), LauncherChoices::default());
        assert_eq!(LauncherChoices::from_settings("not json"), LauncherChoices::default());
    }

    #[test]
    fn finds_the_mfg_unlocker() {
        let dir = tmp("mfg");
        let own = dir.join("own.dll");
        std::fs::write(&own, b"dll").unwrap();
        let on = LauncherChoices::from_settings(r#"{ "launch": { "useMfgUnlocker": true, "mfgUnlocker": "" } }"#);
        assert_eq!((on.use_mfg_unlocker, on.mfg_unlocker.as_deref()), (Some(true), None));
        // Not installed yet: nothing to pass.
        assert_eq!(on.mfg_unlocker_dll(&dir), None);
        std::fs::create_dir_all(dir.join("mfg")).unwrap();
        std::fs::write(dir.join("mfg").join("MFGUnlocker.dll"), b"dll").unwrap();
        assert_eq!(on.mfg_unlocker_dll(&dir), Some(dir.join("mfg").join("MFGUnlocker.dll")));
        // Older settings without the key: it is on by default.
        assert!(LauncherChoices::from_settings(r#"{ "launch": {} }"#).mfg_unlocker_dll(&dir).is_some());
        let off = LauncherChoices::from_settings(r#"{ "launch": { "useMfgUnlocker": false } }"#);
        assert_eq!(off.mfg_unlocker_dll(&dir), None);
        let text = format!(r#"{{ "launch": {{ "useMfgUnlocker": true, "mfgUnlocker": "{}" }} }}"#, own.display().to_string().replace('\\', "\\\\"));
        assert_eq!(LauncherChoices::from_settings(&text).mfg_unlocker_dll(&dir), Some(own));
        // The unlocker is not one of the settings variables: it goes in on its own, with the file's path.
        assert!(on.vars().is_empty());
    }

    #[test]
    fn reads_americas_cnf_and_options_ini() {
        let cfg = r#"{ "CnfSelected": "Community", "OneClickCnfConsole": "s", "CnfCommunityFolder": "" }"#;
        let mut c = LauncherChoices::from_americas_cnf(cfg);
        assert_eq!(c.console.as_deref(), Some("s"));
        c.merge_options_ini("; comment\nframe_rate = 60\nstream_budget = 2000\nfsr_fg_version = 3.1\n");
        assert_eq!(c.stream_budget.as_deref(), Some("2000"));
        assert_eq!(c.vars(), vec![("FRAME_RATE", "60".to_string()), ("FSR_FG_VERSION", "3.1".to_string())]);

        let mut d = LauncherChoices::from_americas_cnf(r#"{ "OneClickCnfConsole": "x" }"#);
        d.merge_options_ini("frame_rate = default\nstream_budget = default\nfsr_fg_version = default\n");
        assert_eq!(d.console.as_deref(), Some("x"));
        assert_eq!(d.stream_budget, None);
        assert!(d.vars().is_empty());
    }

    #[test]
    fn reads_americas_engine_choices() {
        let named = |text: &str| text.replace("ENGINE", engine::AMERICAS).replace("RDNA", engine::AMERICAS_RDNA);
        let cfg = named(
            r#"{ "Resolution": { "ENGINE": "1920x1080", "RDNA": "ultrawide" }, "SeriesS": {},
            "ConsoleMode": { "kovak": "x", "ENGINE": "s", "RDNA": "pro" }, "ENGINE": "9x9" }"#,
        );
        let c = LauncherChoices::from_americas_engine(&cfg, engine::AMERICAS);
        assert_eq!((c.resolution.as_deref(), c.console.as_deref(), c.ultrawide), (Some("1920x1080"), Some("s"), false));
        let c = LauncherChoices::from_americas_engine(&cfg, engine::AMERICAS_RDNA);
        assert_eq!((c.resolution.as_deref(), c.console.as_deref()), (None, Some("x")));
        assert_eq!(c.vars(), vec![("ULTRAWIDE", "1".to_string())]);
        // Nothing chosen for this runner: the layer's own defaults, not another runner's choice.
        let none = named(r#"{ "ConsoleMode": {}, "Resolution": { "ENGINE": "default" }, "X": { "ENGINE": "s" } }"#);
        let c = LauncherChoices::from_americas_engine(&none, engine::AMERICAS);
        assert_eq!(c, LauncherChoices::default());
    }

    #[test]
    fn americas_engine_uses_its_own_config_and_folders() {
        // A portable AmericasLauncher: config.json two folders above the runner's.
        let home = tmp("americas-engine");
        let own = home.join("own");
        std::fs::create_dir_all(own.join("data")).unwrap();
        let own_json = own.display().to_string().replace('\\', "\\\\");
        let cfg = format!(r#"{{ "{}": "{own_json}", "ConsoleMode": {{ "{}": "s" }} }}"#, engine::AMERICAS_ROOT, engine::AMERICAS);
        std::fs::write(home.join("config.json"), cfg).unwrap();
        for id in [engine::AMERICAS, engine::AMERICAS_RDNA] {
            let release = home.join("sources").join(id).join("target").join("release");
            std::fs::create_dir_all(&release).unwrap();
            std::fs::write(release.join(engine::EXE), b"LARP_NO_MODS").unwrap();
        }
        let open = |id: &str| Runtime::open(&home.join("sources").join(id), None, None, None).unwrap();
        // Not AmericasLauncher's (no state file): its config says nothing about it.
        assert_eq!(open(engine::AMERICAS).americas_engine_config(), None);
        std::fs::write(home.join("sources").join(engine::AMERICAS).join(".launcher-source"), b"tag=v0.8.1").unwrap();
        let first = open(engine::AMERICAS);
        assert_eq!(first.launcher_choices().console.as_deref(), Some("s"));
        assert_eq!(first.default_data(), Some(own.join("data")));
        // The one for AMD cards has its own folder in %APPDATA%, and never takes the first one's.
        let rdna = open(engine::AMERICAS_RDNA);
        assert!(rdna.is_engine_rdna() && !first.is_engine_rdna());
        assert_eq!(rdna.americas_engine_dir("data"), None);
        if let Some(h) = rdna.engine_launcher_home() {
            assert!(h.ends_with(engine::HOME_RDNA));
        }
        let _ = std::fs::remove_dir_all(&home);
    }

    fn tmp(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("vidino-rt-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn vidino_data_stays_out_of_a_source_tree() {
        // An unpacked larp: VI-DINO's data in its folder, as before.
        let larp = tmp("larp-zip");
        std::fs::create_dir_all(larp.join("bin")).unwrap();
        std::fs::write(larp.join("bin").join("larp.exe"), b"..L\0A\0R\0P\0_\0N\0O\0_\0M\0O\0D\0S\0..").unwrap();
        let rt = Runtime::open(&larp, None, None, None).unwrap();
        assert!(!in_source_tree(&rt.root));
        assert_eq!(rt.vidino_data("Alex").unwrap(), larp.join("vidino").join("Alex").join("data"));

        // DinoLauncher's engine built from its source (AmericasLauncher): the program in target\release under a Rust workspace.
        // larp refuses game data inside that tree, so VI-DINO's goes to %LOCALAPPDATA%\VI-DINO\larp.
        let repo = tmp("engine-src");
        std::fs::create_dir_all(repo.join("target").join("release")).unwrap();
        std::fs::write(repo.join("Cargo.toml"), "[workspace]").unwrap();
        std::fs::write(repo.join("target").join("release").join(engine::EXE), b"..L\0A\0R\0P\0_\0D\0A\0T\0A\0_\0D\0I\0R\0..").unwrap();
        let rt = Runtime::open(&repo, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Larp);
        assert!(in_source_tree(&rt.root));
        let data = rt.vidino_data("Alex").unwrap();
        assert!(!data.starts_with(&repo), "{}", data.display());
        // VI-DINO's folder, or the one a VI:MP left on this PC while the window has not moved it (oldname.rs).
        let ours = data.ancestors().nth(3).and_then(|d| d.file_name()).unwrap().to_string_lossy().to_string();
        assert!(data.ends_with(Path::new("larp").join("Alex").join("data")) && (ours == "VI-DINO" || ours == "ViMP"), "{}", data.display());

        // A git checkout without a workspace file at its top counts too.
        let git = tmp("larp-git");
        std::fs::create_dir_all(git.join(".git")).unwrap();
        assert!(in_source_tree(&git.join("bin")));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_source_profiles_use_application_support_and_do_not_move_old_data() {
        let repo = tmp("engine-old-profile");
        std::fs::create_dir_all(repo.join("target/release")).unwrap();
        std::fs::write(repo.join("Cargo.toml"), "[workspace]").unwrap();
        std::fs::write(repo.join("target/release").join(engine::EXE), b"..L\0A\0R\0P\0_\0D\0A\0T\0A\0_\0D\0I\0R\0..").unwrap();
        let rt = Runtime::open(&repo, None, None, None).unwrap();
        let home = tmp("engine-profile-home");
        let new = home.join("Library/Application Support/VI-DINO/larp/Alex/data");
        let old = repo.join("vidino/Alex/data");
        let explicit = home.join("override");
        assert_eq!(rt.macos_vidino_data("Alex", None, Some(home.clone())).unwrap(), new);
        assert_eq!(rt.macos_vidino_data("Alex", Some(explicit.clone()), None).unwrap(), explicit.join("VI-DINO/larp/Alex/data"));
        assert!(rt.macos_vidino_data("Alex", None, None).is_err());
        assert!(rt.macos_vidino_data("Alex", None, Some(repo.clone())).is_err());
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(old.join("Player~bb"), "previous profile").unwrap();
        std::fs::write(old.with_extension("made"), "previous source").unwrap();
        let err = rt.macos_vidino_data("Alex", None, Some(home.clone())).unwrap_err();
        assert!(err.contains(&*old.to_string_lossy()) && err.contains(&*new.to_string_lossy()) && err.contains("--save --data"));
        assert!(!new.exists());
        assert_eq!(std::fs::read_to_string(old.join("Player~bb")).unwrap(), "previous profile");
        assert_eq!(std::fs::read_to_string(old.with_extension("made")).unwrap(), "previous source");
        // An already selected new profile takes precedence, with the old one untouched.
        std::fs::create_dir_all(&new).unwrap();
        assert_eq!(rt.macos_vidino_data("Alex", None, Some(home)).unwrap(), new);
        assert!(old.join("Player~bb").is_file());
    }

    #[test]
    fn names_each_build() {
        let name = |family, exe: &str, root: &str| build_of(family, Path::new(exe), Path::new(root)).map(|b| b.name);
        assert_eq!(name(Family::Larp, "C:/G/Larp/bin/larp.exe", "C:/G/Larp"), Some("larp"));
        assert_eq!(name(Family::Larp, "C:/G/larp-amd/bin/larp.exe", "C:/G/larp-amd"), Some("larp-amd"));
        assert_eq!(name(Family::Larp, "C:/G/GIMZZY-larp/bin/larp.exe", "C:/G/GIMZZY-larp"), Some("GIMZZY"));
        assert_eq!(name(Family::Larp, &format!("C:/G/DinoLaunch/motor/{}", engine::EXE), "C:/G/DinoLaunch"), Some("DinoLauncher"));
        assert_eq!(name(Family::Larp, &format!("C:/G/engine/{}", engine::EXE), "C:/G/engine"), Some("DinoLauncher engine"));
        assert_eq!(name(Family::Victory, "C:/G/VIctory-Raptor/victory.exe", "C:/G/VIctory-Raptor"), Some("VIctory Raptor"));
        assert_eq!(name(Family::Victory, "C:/G/VIctory/victory.exe", "C:/G/VIctory"), Some("VIctory"));
        assert_eq!(name(Family::Bogdy, "C:/G/VIctory Bogdy/victory-amd.exe", "C:/G/VIctory Bogdy"), Some("VIctory Bogdy"));
        assert_eq!(name(Family::Larp, "C:/G/x/newfork.exe", "C:/G/x"), None);
        // Every program name belongs to one build only, so a program's name alone says its family.
        let mut seen = std::collections::HashSet::new();
        assert!(BUILDS.iter().flat_map(|b| b.exes.iter()).all(|e| seen.insert(*e)));
        assert_eq!(Family::Larp.exe_names(), ["larp.exe", engine::EXE, "minixs.exe"]);
    }

    #[test]
    fn americas_launcher_is_not_the_layer() {
        // AmericasLauncher starts LarpCity's larp, so it holds LARP_DATA_DIR too; in the game's folder it was
        // taken for the layer and Windows refused to start it (os error 740).
        let dir = tmp("americas");
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("AmericasLauncher.exe"), b"..LARP_DATA_DIR..").unwrap();
        assert!(detect(&dir, None).is_err());
        let err = detect(&dir.join("AmericasLauncher.exe"), None).unwrap_err();
        assert!(err.contains("not the game layer"), "{err}");
        // A larp beside it is still found.
        std::fs::write(dir.join("larp.exe"), b"..LARP_DATA_DIR..").unwrap();
        assert_eq!(detect(&dir, None).unwrap().2, dir.join("larp.exe"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn scans_wrapper_folders_newest_first() {
        let pc = tmp("scan");
        // C:\Minixs\minixs-win64\minixs.exe: the named folder only wraps the build.
        let minixs = pc.join("Minixs").join("minixs-win64");
        std::fs::create_dir_all(&minixs).unwrap();
        std::fs::write(minixs.join("minixs.exe"), b"..LARP_NO_MODS..").unwrap();
        std::fs::create_dir_all(pc.join("Minixs").join("notes")).unwrap();
        let larp = pc.join("Larp");
        std::fs::create_dir_all(larp.join("bin")).unwrap();
        std::fs::write(larp.join("bin").join("larp.exe"), b"old").unwrap();
        // A folder without a build's word in its name is not opened.
        std::fs::create_dir_all(pc.join("Other")).unwrap();
        std::fs::write(pc.join("Other").join("victory.exe"), b"x").unwrap();
        // Nor is DinoLauncher's engine by itself offered, whatever its folder is called: DinoLauncher is.
        let bare = pc.join(engine::EXE.trim_end_matches(".exe"));
        std::fs::create_dir_all(&bare).unwrap();
        std::fs::write(bare.join(engine::EXE), b"..LARP_NO_MODS..").unwrap();
        let old = std::time::SystemTime::now() - std::time::Duration::from_secs(86_400);
        std::fs::File::options().write(true).open(larp.join("bin").join("larp.exe")).unwrap().set_modified(old).unwrap();

        let roots = |f: Vec<Runtime>| f.into_iter().map(|rt| rt.root).collect::<Vec<_>>();
        assert_eq!(roots(scan(None, &[], &[pc.clone()])), [minixs.clone(), larp.clone()]);
        // The one asked for by name leads, once.
        assert_eq!(roots(scan(Some(&larp), &[], &[pc.clone()])), [larp.clone(), minixs.clone()]);
        // The one already chosen is, and it plays.
        assert_eq!(roots(scan(Some(&bare), &[], &[pc.clone()])), [bare.clone(), minixs.clone(), larp.clone()]);
        let _ = std::fs::remove_dir_all(&pc);
    }

    #[test]
    fn finds_each_layout() {
        let larp = tmp("larp");
        std::fs::create_dir_all(larp.join("bin")).unwrap();
        std::fs::write(larp.join("bin").join("larp.exe"), b"..L\0A\0R\0P\0_\0N\0O\0_\0M\0O\0D\0S\0..").unwrap();
        let rt = Runtime::open(&larp, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Larp);
        assert_eq!(rt.mods, larp.join("mods"));
        assert!(!rt.loader, "larp with its own loader");
        assert_eq!(rt.var("UPSCALER").as_deref(), Some("LARP_UPSCALER"));

        // An older larp, without the loader: ViceHook's goes in bin\.
        std::fs::write(larp.join("bin").join("larp.exe"), b"old").unwrap();
        assert!(Runtime::open(&larp, None, None, None).unwrap().loader);

        // Picking the program itself gives the same folder.
        let rt = Runtime::open(&larp.join("bin").join("larp.exe"), None, None, None).unwrap();
        assert_eq!(rt.root, larp);

        let vic = tmp("victory");
        std::fs::create_dir_all(vic.join("target").join("release")).unwrap();
        std::fs::write(vic.join("target").join("release").join("victory.exe"), b"x").unwrap();
        let rt = Runtime::open(&vic, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Victory);
        assert!(rt.loader);
        assert_eq!(rt.mods, vic.join("target").join("mods"));
        assert_eq!(rt.var("UPSCALER"), None);
        assert_eq!(rt.var("DATA_DIR").as_deref(), Some("VICTORY_DATA_DIR"));
        assert!(Runtime::open(&vic, Some(Family::Larp), None, None).is_err());

        let flat = tmp("flat");
        std::fs::write(flat.join("victory.exe"), b"x").unwrap();
        let rt = Runtime::open(&flat, None, None, None).unwrap();
        assert_eq!(rt.root, flat);
        assert_eq!(rt.mods, flat.join("mods"));

        // DinoLauncher's engine by itself: alone in its folder, mods beside it.
        let bare = tmp("engine");
        std::fs::write(bare.join(engine::EXE), b"..LARP_NO_MODS..").unwrap();
        let rt = Runtime::open(&bare, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Larp);
        assert_eq!(rt.mods, bare.join("mods"));
        assert!(!rt.loader);
        assert!(rt.is_engine() && rt.label().starts_with("DinoLauncher engine · "));
        assert_eq!(Runtime::open(&bare.join(engine::EXE), None, None, None).unwrap().root, bare);
        let _ = std::fs::remove_dir_all(&bare);

        // Built from source (by AmericasLauncher): the program in target\release loads the mods beside it.
        let src = tmp("engine-target");
        std::fs::create_dir_all(src.join("target").join("release")).unwrap();
        std::fs::write(src.join("target").join("release").join(engine::EXE), b"..LARP_NO_MODS..").unwrap();
        let rt = Runtime::open(&src, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Larp);
        assert_eq!(rt.exe, src.join("target").join("release").join(engine::EXE));
        assert_eq!(rt.mods, src.join("target").join("release").join("mods"));
        let _ = std::fs::remove_dir_all(&src);

        // A larp fork with a name VI-DINO does not know: found by its signature, beside the other programs.
        let fork = tmp("fork");
        std::fs::create_dir_all(fork.join("bin")).unwrap();
        std::fs::write(fork.join("bin").join("game_scarlett_master.exe"), b"..LARP_DATA_DIR..").unwrap();
        std::fs::write(fork.join("bin").join("helper.exe"), b"nothing").unwrap();
        std::fs::write(fork.join("bin").join("newfork.exe"), b"..L\0A\0R\0P\0_\0D\0A\0T\0A\0_\0D\0I\0R\0..LARP_NO_MODS..").unwrap();
        let rt = Runtime::open(&fork, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Larp);
        assert_eq!(rt.exe, fork.join("bin").join("newfork.exe"));
        assert_eq!(rt.root, fork);
        assert_eq!(rt.mods, fork.join("mods"));
        assert!(!rt.loader);
        assert_eq!(rt.variant(), "newfork");
        assert_eq!((rt.shown(), rt.started()), (rt.exe.clone(), rt.exe.display().to_string()));
        assert!(Runtime::open(&fork, Some(Family::Larp), None, None).is_ok());
        assert!(Runtime::open(&fork, Some(Family::Victory), None, None).is_err());
        // Picking it by hand gives the same.
        let rt = Runtime::open(&fork.join("bin").join("newfork.exe"), None, None, None).unwrap();
        assert_eq!((rt.family, rt.root.clone()), (Family::Larp, fork.clone()));
        // A program that is no layer is refused.
        assert!(Runtime::open(&fork.join("bin").join("helper.exe"), None, None, None).is_err());
        let _ = std::fs::remove_dir_all(&fork);

        // A larp fork that kept VIctory's names inside is still larp; a VIctory Bogdy fork is Bogdy; a VIctory fork is VIctory.
        let both = tmp("both");
        std::fs::write(both.join("x.exe"), b"VICTORY_DATA_DIR LARP_DATA_DIR").unwrap();
        assert_eq!(Runtime::open(&both, None, None, None).unwrap().family, Family::Larp);
        std::fs::write(both.join("x.exe"), b"VICTORY_DATA_DIR BOGDY_DATA_DIR").unwrap();
        assert_eq!(Runtime::open(&both, None, None, None).unwrap().family, Family::Bogdy);
        std::fs::write(both.join("x.exe"), b"VICTORY_DATA_DIR").unwrap();
        assert_eq!(Runtime::open(&both, None, None, None).unwrap().family, Family::Victory);
        let _ = std::fs::remove_dir_all(&both);

        // VIctory Bogdy: victory-amd.exe with its own mods loader (BOGDY_NO_MODS), BOGDY_* vars and game-folder.txt.
        let bogdy = tmp("bogdy");
        std::fs::write(bogdy.join("victory-amd.exe"), b"..BOGDY_DATA_DIR..BOGDY_NO_MODS..").unwrap();
        let game = bogdy.join("game");
        std::fs::create_dir_all(&game).unwrap();
        std::fs::write(game.join("game_scarlett_master.exe"), b"x").unwrap();
        std::fs::write(bogdy.join("game-folder.txt"), game.display().to_string()).unwrap();
        let rt = Runtime::open(&bogdy, None, None, None).unwrap();
        assert_eq!(rt.family, Family::Bogdy);
        assert!(!rt.loader);
        assert_eq!(rt.mods, bogdy.join("mods"));
        assert_eq!(rt.var("DATA_DIR").as_deref(), Some("BOGDY_DATA_DIR"));
        assert_eq!(rt.var("CACHE_DIR").as_deref(), Some("BOGDY_CACHE_DIR"));
        assert_eq!(rt.var("FSR_PATH").as_deref(), Some("BOGDY_FSR_PATH"));
        assert_eq!(rt.known_game(), Some(game.join("game_scarlett_master.exe")));
        assert_eq!(Runtime::open(&bogdy.join("victory-amd.exe"), None, None, None).unwrap().root, bogdy);
        let _ = std::fs::remove_dir_all(&bogdy);

        assert!(Runtime::open(&tmp("empty"), None, None, None).is_err());
        for d in [larp, vic, flat] {
            let _ = std::fs::remove_dir_all(d);
        }
    }

    /// A DinoLauncher as it is on a player's PC, in `home`: its program, its engine and its folders, with settings
    /// that name them in `named` (`home` itself, or where it was before it was moved).
    fn dino(home: &Path, named: &Path, mods: &str) {
        for d in ["config", "motor", "datos", "cache", "mods"] {
            std::fs::create_dir_all(home.join(d)).unwrap();
        }
        std::fs::write(home.join("DinoLauncher.exe"), b"..LARP_DATA_DIR..").unwrap();
        std::fs::write(home.join("motor").join(engine::EXE), b"..LARP_NO_MODS..LARP_MODS_DIR..").unwrap();
        let at = |sub: &str| named.join(sub).display().to_string().replace('\\', "\\\\");
        let text = format!(
            r#"{{ "schema": 1, "paths": {{ "gameDir": "{}", "engineExe": "{}", "dataDir": "{}", "cacheDir": "{}", "modsDir": "{mods}", "bindings": "" }},
                "launch": {{ "console": "series-s", "resolution": "1920x1080", "vsync": true, "useMfgUnlocker": false }}, "env": {{}} }}"#,
            at("game"), at(&format!(r"motor\{}", engine::EXE)), at("datos"), at("cache"),
        );
        std::fs::write(home.join("config").join("dinolauncher.json"), text).unwrap();
    }

    #[test]
    fn dino_launcher_is_its_folder_program_or_engine() {
        // Not named after it: its program tells it.
        let pc = tmp("dino");
        let home = pc.join("My launcher");
        let escaped = |p: &Path| p.display().to_string().replace('\\', "\\\\");
        dino(&home, &home, &escaped(&home.join("mods")));
        let engine = home.join("motor").join(engine::EXE);
        std::fs::create_dir_all(home.join("game")).unwrap();
        std::fs::write(home.join("game").join("game_scarlett_master.exe"), b"x").unwrap();
        for picked in [home.clone(), home.join("DinoLauncher.exe"), home.join("motor"), engine.clone()] {
            let rt = Runtime::open(&picked, None, None, None).unwrap();
            assert_eq!((rt.family, &rt.root, &rt.exe), (Family::Larp, &home, &engine), "{}", picked.display());
            assert_eq!((&rt.mods, rt.mods_named, rt.loader), (&home.join("mods"), true, false));
            assert_eq!(rt.mods_loaded().collect::<Vec<_>>(), [home.join("mods"), home.join("motor").join("mods")]);
            assert_eq!(rt.label(), "DinoLauncher · My launcher");
            // What a person reads names DinoLauncher, never the engine's file.
            assert_eq!((rt.shown(), rt.started()), (home.join("DinoLauncher.exe"), format!("DinoLauncher's engine in {}", home.join("motor").display())));
            assert_eq!((rt.default_data(), rt.default_cache()), (Some(home.join("datos")), Some(home.join("cache"))));
            assert_eq!(rt.known_game(), Some(home.join("game").join("game_scarlett_master.exe")));
            assert_eq!(rt.vidino_data("Ana").unwrap(), home.join("vidino").join("Ana").join("data"));
        }
        assert!(Runtime::open(&home, Some(Family::Larp), None, None).is_ok());
        assert!(Runtime::open(&home, Some(Family::Victory), None, None).is_err());

        // Another engine kept there is not the one it starts: it is an engine by itself, with its own folders.
        let other = home.join("motor-versiones").join("0.7");
        std::fs::create_dir_all(&other).unwrap();
        std::fs::write(other.join(engine::EXE), b"..LARP_NO_MODS..LARP_MODS_DIR..").unwrap();
        let rt = Runtime::open(&other.join(engine::EXE), None, None, None).unwrap();
        assert_eq!((rt.build_name().as_str(), &rt.root, &rt.mods, rt.mods_named), ("DinoLauncher engine", &other, &other.join("mods"), false));
        assert_eq!((rt.shown(), rt.started()), (other.clone(), format!("DinoLauncher's engine in {}", other.display())));

        // An engine that does not know LARP_MODS_DIR, and settings that name no mods folder or the engine's: only the
        // `mods` beside the engine loads, and it needs no naming.
        let beside = home.join("motor").join("mods");
        std::fs::write(&engine, b"..LARP_NO_MODS..").unwrap();
        let rt = Runtime::open(&home, None, None, None).unwrap();
        assert_eq!((&rt.mods, rt.mods_named), (&beside, false));
        for mods in [String::new(), escaped(&beside), escaped(&pc.join("gone"))] {
            dino(&home, &home, &mods);
            std::fs::create_dir_all(&beside).unwrap();
            let _ = std::fs::remove_dir(home.join("mods"));
            let rt = Runtime::open(&home, None, None, None).unwrap();
            assert_eq!((&rt.mods, rt.mods_named), (&beside, false), "modsDir {mods:?}");
            assert_eq!(rt.mods_loaded().collect::<Vec<_>>(), [beside.as_path()]);
        }
        let _ = std::fs::remove_dir_all(&pc);
    }

    #[test]
    fn a_dino_launcher_that_was_moved_or_never_opened() {
        let pc = tmp("dino-moved");
        // Its settings still name the old place.
        let (old, home) = (pc.join("old"), pc.join("DinoLauncher"));
        dino(&home, &old, &old.join("mods").display().to_string().replace('\\', "\\\\"));
        let rt = Runtime::open(&home, None, None, None).unwrap();
        assert_eq!((&rt.exe, &rt.mods, rt.mods_named), (&home.join("motor").join(engine::EXE), &home.join("mods"), true));
        assert_eq!((rt.default_data(), rt.default_cache()), (Some(home.join("datos")), Some(home.join("cache"))));

        // Unpacked and not opened yet: no settings.
        std::fs::remove_dir_all(home.join("config")).unwrap();
        std::fs::remove_dir_all(home.join("datos")).unwrap();
        let rt = Runtime::open(&home, None, None, None).unwrap();
        assert_eq!((rt.label().as_str(), rt.default_data()), ("DinoLauncher", Some(home.join("datos"))));
        assert_eq!((&rt.mods, rt.mods_named), (&home.join("motor").join("mods"), false));
        assert_eq!(rt.launcher_choices().console.as_deref(), Some("s"));

        // The quick setup finds it by its folder's name, and does not offer its other engines.
        assert_eq!(scan(None, &[], &[pc.clone()]).into_iter().map(|rt| rt.root).collect::<Vec<_>>(), [home.clone()]);

        // Without its engine it is named, never taken for the engine (it holds LARP_DATA_DIR too).
        std::fs::remove_dir_all(home.join("motor")).unwrap();
        for picked in [home.clone(), home.join("DinoLauncher.exe")] {
            let err = Runtime::open(&picked, None, None, None).unwrap_err();
            assert!(err.contains("is DinoLauncher") && err.contains("engine"), "{err}");
        }
        // Put beside an engine and never opened, it does not hide it.
        std::fs::write(home.join(engine::EXE), b"..LARP_NO_MODS..").unwrap();
        assert_eq!(Runtime::open(&home, None, None, None).unwrap().exe, home.join(engine::EXE));
        let _ = std::fs::remove_dir_all(&pc);
    }

    #[test]
    fn dino_launcher_says_how_it_starts_its_engine() {
        let c = LauncherChoices::from_dino_plan(
            r#"{ "kind": "Play", "program": "D:\\Dino\\motor\\engine.exe", "cwd": "D:\\Dino\\motor",
                "args": ["run", "D:\\G\\game_scarlett_master.exe", "--execute", "--console", "series-s", "--stream-budget", "4096", "--card-budget", "7000", "--", "-skipToIIS", "--console"],
                "env": { "LARP_CACHE_DIR": "D:\\Dino\\cache", "LARP_DATA_DIR": "D:\\Dino\\datos", "LARP_DLSS_PRESET": "K", "LARP_GAME_DIR": "D:\\G", "LARP_MODS_DIR": "D:\\Dino\\mods", "NO_COLOR": "1" },
                "envRemove": ["LARP_RAIN_FIX"], "notes": [] }"#,
        )
        .unwrap();
        assert_eq!((c.console.as_deref(), c.stream_budget.as_deref(), c.card_budget.as_deref()), (Some("s"), Some("4096"), Some("7000")));
        // Its folders are VI-DINO's to name.
        assert_eq!(c.env, [("LARP_DLSS_PRESET".to_string(), "K".to_string()), ("LARP_GAME_DIR".to_string(), r"D:\G".to_string())]);
        assert!(c.note.is_none() && c.vars().is_empty());
        // Not among its variables: VI-DINO does not add the MFG-Unlocker by itself, as it does for an engine without DinoLauncher.
        assert_eq!(c.mfg_unlocker_dll(Path::new("D:\\Dino\\motor")), None);

        // Mods turned off there: the client is one, so that is said and not passed.
        let c = LauncherChoices::from_dino_plan(r#"{ "args": ["run", "g", "--console", "series-x"], "env": { "LARP_NO_MODS": "1" } }"#).unwrap();
        assert!(c.env.is_empty() && c.note.is_some_and(|n| n.contains("mods are off")));
        for other in ["", "No se puede arrancar: falta el juego", "{}", r#"{ "args": [], "env": 1 }"#] {
            assert_eq!(LauncherChoices::from_dino_plan(other), None, "{other}");
        }

        // It does not answer (no such command in the program here): its settings, and that is said.
        let pc = tmp("dino-settings");
        dino(&pc, &pc, "");
        std::fs::write(pc.join("datos").join("bindings.ini"), "x").unwrap();
        let c = Runtime::open(&pc, None, None, None).unwrap().launcher_choices();
        assert_eq!((c.console.as_deref(), c.resolution.as_deref(), c.vsync), (Some("s"), Some("1920x1080"), Some(true)));
        assert_eq!(c.env, [("LARP_MNK_BINDINGS".to_string(), pc.join("datos").join("bindings.ini").display().to_string())]);
        assert!(c.note.is_some_and(|n| n.contains("did not say")));
        let _ = std::fs::remove_dir_all(&pc);
    }

    #[test]
    fn known_game_with_a_byte_order_mark() {
        let dir = tmp("bom");
        std::fs::create_dir_all(dir.join("bin")).unwrap();
        std::fs::write(dir.join("bin").join("larp.exe"), b"x").unwrap();
        let game = dir.join("game");
        std::fs::create_dir_all(&game).unwrap();
        std::fs::write(game.join("game_scarlett_master.exe"), b"x").unwrap();
        // As larp's configure.ps1 writes it (Windows PowerShell 5.1, Set-Content -Encoding utf8).
        std::fs::write(dir.join("game-dir.txt"), format!("\u{feff}{}\r\n", game.display())).unwrap();
        let rt = Runtime::open(&dir, None, None, None).unwrap();
        assert_eq!(rt.known_game(), Some(game.join("game_scarlett_master.exe")));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn command_lines() {
        let rt = Runtime { family: Family::Larp, root: "C:\\L".into(), exe: "C:\\L\\bin\\larp.exe".into(), mods: "C:\\L\\mods".into(), loader: false, command: None, mods_named: false, engine_mods: None, dino: None };
        let (exe, args) = rt.command_line(Path::new("C:\\G 6\\game_scarlett_master.exe"), "x", &["--stream-budget".into(), "4096".into()]);
        assert_eq!(exe, PathBuf::from("C:\\L\\bin\\larp.exe"));
        assert_eq!(args, "run \"C:\\G 6\\game_scarlett_master.exe\" --console series-x --execute --stream-budget 4096");

        let rt = Runtime::open(Path::new("C:\\X"), Some(Family::Custom), Some("\"C:\\My Layer\\x.exe\" go {game} --fast".into()), Some("C:\\X\\mods".into())).unwrap();
        let (exe, args) = rt.command_line(Path::new("C:\\G\\g.exe"), "x", &[]);
        assert_eq!(exe, PathBuf::from("C:\\My Layer\\x.exe"));
        assert_eq!(args, "go C:\\G\\g.exe --fast");
        assert_eq!(split_command("a \"b c\" \"\" d"), vec!["a", "b c", "", "d"]);
    }

    #[test]
    fn skip_intro_is_the_games_first_argument() {
        let v = |s: &[&str]| s.iter().map(|x| x.to_string()).collect::<Vec<_>>();
        assert_eq!(with_skip_intro(Vec::new()), v(&["--", "-skipToIIS"]));
        assert_eq!(with_skip_intro(v(&["--stream-budget", "4096"])), v(&["--stream-budget", "4096", "--", "-skipToIIS"]));
        assert_eq!(with_skip_intro(v(&["--", "-foo"])), v(&["--", "-skipToIIS", "-foo"]));
        assert_eq!(with_skip_intro(v(&["--", "-skipToIIS"])), v(&["--", "-skipToIIS"]));
    }

    #[test]
    fn parses_families() {
        assert_eq!(Family::parse("auto").unwrap(), None);
        assert_eq!(Family::parse("larp-amd").unwrap(), Some(Family::Larp));
        assert_eq!(Family::parse("Raptor").unwrap(), Some(Family::Victory));
        assert_eq!(Family::parse("victory-bogdy").unwrap(), Some(Family::Bogdy));
        assert_eq!(Family::parse("bogdy").unwrap(), Some(Family::Bogdy));
        assert!(Family::parse("xenia").is_err());
    }
}
