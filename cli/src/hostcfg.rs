//! The server the window hosts: its settings as a FiveM-style server.cfg, which vidino-server reads with
//! `--cfg`. The window's Host server screen edits it; the file can also be edited by hand (lines this
//! does not know, such as `add_ace` or `setr`, are kept as they are).

use std::io::{self, Read};
use std::path::{Path, PathBuf};

use vidino_proto::{cfgline, names, DEFAULT_PORT, DEFAULT_RANGE, DEFAULT_TICK_HZ, MAX_RANGE, MAX_TICK_HZ, MIN_RANGE, MIN_TICK_HZ};

/// Where a hosted server puts freeroam players unless told otherwise: a beach in Vice City.
pub const DEFAULT_SPAWN: &str = "-2283.9,-5936.5,2.9,0";
/// The protocol carries the player count in one byte.
pub const MAX_PLAYERS: u32 = 255;

#[derive(Debug, Clone, PartialEq)]
pub struct HostCfg {
    pub name: String,
    pub port: u16,
    /// 0.0.0.0 (other PCs may join: the firewall asks once) instead of 127.0.0.1.
    pub lan: bool,
    pub max: u32,
    pub password: String,
    /// x,y,z[,heading]
    pub spawn: String,
    /// vidino_tick_hz: snapshots a second (Advanced).
    pub tick_hz: u16,
    /// vidino_range: metres within which players see each other (Advanced).
    pub range: u32,
    /// The resources folder; empty: `resources` beside server.cfg.
    pub resources: String,
    /// `ensure` lines, in order: resources, and `[category]` folders of them.
    pub ensure: Vec<String>,
    /// `stop` lines after a `[category]` of those, for what the server does not start of it, and the `ensure` that each
    /// one follows.
    pub stop: Vec<(String, String)>,
    /// `set key value` lines.
    pub convars: Vec<(String, String)>,
    /// Lines kept as they were (setr, sets, add_ace, exec...).
    pub extra: Vec<String>,
}

impl HostCfg {
    pub fn new(name: &str) -> HostCfg {
        HostCfg {
            name: name.to_string(),
            port: DEFAULT_PORT,
            lan: false,
            max: 32,
            password: String::new(),
            spawn: DEFAULT_SPAWN.to_string(),
            tick_hz: DEFAULT_TICK_HZ,
            range: DEFAULT_RANGE as u32,
            resources: String::new(),
            ensure: Vec::new(),
            stop: Vec::new(),
            convars: Vec::new(),
            extra: Vec::new(),
        }
    }

    /// Reads a server.cfg; what is missing keeps `defaults`.
    pub fn parse(text: &str, defaults: HostCfg) -> HostCfg {
        let mut c = HostCfg { ensure: Vec::new(), stop: Vec::new(), convars: Vec::new(), extra: Vec::new(), ..defaults };
        for line in cfgline::lines(text) {
            let w = &line.words;
            let cmd = w[0].to_ascii_lowercase();
            // `set sv_hostname x` and `sv_hostname x` are the same convar, and so are `vimp_range` and `vidino_range`
            // (names.rs): saving gives it the name of today.
            let name = w.get(1).map(|n| names::convar(n).into_owned()).unwrap_or_default();
            // `sv_password #1234`: a comment, for the server too. Older versions took it for the value, so the screen
            // shows it, and saving puts it in quotes.
            let said = line.text.strip_prefix(line.code).unwrap_or_default().trim();
            let (key, val) = match (cmd.as_str(), w.len()) {
                ("set", 2) if !said.is_empty() => (name.to_ascii_lowercase(), said.to_string()),
                ("set", n) if n >= 3 => (name.to_ascii_lowercase(), w[2..].join(" ")),
                (k, 1) if k.starts_with("sv_") && !said.is_empty() => (k.to_string(), said.to_string()),
                (k, n) if n >= 2 && k.starts_with("sv_") => (k.to_string(), w[1..].join(" ")),
                _ => (String::new(), String::new()),
            };
            match (cmd.as_str(), key.as_str()) {
                (_, "sv_hostname") => c.name = val,
                (_, "sv_maxclients") => c.max = val.trim().parse().unwrap_or(c.max),
                (_, "sv_password") => c.password = val,
                (_, "vidino_spawn") => c.spawn = val,
                (_, "vidino_resources") => c.resources = val,
                (_, "vidino_tick_hz") => c.tick_hz = val.trim().parse().unwrap_or(c.tick_hz),
                (_, "vidino_range") => c.range = val.trim().parse::<f32>().map(|r| r.round() as u32).unwrap_or(c.range),
                // JSON may take several lines, and the screen has one for a value: only blanks are lost.
                ("set", _) if val.contains('\n') => c.convars.push((name, val.lines().map(str::trim).collect::<Vec<_>>().join(" "))),
                ("set", _) if w.len() >= 3 => c.convars.push((name, val)),
                ("ensure" | "start", _) if w.len() >= 2 => {
                    if !c.ensure.contains(&w[1]) {
                        c.ensure.push(w[1].clone());
                    }
                }
                ("stop", _) if w.len() >= 2 => {
                    c.ensure.retain(|r| *r != w[1]);
                    if let Some(after) = c.ensure.last().filter(|_| c.ensure.iter().any(|r| is_category(r))) {
                        c.stop.push((w[1].clone(), after.clone()));
                    }
                }
                ("endpoint_add_udp", _) if w.len() >= 2 => {
                    if let Some((ip, port)) = w[1].rsplit_once(':') {
                        c.port = port.parse().unwrap_or(c.port);
                        c.lan = ip != "127.0.0.1" && ip != "localhost";
                    }
                }
                ("endpoint_add_tcp", _) => {}
                _ => c.extra.push(line.text.replace("\r\n", "\n")),
            }
        }
        c
    }

