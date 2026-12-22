//! `vimp.exe` and `vimp-server.exe`: the names VI-DINO's programs had while the project was called VI:MP (up to
//! 0.3.7-beta.1; docs/RENAME.md). A launcher from then updates itself and opens `vimp.exe` next, a shortcut or a `vimp://`
//! link still names it, and a server's own start script may call `vimp-server.exe`: a release brings this small
//! program under both names, so all of them reach the program of today.
//!
//! It starts the program its own file name stands for, beside it, with the same arguments, and with the environment's
//! `VIMP_*` also said as `VIDINO_*`. With only a window to open (no arguments, or a link) it does not stay. A command
//! runs in the same console: it waits, and ends with the command's exit code.

#[cfg(windows)]
fn main() {
    std::process::exit(old_name::run());
}

#[cfg(not(windows))]
fn main() {
    eprintln!("vimp is for Windows only: run vidino");
    std::process::exit(1);
}

#[cfg(windows)]
mod old_name {
    use std::ffi::{c_void, OsString};
    use std::os::windows::io::AsRawHandle;
    use std::os::windows::process::CommandExt;
    use std::path::{Path, PathBuf};
    use std::process::{Child, Command, Stdio};

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: i32 = 9;
    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x2000;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetConsoleProcessList(list: *mut u32, count: u32) -> u32;
        fn FreeConsole() -> i32;
        fn SetConsoleCtrlHandler(handler: Option<unsafe extern "system" fn(u32) -> i32>, add: i32) -> i32;
        fn CreateJobObjectW(attributes: *const c_void, name: *const u16) -> *mut c_void;
        fn SetInformationJobObject(job: *mut c_void, class: i32, info: *const c_void, len: u32) -> i32;
        fn AssignProcessToJobObject(job: *mut c_void, process: *mut c_void) -> i32;
    }

    /// The program of today that a file of ours with an old name stands for: `vimp-server.exe` is `vidino-server.exe`,
    /// and anything else is the launcher, `vidino.exe`.
    pub fn stands_for(me: &Path) -> PathBuf {
        let name = me.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        me.with_file_name(if name.starts_with("vimp-server") { "vidino-server.exe" } else { "vidino.exe" })
    }

    /// The environment's old names under the new ones, where the new one is not set.
    pub fn renamed(vars: impl Iterator<Item = (OsString, OsString)>) -> Vec<(String, OsString)> {
        let all: Vec<(String, OsString)> = vars.filter_map(|(k, v)| Some((k.into_string().ok()?, v))).collect();
        all.iter()
            .filter_map(|(k, v)| Some((format!("VIDINO_{}", k.strip_prefix("VIMP_")?), v.clone())))
            .filter(|(k, _)| !all.iter().any(|(had, _)| had == k))
            .collect()
    }

    /// Whether there is only a window to open: no arguments, or a link (`vimp://connect/...`).
    pub fn only_a_window(args: &[OsString]) -> bool {
        match args {
            [] => true,
            [one] => one.to_str().is_some_and(|a| {
                let a = a.to_ascii_lowercase();
                a.starts_with("vimp:") || a.starts_with("vidino:")
            }),
            _ => false,
        }
    }

    /// Ctrl+C and the console's close button reach every program in it: the one that runs the command decides, and this
    /// one stays to give its exit code.
    unsafe extern "system" fn leave_it_to_the_command(_: u32) -> i32 {
        1
    }

    /// The server ends with this program, however this one ends: what starts a server by its old name also stops it so.
    fn tie(child: &Child) {
        // JOBOBJECT_EXTENDED_LIMIT_INFORMATION: 144 bytes on 64-bit Windows, all zero but LimitFlags (at 16).
        #[repr(C, align(8))]
        struct Limits([u8; 144]);
        let mut limits = Limits([0; 144]);
        limits.0[16..20].copy_from_slice(&JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE.to_le_bytes());
        // The job's handle is never closed: Windows closes it when this program ends, and the job with it.
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if !job.is_null()
                && SetInformationJobObject(job, JOB_OBJECT_EXTENDED_LIMIT_INFORMATION, limits.0.as_ptr() as *const c_void, 144) != 0
            {
                AssignProcessToJobObject(job, child.as_raw_handle() as *mut c_void);
            }
        }
    }

    pub fn run() -> i32 {
        let me = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("vimp.exe"));
        let program = stands_for(&me);
        let server = program.ends_with("vidino-server.exe");
        let args: Vec<OsString> = std::env::args_os().skip(1).collect();
        let window = !server && only_a_window(&args);
        let mut c = Command::new(&program);
        c.args(&args).envs(renamed(std::env::vars_os()));
        if window {
            // Opened from Explorer, the console is this program's own: it goes, as the launcher does with its own.
            let mut list = [0u32; 2];
            if unsafe { GetConsoleProcessList(list.as_mut_ptr(), 2) } == 1 {
                unsafe { FreeConsole() };
            }
            c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).creation_flags(CREATE_NO_WINDOW);
        } else {
            unsafe { SetConsoleCtrlHandler(Some(leave_it_to_the_command), 1) };
        }
        match c.spawn() {
            Ok(_) if window => 0,
            Ok(mut child) => {
                if server {
                    tie(&child);
                }
                child.wait().ok().and_then(|s| s.code()).unwrap_or(1)
            }
            Err(e) => {
                eprintln!("vimp: cannot start {}: {e}. This program is VI-DINO now: its files must be in one folder.", program.display());
                1
            }
        }
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::old_name::*;
    use std::ffi::OsString;
    use std::path::Path;

    #[test]
    fn each_old_name_has_its_program() {
        assert_eq!(stands_for(Path::new(r"C:\Games\VI-DINO\vimp.exe")), Path::new(r"C:\Games\VI-DINO\vidino.exe"));
        assert_eq!(stands_for(Path::new(r"C:\Games\VI-DINO\server\VIMP-Server.exe")), Path::new(r"C:\Games\VI-DINO\server\vidino-server.exe"));
        // Never itself, whatever it was renamed to: it would start itself for ever.
        assert_eq!(stands_for(Path::new(r"C:\x\vimp (1).exe")), Path::new(r"C:\x\vidino.exe"));
    }

    #[test]
    fn the_environment_says_both() {
        let v = |k: &str, x: &str| (OsString::from(k), OsString::from(x));
        let got = renamed(vec![v("VIMP_WAIT_PID", "42"), v("VIMP_CONFIG", "old"), v("VIDINO_CONFIG", "new"), v("PATH", "p")].into_iter());
        assert_eq!(got, vec![("VIDINO_WAIT_PID".to_string(), OsString::from("42"))]);
    }

    #[test]
    fn a_window_or_a_command() {
        let a = |s: &[&str]| s.iter().map(OsString::from).collect::<Vec<_>>();
        assert!(only_a_window(&a(&[])) && only_a_window(&a(&["vimp://connect/1.2.3.4:7788"])) && only_a_window(&a(&["VIDINO://connect/x"])));
        assert!(!only_a_window(&a(&["play"])) && !only_a_window(&a(&["connect", "1.2.3.4:7788"])) && !only_a_window(&a(&["vimp.example.org"])));
    }
}
