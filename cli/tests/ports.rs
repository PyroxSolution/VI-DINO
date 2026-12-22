//! Every game build ("port") VI-DINO knows, started for real by `vidino play`: a folder laid out as that build's,
//! with a small program in the place of its own, and a connect to a server. The program writes down that it ran,
//! with which arguments and variables, and what was in its mods folder at that moment; then it ends, as a build
//! that handed the game on.
//!
//! What this shows for each build: VI-DINO finds it in its folder and names it, puts the client where that build
//! loads mods from (and ViceHook's loader beside a program that has no mods loader of its own), starts its program
//! with the game and the server, and takes the client out again when it is gone. What it does not show: the real
//! build, the game or the client in it (`tools/test-ports.ps1` starts the builds installed on a PC).
//!
//! A new build is one row in `PORTS`. Windows only, as `vidino play` is.
#![cfg(windows)]

use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant};

/// A build as it is on a player's PC.
struct Port {
    /// What `vidino play` must call it ("starting <name> · <folder>", or the name alone in a folder of that name).
    name: &'static str,
    /// Its folder's name.
    folder: &'static str,
    /// Its program, from its folder.
    exe: &'static str,
    /// What its program holds that VI-DINO reads: the variables it knows (how a renamed fork is told), and
    /// `<PREFIX>NO_MODS` when it loads its mods folder itself.
    holds: &'static str,
    /// Its mods folder, from its folder.
    mods: &'static str,
    /// ViceHook's loader goes beside its program.
    loader: bool,
    /// The prefix of its variables.
    prefix: &'static str,
    /// What VI-DINO reads of its own launcher: (path from its folder, text), with `{root}` for that folder as JSON
    /// writes it. An `.exe` is the stand-in program, holding that text.
    launcher: &'static [(&'static str, &'static str)],
    /// What its launcher's options must become, as the stand-in program writes it down.
    options: &'static [&'static str],
}

/// DinoLauncher's engine, by the name its file has (`runtime::engine::EXE`).
macro_rules! engine {
    () => {
        "vodka.exe"
    };
}

/// DinoLauncher: its settings, and what it answers when it is asked how it starts its engine.
const DINO: &[(&str, &str)] = &[
    ("DinoLauncher.exe", "LARP_DATA_DIR --plan"),
    (
        r"config\dinolauncher.json",
        concat!(
            r#"{ "paths": { "engineExe": "{root}\\motor\\"#,
            engine!(),
            r#"", "dataDir": "{root}\\datos", "modsDir": "{root}\\mods" }, "launch": { "console": "series-x" } }"#
        ),
    ),
    (
        "plan.json",
        r#"{ "args": ["run", "D:\\Other\\game_scarlett_master.exe", "--execute", "--console", "series-s", "--card-budget", "7000", "--", "-skipToIIS"],
            "env": { "LARP_DATA_DIR": "{root}\\datos", "LARP_GAME_DIR": "D:\\Other", "LARP_MODS_DIR": "{root}\\mods", "LARP_DLSS_PRESET": "K" } }"#,
    ),
];