    /// The problems that would stop it from being saved, for the screen.
    pub fn check(&self) -> Vec<String> {
        let mut bad = Vec::new();
        if self.name.trim().is_empty() {
            bad.push("Server name: it needs one".to_string());
        }
        if self.name.chars().count() > 64 {
            bad.push("Server name: 64 characters at most".to_string());
        }
        if self.port == 0 {
            bad.push("Port: 1 to 65535".to_string());
        }
        if self.max == 0 || self.max > MAX_PLAYERS {
            bad.push(format!("Max players: 1 to {MAX_PLAYERS}"));
        }
        if self.password.len() > vidino_proto::MAX_PASSWORD {
            bad.push(format!("Password: {} bytes at most", vidino_proto::MAX_PASSWORD));
        }
        if spawn(&self.spawn).is_none() {
            bad.push("Spawn: x, y, z and an optional heading, as numbers".to_string());
        }
        if !(MIN_TICK_HZ..=MAX_TICK_HZ).contains(&self.tick_hz) {
            bad.push(format!("Tick rate: {MIN_TICK_HZ} to {MAX_TICK_HZ} Hz"));
        }
        if !(MIN_RANGE as u32..=MAX_RANGE as u32).contains(&self.range) {
            bad.push(format!("Range: {MIN_RANGE} to {MAX_RANGE} m"));
        }
        if !self.resources.trim().is_empty() && !Path::new(self.resources.trim()).is_dir() {
            bad.push(format!("Resources folder: {} does not exist", self.resources.trim()));
        }
        for r in &self.ensure {
            if !is_word(r) && !is_category(r) {
                bad.push(format!("Resource \"{r}\": letters, digits, - _ . only"));
            }
        }
        for (k, _) in &self.convars {
            if !is_word(k) {
                bad.push(format!("Convar \"{k}\": letters, digits, - _ . : only"));
            }
        }
        bad
    }

