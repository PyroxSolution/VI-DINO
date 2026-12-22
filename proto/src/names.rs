//! The names from before the project was called VI-DINO (docs/RENAME.md). Up to 0.3.7-beta.1 it was VI:MP, and its
//! settings, its script functions and what a server says about itself had `vimp` in them. Servers, players and scripts do not
//! change on the same day, so an old name means the same as the new one; this is where that is said.

use std::borrow::Cow;

/// How a convar of ours starts, and how it did.
const CONVAR: &str = "vidino_";
const OLD_CONVAR: &str = "vimp_";

fn swap<'a>(name: &'a str, from: &str, to: &str) -> Cow<'a, str> {
    match name.get(..from.len()) {
        Some(p) if p.eq_ignore_ascii_case(from) => Cow::Owned(format!("{to}{}", &name[from.len()..])),
        _ => Cow::Borrowed(name),
    }
}

/// A convar by the name it has now: `vimp_range`, in a server.cfg or a script from before, is `vidino_range`. Every
/// other name stays as it is.
pub fn convar(name: &str) -> Cow<'_, str> {
    swap(name, OLD_CONVAR, CONVAR)
}

/// The name a convar goes by on the wire (KIND_CONVAR): the old one. A game from before the change knows no other, and
/// one from after it reads both, so a server need not ask which one it has in front.
pub fn convar_on_the_wire(name: &str) -> Cow<'_, str> {
    swap(name, CONVAR, OLD_CONVAR)
}

/// The version in the "server" line of a server's /info.json: `VI-DINO 0.4.0`, or `VI:MP 0.3.6` from before.
pub fn server_version(said: &str) -> Option<&str> {
    ["VI-DINO ", "VI:MP "].iter().find_map(|p| said.strip_prefix(p))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_old_convar_is_the_same_convar() {
        assert_eq!(convar("vimp_range"), "vidino_range");
        assert_eq!(convar("VIMP_Range"), "vidino_Range");
        assert_eq!(convar("vidino_range"), "vidino_range");
        for other in ["sv_hostname", "vimp", "vimprange", "my_vimp_range", "", "vim", "é_vimp_"] {
            assert_eq!(convar(other), other);
            assert_eq!(convar_on_the_wire(other), other);
        }
        assert_eq!(convar_on_the_wire("vidino_pose_hz"), "vimp_pose_hz");
        assert_eq!(convar_on_the_wire("vimp_pose_hz"), "vimp_pose_hz");
        assert_eq!(convar(&convar_on_the_wire("vidino_pose_hz")), "vidino_pose_hz");
    }

    #[test]
    fn a_server_says_its_version_under_either_name() {
        assert_eq!(server_version("VI-DINO 0.4.0-beta.1"), Some("0.4.0-beta.1"));
        assert_eq!(server_version("VI:MP 0.3.6"), Some("0.3.6"));
        assert_eq!(server_version("FXServer-master SERVER v1.0.0.7290 win32"), None);
        assert_eq!(server_version("VI-DINO"), None);
    }
}