const PORTS: &[Port] = &[
    // larpCity's larp: bin\larp.exe, mods beside bin.
    Port { name: "larp", folder: "Larp", exe: r"bin\larp.exe", holds: "LARP_DATA_DIR LARP_NO_MODS", mods: "mods", loader: false, prefix: "LARP_", launcher: &[], options: &[] },
    // An older larp without its own mods loader.
    Port { name: "larp", folder: "larp-old", exe: r"bin\larp.exe", holds: "LARP_DATA_DIR", mods: "mods", loader: true, prefix: "LARP_", launcher: &[], options: &[] },
    // Forks that kept larp's program name: told by their folder.
    Port { name: "larp-amd", folder: "larp-amd-1.3", exe: r"bin\larp.exe", holds: "LARP_DATA_DIR LARP_NO_MODS", mods: "mods", loader: false, prefix: "LARP_", launcher: &[], options: &[] },
    Port { name: "GIMZZY", folder: "GIMZZY build", exe: r"bin\larp.exe", holds: "LARP_DATA_DIR LARP_NO_MODS", mods: "mods", loader: false, prefix: "LARP_", launcher: &[], options: &[] },
    // DinoLauncher's engine without it: alone in its folder.
    Port { name: "DinoLauncher engine", folder: "engine-win64", exe: engine!(), holds: "LARP_DATA_DIR LARP_NO_MODS", mods: "mods", loader: false, prefix: "LARP_", launcher: &[], options: &[] },
    // DinoLauncher: its engine in motor\, its mods apart from it, started with the options chosen in DinoLauncher.
    Port { name: "DinoLauncher", folder: "DinoLaunch", exe: concat!(r"motor\", engine!()), holds: "LARP_DATA_DIR LARP_NO_MODS LARP_MODS_DIR", mods: "mods", loader: false, prefix: "LARP_", launcher: DINO, options: &["arg=series-s", "arg=--card-budget", "arg=7000", "env=LARP_DLSS_PRESET=K", r"env=LARP_MODS_DIR={mods}", "env=LARP_GAME_DIR={game}"] },
    Port { name: "minixs", folder: "minixs", exe: "minixs.exe", holds: "LARP_DATA_DIR LARP_NO_MODS", mods: "mods", loader: false, prefix: "LARP_", launcher: &[], options: &[] },
    // A larp fork VI-DINO has no row for: found by what its program reads.
    Port { name: "newfork (larp)", folder: "somefork", exe: r"bin\newfork.exe", holds: "LARP_DATA_DIR LARP_NO_MODS", mods: "mods", loader: false, prefix: "LARP_", launcher: &[], options: &[] },
    // VIctory and its forks: no mods loader of their own.
    Port { name: "VIctory", folder: "VIctory", exe: "victory.exe", holds: "VICTORY_DATA_DIR", mods: "mods", loader: true, prefix: "VICTORY_", launcher: &[], options: &[] },
    Port { name: "VIctory Raptor", folder: "VIctory-Raptor", exe: "victory.exe", holds: "VICTORY_DATA_DIR", mods: "mods", loader: true, prefix: "VICTORY_", launcher: &[], options: &[] },
    Port { name: "VIctory Bogdy", folder: "VIctory Bogdy", exe: "victory-amd.exe", holds: "BOGDY_DATA_DIR BOGDY_NO_MODS", mods: "mods", loader: false, prefix: "BOGDY_", launcher: &[], options: &[] },
];

/// The program in the place of a build's own. It writes `started.txt` beside itself: its arguments, the
/// variables of VI-DINO and of the layers, and the files of the mods folder the test names (PORTS_TEST_MODS) and of
/// its own folder, as they are while "the game" runs.
const STUB: &str = r#"
use std::io::Write;
fn main() {
    let me = std::env::current_exe().unwrap();
    let dir = me.parent().unwrap().to_path_buf();
    // In the place of DinoLauncher: `--plan play --out <file>`.
    let given: Vec<String> = std::env::args().skip(1).collect();
    if given.first().is_some_and(|a| a == "--plan") {
        assert_eq!((given[1].as_str(), given[2].as_str()), ("play", "--out"));
        std::fs::copy(dir.join("plan.json"), &given[3]).unwrap();
        return;
    }
    let mut out = String::new();
    out.push_str(&format!("holds={}\n", HOLDS));
    for a in std::env::args().skip(1) {
        out.push_str(&format!("arg={a}\n"));
    }
    for (k, v) in std::env::vars() {
        if ["VIDINO_", "LARP_", "VICTORY_", "BOGDY_", "DARNER_"].iter().any(|p| k.starts_with(p)) {
            out.push_str(&format!("env={k}={v}\n"));
        }
    }
    let list = |what: &str, d: &std::path::Path, out: &mut String| {
        if let Ok(rd) = std::fs::read_dir(d) {
            for e in rd.flatten() {
                out.push_str(&format!("{what}={}\n", e.file_name().to_string_lossy().to_lowercase()));
            }
        }
    };
    if let Some(m) = std::env::var_os("PORTS_TEST_MODS") {
        list("mods", std::path::Path::new(&m), &mut out);
    }
    list("beside", &dir, &mut out);
    std::fs::File::create(dir.join("started.txt")).unwrap().write_all(out.as_bytes()).unwrap();
}
"#;

fn tmp() -> PathBuf {
    let d = std::env::temp_dir().join(format!("vidino-ports-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}

/// Builds the stub once for each thing a program can hold.
fn stub(work: &Path, holds: &str) -> PathBuf {
    let tag: String = holds.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '_' }).collect();
    let exe = work.join(format!("stub-{tag}.exe"));
    if exe.is_file() {
        return exe;
    }
    let src = work.join(format!("stub-{tag}.rs"));
    std::fs::write(&src, format!("const HOLDS: &str = {holds:?};\n{STUB}")).unwrap();
    let rustc = std::env::var_os("RUSTC").unwrap_or_else(|| "rustc".into());
    let out = Command::new(rustc).arg("--edition=2021").arg("-o").arg(&exe).arg(&src).output().expect("rustc builds the stand-in program");
    assert!(out.status.success(), "rustc: {}", String::from_utf8_lossy(&out.stderr));
    exe
}

fn wait_until(what: &str, f: impl Fn() -> bool) {
    let start = Instant::now();
    while !f() {
        assert!(start.elapsed() < Duration::from_secs(30), "{what}");
        std::thread::sleep(Duration::from_millis(100));
    }
}

#[test]
fn every_port_is_found_and_started_on_connect() {
    let work = tmp();
    // The client's files and the game: stand-ins, named in a config.ini of this test's own.
    let client = work.join("client");
    std::fs::create_dir_all(&client).unwrap();
    std::fs::write(client.join("vidino.asi"), b"vidino.asi").unwrap();
    std::fs::write(client.join("ViceHook.dll"), b"ViceHook.dll").unwrap();
    std::fs::write(client.join("xinput1_4.dll"), b"ViceHookLoader").unwrap();
    let game = work.join("game").join("game_scarlett_master.exe");
    std::fs::create_dir_all(game.parent().unwrap()).unwrap();
    std::fs::write(&game, b"game").unwrap();
    // Where a layer keeps its saves and settings: the start copies it for the player.
    let data = work.join("layer-data");
    std::fs::create_dir_all(&data).unwrap();
    std::fs::write(data.join("settings.ini"), "resolution = 1080p\n").unwrap();
    let config = work.join("config").join("config.ini");
    std::fs::create_dir_all(config.parent().unwrap()).unwrap();
    std::fs::write(
        &config,
        format!(
            "[vidino]\nasi={}\nvicehook={}\nloader={}\n",
            client.join("vidino.asi").display(),
            client.join("ViceHook.dll").display(),
            client.join("xinput1_4.dll").display()
        ),
    )
    .unwrap();

    let mut failures = Vec::new();
    for p in PORTS {
        let root = work.join("ports").join(p.folder);
        let exe = root.join(p.exe);
        let mods = root.join(p.mods);
        std::fs::create_dir_all(exe.parent().unwrap()).unwrap();
        std::fs::copy(stub(&work, p.holds), &exe).unwrap();
        for (path, text) in p.launcher {
            let file = root.join(path);
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            if path.ends_with(".exe") {
                std::fs::copy(stub(&work, text), &file).unwrap();
            } else {
                std::fs::write(&file, text.replace("{root}", &root.display().to_string().replace('\\', "\\\\"))).unwrap();
            }
        }
        // Another multiplayer's client the player has there: out of the way while VI-DINO plays.
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::write(mods.join("americasm.asi"), b"americasm").unwrap();

        let out = Command::new(env!("CARGO_BIN_EXE_vidino"))
            .args(["play", "127.0.0.1:7788", "--name", "Ana", "--wait"])
            .arg("--larp")
            .arg(&root)
            .arg("--game")
            .arg(&game)
            .arg("--data")
            .arg(&data)
            .arg("--cache")
            .arg(work.join("layer-cache"))
            .env("VIDINO_CONFIG", &config)
            .env("LOCALAPPDATA", work.join("local"))
            .env("APPDATA", work.join("roaming"))
            .env("PORTS_TEST_MODS", &mods)
            .env_remove("VIDINO_LARP")
            .env_remove("VIDINO_GAME")
            .output()
            .expect("vidino.exe runs");
        let said = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
        let started = std::fs::read_to_string(exe.parent().unwrap().join("started.txt")).unwrap_or_default();
        let has = |line: &str| started.lines().any(|l| l.eq_ignore_ascii_case(line));
        let env_is = |key: &str| started.lines().find_map(|l| l.strip_prefix(&format!("env={key}=")).map(str::to_string));
        let mut wrong: Vec<String> = Vec::new();
        let mut check = |ok: bool, what: &str| {
            if !ok {
                wrong.push(what.to_string());
            }
        };

        check(out.status.success(), "vidino play ends well");
        let label = if p.folder.eq_ignore_ascii_case(p.name) { p.name.to_string() } else { format!("{} · {}", p.name, p.folder) };
        check(said.lines().any(|l| l.trim() == format!("starting {label}")), "it is found and named");
        check(!started.is_empty(), "its program ran");
        // `<exe> run <game> --console series-x --execute` (series-s when its launcher is set to that)
        let console = if p.options.contains(&"arg=series-s") { "series-s" } else { "series-x" };
        let args: Vec<&str> = started.lines().filter_map(|l| l.strip_prefix("arg=")).collect();
        check(args.first() == Some(&"run"), "its first argument is run");
        check(args.get(1).is_some_and(|g| Path::new(g) == game), "then the game");
        check(args.iter().any(|a| *a == "--execute") && args.windows(2).any(|w| w == ["--console", console]), "then the console and --execute");
        for option in p.options {
            let option = option.replace("{mods}", &mods.display().to_string()).replace("{game}", &game.parent().unwrap().display().to_string());
            check(has(&option), &format!("its launcher's options: {option}"));
        }
        check(env_is("VIDINO_SERVER").as_deref() == Some("127.0.0.1:7788"), "the server to connect to");
        check(env_is("VIDINO_NAME").as_deref() == Some("Ana"), "the player's name");
        check(env_is("VIDINO_FREEROAM").as_deref() == Some("1"), "freeroam");
        check(env_is(&format!("{}DATA_DIR", p.prefix)).is_some_and(|d| Path::new(&d).join("settings.ini").is_file()), "a data folder of its own, with the layer's settings");
        check(env_is(&format!("{}CACHE_DIR", p.prefix)).is_some(), "the layer's cache, which the client's file report reads");
        // The client where this build loads it from, while the game runs.
        check(has("mods=vidino.asi") && has("mods=vicehook.dll"), "the client is in its mods folder");
        check(!has("mods=americasm.asi") && has("mods=americasm.asi.vidino-saved"), "another multiplayer's client is set aside");
        check(has("beside=xinput1_4.dll") == p.loader, "ViceHook's loader beside its program only when it needs one");
        if !wrong.is_empty() {
            failures.push(format!("{} ({}): {}\n--- vidino play said:\n{said}--- its program saw:\n{started}", p.name, p.folder, wrong.join("; ")));
            continue;
        }
        // The game is gone: the client comes out and what was set aside goes back (the mods guard does it).
        let start = Instant::now();
        let clean = || !mods.join("vidino.asi").exists() && !mods.join("ViceHook.dll").exists() && mods.join("americasm.asi").is_file() && !exe.with_file_name("xinput1_4.dll").exists();
        while !clean() && start.elapsed() < Duration::from_secs(30) {
            std::thread::sleep(Duration::from_millis(100));
        }
        if !clean() {
            let left: Vec<String> = std::fs::read_dir(&mods).map(|d| d.flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect()).unwrap_or_default();
            failures.push(format!("{} ({}): the client is not taken out after the game; mods holds {left:?}\n--- vidino play said:\n{said}", p.name, p.folder));
        }
    }
    assert!(failures.is_empty(), "{} of {} ports:\n\n{}", failures.len(), PORTS.len(), failures.join("\n\n"));
    // No guard is left running on these folders.
    wait_until("the manifest of installed files is gone", || !config.with_file_name("mods-installed.txt").exists());
    let _ = std::fs::remove_dir_all(&work);
}

/// A folder with no build in it is said so, and nothing starts.
#[test]
fn a_folder_without_a_port_is_refused() {
    let work = std::env::temp_dir().join(format!("vidino-ports-none-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&work);
    std::fs::create_dir_all(work.join("empty")).unwrap();
    std::fs::write(work.join("empty").join("helper.exe"), b"nothing").unwrap();
    let out = Command::new(env!("CARGO_BIN_EXE_vidino"))
        .args(["play", "127.0.0.1:7788", "--dry-run", "--larp"])
        .arg(work.join("empty"))
        .env("VIDINO_CONFIG", work.join("config.ini"))
        .output()
        .expect("vidino.exe runs");
    assert!(!out.status.success());
    assert!(String::from_utf8_lossy(&out.stderr).contains("is not a game folder VI-DINO knows"), "{}", String::from_utf8_lossy(&out.stderr));
    let _ = std::fs::remove_dir_all(&work);
}