    pub fn to_cfg(&self) -> String {
        let ip = if self.lan { "0.0.0.0" } else { "127.0.0.1" };
        let q = cfgline::quoted;
        let mut o = String::new();
        o.push_str("# VI-DINO server, written by the window's Host server screen (it keeps lines it does not know).\n");
        o.push_str("# Start it with: vidino host --cfg <this file>, or vidino-server --cfg <this file>\n\n");
        o.push_str(&format!("endpoint_add_tcp \"{ip}:{}\"\nendpoint_add_udp \"{ip}:{}\"\n\n", self.port, self.port));
        o.push_str(&format!("sv_hostname {}\nsv_maxclients {}\n", q(self.name.trim()), self.max));
        if !self.password.is_empty() {
            o.push_str(&format!("set sv_password {}\n", q(&self.password)));
        }
        o.push_str(&format!("set vidino_spawn {}\n", q(self.spawn.trim())));
        // Advanced: only when not the default, so a server.cfg follows a newer default.
        if self.tick_hz != DEFAULT_TICK_HZ {
            o.push_str(&format!("set vidino_tick_hz {}\n", self.tick_hz));
        }
        if self.range != DEFAULT_RANGE as u32 {
            o.push_str(&format!("set vidino_range {}\n", self.range));
        }
        if !self.resources.trim().is_empty() {
            o.push_str(&format!("set vidino_resources {}\n", q(self.resources.trim())));
        }
        if !self.convars.is_empty() {
            o.push('\n');
            for (k, v) in &self.convars {
                o.push_str(&format!("set {k} {}\n", q(v)));
            }
        }
        if !self.extra.is_empty() {
            o.push('\n');
            for l in &self.extra {
                o.push_str(l);
                o.push('\n');
            }
        }
        if !self.ensure.is_empty() {
            o.push('\n');
            let (mut stop, mut line) = (self.stop.clone(), |verb: &str, r: &str| o.push_str(&format!("{verb} {r}\n")));
            // Added to the list on the screen, it starts.
            stop.retain(|(s, _)| !self.ensure.contains(s));
            for r in &self.ensure {
                line("ensure", r);
                stop.iter().filter(|(_, after)| after == r).for_each(|(s, _)| line("stop", s));
                stop.retain(|(_, after)| after != r);
            }
            stop.iter().for_each(|(s, _)| line("stop", s));
        }
        o
    }

    /// The resources folder the server will use.
    pub fn resources_dir(&self, cfg: &Path) -> PathBuf {
        match self.resources.trim() {
            "" => cfg.parent().unwrap_or(Path::new(".")).join("resources"),
            r => PathBuf::from(r),
        }
    }
}

fn is_word(s: &str) -> bool {
    !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || "-_.:".contains(c))
}

/// The name of a `[category]` folder: `ensure` takes one for every resource in it, as FXServer does.
fn is_category(s: &str) -> bool {
    s.strip_prefix('[').and_then(|s| s.strip_suffix(']')).is_some_and(is_word)
}

/// x,y,z[,heading]
pub fn spawn(s: &str) -> Option<[f32; 4]> {
    let n: Vec<f32> = s.split(',').map(|x| x.trim().parse().ok()).collect::<Option<_>>()?;
    if n.len() < 3 || n.len() > 4 || n.iter().any(|v| !v.is_finite()) {
        return None;
    }
    Some([n[0], n[1], n[2], n.get(3).copied().unwrap_or(0.0)])
}

/// Parts of VI-DINO that moved out of the core into a resource of the example server: (resource, the release that
/// moved it, other resources that do the same job). A server.cfg from before has no `ensure` for it, so the
/// part would go off after an update; [`add_moved`] adds the line once (main.rs, migrate_server_cfg).
pub const MOVED_TO_RESOURCES: &[(&str, &str, &[&str])] =
    &[("voice", "voice chat", &["pma-voice", "mumble-voip", "tokovoip", "toko-voip"])];

/// Inspect resource choices in the hosted config, including the same nested, relative `exec`
/// statements as the server. Like the top-level check, remember commented-out resource choices,
/// but don't follow a commented-out `exec`. Migration only reads regular files within this config
/// directory. If the choices can't be determined, leave both the config and migration marker alone.
fn moved_mentions(
    path: &Path, text: &str, root: &Path, depth: u32, limits: &mut (usize, usize),
    mentioned: &mut std::collections::HashSet<String>,
) -> io::Result<()> {
    let base = path.parent().unwrap_or(Path::new("."));
    for raw in text.lines() {
        let line = raw.trim();
        let commented = line.starts_with(['#', '/']);
        let words = cfgline::lines(line.trim_start_matches(['#', '/'])).next().map(|l| l.words).unwrap_or_default();
        let [command, name, ..] = words.as_slice() else { continue };
        match command.to_ascii_lowercase().as_str() {
            "ensure" | "start" | "stop" | "restart" => { mentioned.insert(name.to_ascii_lowercase()); }
            "exec" if !commented && depth < 8 => {
                let include = base.join(name);
                let real = include.canonicalize()?;
                if !real.starts_with(root) || !real.metadata()?.is_file() {
                    return Err(io::Error::other("exec points outside the hosted config directory or is not a file"));
                }
                if limits.0 == 0 { return Err(io::Error::other("too many hosted config includes")); }
                limits.0 -= 1;
                let mut child = String::new();
                std::fs::File::open(real)?.take(limits.1 as u64 + 1).read_to_string(&mut child)?;
                limits.1 = limits.1.checked_sub(child.len()).ok_or_else(|| io::Error::other("hosted config includes are too large"))?;
                // Resolve the next exec from the containing cfg's named path, just as ServerCfg does.
                moved_mentions(&include, &child, root, depth + 1, limits, mentioned)?;
            }
            _ => {}
        }
    }
    Ok(())
}

