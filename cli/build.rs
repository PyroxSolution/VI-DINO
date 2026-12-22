// The Windows resources of vidino.exe, and of vimp.exe (src/bin/vimp.rs): icon (cli/vidino.ico, resource 1: also the
// window's and the taskbar's, see cli/src/window.rs), application manifest (asInvoker) and VERSIONINFO. See
// packaging/winres.rs.
include!("../packaging/winres.rs");

fn main() {
    locales();
    winres::embed(winres::Exe {
        file: "vidino.exe",
        description: "VI-DINO launcher (server list, host, updates)",
        icon: Some("vidino.ico"),
        gui: true,
    });
    winres::embed(winres::Exe {
        file: "vimp.exe",
        description: "Starts VI-DINO under the name it had before",
        icon: Some("vidino.ico"),
        gui: false,
    });
}

// The launcher's languages (launcher/locales/*.json, docs/TRANSLATING.md): every file in that folder goes into
// vidino.exe, so a new language is one JSON file (and a line in languages.json), no Rust. cli/src/locales.rs
// includes the list this writes.
fn locales() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../launcher/locales");
    println!("cargo:rerun-if-changed={}", dir.display());
    let mut files: Vec<_> = std::fs::read_dir(&dir)
        .map(|d| d.filter_map(Result::ok).map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "json")).collect())
        .unwrap_or_default();
    files.sort();
    let mut out = String::from("&[\n");
    for f in &files {
        let name = f.file_name().unwrap().to_string_lossy();
        out += &format!("    ({:?}, include_bytes!({:?}) as &[u8]),\n", format!("launcher/locales/{name}"), f.display().to_string());
    }
    out += "]\n";
    std::fs::write(std::path::Path::new(&std::env::var("OUT_DIR").unwrap()).join("locales.rs"), out).unwrap();
}