/// Add `ensure <name>` for each migrated resource not already mentioned; leave the original text
/// intact and return None when there is nothing to add. No included file is ever changed.
pub fn add_moved(path: &Path, text: &str, moved: &[(&str, &str, &[&str])]) -> io::Result<Option<String>> {
    let root = path.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new(".")).canonicalize()?;
    let mut names = std::collections::HashSet::new();
    moved_mentions(path, text, &root, 0, &mut (64, 1024 * 1024), &mut names)?;
    let mentioned = |name: &str| names.contains(&name.to_ascii_lowercase());
    let mut out = text.to_string();
    let mut added = false;
    for (name, what, others) in moved {
        if mentioned(name) || others.iter().any(|o| mentioned(o)) {
            continue;
        }
        if !out.is_empty() && !out.ends_with('\n') {
            out.push('\n');
        }
        out.push_str(&format!(
            "\n# Added by VI-DINO: {what} is the {name} resource now (docs/RESOURCES.md). Put a # before the next line\n\
             # to turn it off for every player.\nensure {name}\n"
        ));
        added = true;
    }
    Ok(added.then_some(out))
}

/// The resources in a folder: folders with an fxmanifest.lua (or __resource.lua), also inside
/// `[category]` folders, sorted by name.
pub fn available(root: &Path) -> Vec<String> {
    fn walk(dir: &Path, depth: u32, out: &mut Vec<String>) {
        let Ok(rd) = std::fs::read_dir(dir) else { return };
        for e in rd.flatten() {
            let p = e.path();
            if !p.is_dir() {
                continue;
            }
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with('[') && n.ends_with(']') {
                if depth < 4 {
                    walk(&p, depth + 1, out);
                }
            } else if p.join("fxmanifest.lua").is_file() || p.join("__resource.lua").is_file() {
                out.push(n);
            }
        }
    }
    let mut out = Vec::new();
    walk(root, 0, &mut out);
    out.sort_by_key(|s| s.to_lowercase());
    out.dedup();
    out
}

/// The `[category]` folders in there with a resource in them or in the ones inside them.
pub fn categories(root: &Path) -> Vec<String> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(root).into_iter().flatten().flatten() {
        let n = e.file_name().to_string_lossy().to_string();
        if n.starts_with('[') && n.ends_with(']') && !available(&e.path()).is_empty() {
            out.extend(categories(&e.path()));
            out.push(n);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_old_server_cfg_gets_the_parts_that_became_resources_once() {
        let migrate = |text| add_moved(Path::new("server.cfg"), text, MOVED_TO_RESOURCES).unwrap();
        let old = "sv_hostname \"Mine\"\nensure chat\nensure pvp";
        let new = migrate(old).unwrap();
        assert!(new.starts_with("sv_hostname \"Mine\"\nensure chat\nensure pvp\n\n# Added by VI-DINO"), "{new}");
        assert!(new.ends_with("ensure voice\n"), "{new}");
        assert_eq!(HostCfg::parse(&new, HostCfg::new("x")).ensure, vec!["chat", "pvp", "voice"]);
        // Once: it is there now.
        assert_eq!(migrate(&new), None);
        // Off on purpose, or another voice resource: left alone.
        assert_eq!(migrate("ensure chat\n#ensure voice\n"), None);
        assert_eq!(migrate("ensure chat\n# ensure voice\n"), None);
        assert_eq!(migrate("stop voice\n"), None);
        assert_eq!(migrate("restart voice\n"), None);
        assert_eq!(migrate("ensure pma-voice\n"), None);
        assert_eq!(migrate("ensure voice-extra\n").map(|t| t.ends_with("ensure voice\n")), Some(true));
    }

    #[test]
    fn round_trips_through_server_cfg() {
        let mut c = HostCfg::new("Alex's server");
        c.port = 7790;
        c.lan = true;
        c.max = 12;
        c.password = "hunter \"2\"".into();
        c.tick_hz = 30;
        c.range = 500;
        c.ensure = vec!["chat".into(), "hello".into()];
        c.convars = vec![("game_mode".into(), "freeroam race".into())];
        c.extra = vec!["setr voice_enableUi 0".into(), "add_ace group.admin command allow".into()];
        let text = c.to_cfg();
        assert!(text.contains("endpoint_add_udp \"0.0.0.0:7790\""), "{text}");
        assert!(text.contains("sv_maxclients 12"));
        assert!(text.contains("set vidino_tick_hz 30") && text.contains("set vidino_range 500"), "{text}");
        assert!(!HostCfg::new("x").to_cfg().contains("vidino_tick_hz"), "defaults are not written");
        assert_eq!(HostCfg::parse(&text, HostCfg::new("x")), c);
    }

    /// Comments after a value and JSON, as the server reads them (cfgline.rs).
    #[test]
    fn saving_changes_no_value() {
        let text = "sv_hostname \"Leonida #1\" # the name\r\nsv_maxclients 48 # places\r\nset sv_password abc#1 // friends\r\n\
                    set vidino_range 250 # metres\r\nendpoint_add_udp \"0.0.0.0:7790\" # all\r\nensure chat # first\r\n\
                    set jobs [\"police\", \"sheriff\"] # both\r\nset items {\r\n    \"cola #2\": 1,\r\n    \"bread\": 2\r\n}\r\n\
                    set colour #ff0000\r\nsetr volume 0.3 # default\r\nsetr shop [\r\n    1\r\n]\r\nadd_ace group.admin command allow # all\r\n";
        let c = HostCfg::parse(text, HostCfg::new("x"));
        assert_eq!((c.name.as_str(), c.max, c.password.as_str(), c.range), ("Leonida #1", 48, "abc#1", 250));
        assert_eq!((c.port, c.lan, c.ensure.as_slice()), (7790, true, ["chat".to_string()].as_slice()));
        let set = |k: &str, v: &str| (k.to_string(), v.to_string());
        assert_eq!(c.convars, [set("jobs", r#"["police", "sheriff"]"#), set("items", r#"{ "cola #2": 1, "bread": 2 }"#)]);
        assert_eq!(c.extra, ["set colour #ff0000", "setr volume 0.3 # default", "setr shop [\n    1\n]", "add_ace group.admin command allow # all"]);
        assert_eq!(HostCfg::parse(&c.to_cfg(), HostCfg::new("x")), c);

        // Without quotes, from a version that took them for the value.
        let old = HostCfg::parse("sv_hostname #1 in town\nset sv_password #1234\nsv_maxclients\nset vidino_spawn", HostCfg::new("x"));
        assert_eq!((old.name.as_str(), old.password.as_str(), old.max), ("#1 in town", "#1234", 32));
        assert_eq!(old.extra, ["sv_maxclients", "set vidino_spawn"], "nothing to read there");
        let saved = old.to_cfg();
        assert!(saved.contains("sv_hostname \"#1 in town\"\n") && saved.contains("set sv_password \"#1234\"\n"), "{saved}");

        // Whatever a value has in it.
        let mut c = HostCfg::new("x");
        let mut all = vec![String::new()];
        for _ in 0..4 {
            all = all.iter().flat_map(|v| ["a", " ", "\"", "'", "\\", "#", "//"].map(|p| format!("{v}{p}"))).collect();
            c.convars.extend(all.iter().map(|v| ("k".to_string(), v.clone())));
        }
        assert_eq!(HostCfg::parse(&c.to_cfg(), HostCfg::new("x")), c);
    }

    /// `ensure [category]`, and the `stop` that leaves something out of it, as the server reads them (resources.rs there).
    #[test]
    fn keeps_a_category_and_what_is_out_of_it() {
        let read = |text: &str| HostCfg::parse(text, HostCfg::new("x"));
        let mut c = read("ensure chat\nensure [jobs] # all\nstop taxi # not yet\nensure hello\nstop hello\nstop [law]\n");
        assert_eq!(c.ensure, ["chat", "[jobs]"]);
        assert_eq!(c.check(), Vec::<String>::new());
        let saved = c.to_cfg();
        assert!(saved.ends_with("\nensure chat\nensure [jobs]\nstop taxi\nstop hello\nstop [law]\n"), "{saved}");
        assert_eq!(read(&saved), c);
        c.ensure.push("taxi".into());
        assert!(!c.to_cfg().contains("stop taxi"));
        // Each where it was: one after it starts, whatever folder it is in.
        for list in ["ensure [jobs]\nstop [law]\nensure police\n", "ensure [jobs]\nensure police\nstop [law]\n"] {
            let mut c = read(list);
            assert!(c.to_cfg().ends_with(&format!("\n\n{list}")), "{}", c.to_cfg());
            c.ensure.retain(|r| r != "police");
            assert!(c.to_cfg().ends_with("\n\nensure [jobs]\nstop [law]\n"), "{}", c.to_cfg());
        }
        // With no category before it, there is nothing to leave out.
        let c = read("stop taxi\nensure taxi\nensure chat\nstop chat\nstop [jobs]\n");
        assert_eq!((c.ensure, c.stop), (vec!["taxi".to_string()], Vec::new()));
        assert_eq!(HostCfg { ensure: vec!["[two words]".into(), "[]".into()], ..HostCfg::new("x") }.check().len(), 2);
    }

    #[test]
    fn reads_a_hand_written_fivem_cfg() {
        let text = "endpoint_add_tcp \"127.0.0.1:30120\"\nendpoint_add_udp \"127.0.0.1:30120\"\nset sv_hostname \"Leonida RP\"\nsv_maxclients 48\nstart chat\nensure chat\nsets tags \"rp\"\n";
        let c = HostCfg::parse(text, HostCfg::new("x"));
        assert_eq!((c.name.as_str(), c.port, c.lan, c.max), ("Leonida RP", 30120, false, 48));
        assert_eq!(c.ensure, vec!["chat"]);
        assert_eq!(c.extra, vec!["sets tags \"rp\""]);
        assert_eq!(c.spawn, DEFAULT_SPAWN);
    }

    /// A server.cfg from before VI-DINO (docs/RENAME.md): read as it is, saved with the names of today.
    #[test]
    fn reads_a_cfg_from_before_vi_dino() {
        let text = "set vimp_spawn \"1,2,3\"\nset vimp_tick_hz 30\nset VIMP_range 250.4\nset vimp_time real\nset mine vimp_x\nsetr vimp_builtin_ui 0\n";
        let c = HostCfg::parse(text, HostCfg::new("x"));
        assert_eq!((c.spawn.as_str(), c.tick_hz, c.range), ("1,2,3", 30, 250));
        assert_eq!(c.convars, vec![("vidino_time".to_string(), "real".to_string()), ("mine".to_string(), "vimp_x".to_string())]);
        assert_eq!(c.extra, vec!["setr vimp_builtin_ui 0"], "a line it does not know is not touched");
        let saved = c.to_cfg();
        assert!(saved.contains("vidino_time") && saved.contains("vidino_tick_hz") && !saved.contains("vimp_time"), "{saved}");
    }

    #[test]
    fn bad_settings_are_named() {
        let mut c = HostCfg::new(" ");
        c.port = 0;
        c.max = 0;
        c.spawn = "1,2".into();
        c.ensure = vec!["two words".into()];
        c.tick_hz = 5;
        c.range = 5000;
        let bad = c.check().join("; ");
        for w in ["Server name", "Port", "Max players", "Spawn", "two words", "Tick rate", "Range"] {
            assert!(bad.contains(w), "{bad}");
        }
        assert!(HostCfg::new("ok").check().is_empty());
        assert_eq!(spawn("1, 2.5, -3"), Some([1.0, 2.5, -3.0, 0.0]));
    }

    #[test]
    fn finds_resources_in_categories() {
        let root = std::env::temp_dir().join(format!("vidino-hostcfg-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        for (p, f) in [("chat", "fxmanifest.lua"), ("[voice]/pma-voice", "fxmanifest.lua"), ("old", "__resource.lua"), ("notone", "readme.txt"), ("[a]/[b]/c", "fxmanifest.lua"), ("[a]/[d]/e", "readme.txt")] {
            std::fs::create_dir_all(root.join(p)).unwrap();
            std::fs::write(root.join(p).join(f), "").unwrap();
        }
        assert_eq!(available(&root), vec!["c", "chat", "old", "pma-voice"]);
        let mut all = categories(&root);
        all.sort();
        assert_eq!(all, ["[a]", "[b]", "[voice]"], "one with nothing to start is not one");
        let _ = std::fs::remove_dir_all(&root);
    }
}
