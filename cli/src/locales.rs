//! The launcher's languages: launcher/locales/*.json, put into vidino.exe by cli/build.rs (every file in that
//! folder, so a new language needs no Rust). en.json is the source; the page (launcher/app.js, t()) shows a
//! text in English when a language does not have it yet. How to add or fix one: docs/TRANSLATING.md.

/// (served path, bytes): "launcher/locales/es.json", ...
pub static FILES: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/locales.rs"));

/// The codes there is a file for ("en", "es", "pt-BR"...).
pub fn codes() -> impl Iterator<Item = &'static str> {
    FILES.iter().filter_map(|(p, _)| p.strip_prefix("launcher/locales/")?.strip_suffix(".json")).filter(|c| *c != "languages")
}

/// config.ini's `language`: one of the codes above (empty: Windows' own, no key).
pub fn check(v: &str) -> Result<String, String> {
    codes().find(|c| c.eq_ignore_ascii_case(v)).map(str::to_string).ok_or_else(|| {
        format!("language: {v} is not one of {}", codes().collect::<Vec<_>>().join(", "))
    })
}

pub fn launch_language(window: Option<String>, config: Option<String>) -> String {
    [window, config].into_iter().flatten().find_map(|s| check(&s).ok()).unwrap_or_default()
}

/// The texts of one language, for the tests that hold them against the sources.
#[cfg(test)]
pub(crate) fn texts(code: &str) -> Vec<(String, String)> {
    use crate::update::Json;
    let (_, b) = FILES.iter().find(|(p, _)| *p == format!("launcher/locales/{code}.json")).unwrap();
    let Some(Json::Obj(all)) = Json::parse(std::str::from_utf8(b).unwrap()) else { panic!("{code}.json is not a JSON object") };
    all.into_iter().filter_map(|(k, v)| if let Json::Str(v) = v { Some((k, v)) } else { None }).collect()
}

/// A Rust source as its string literals say it: a line that goes on in the next one joined, `\"` and `\\` as they
/// are printed.
#[cfg(test)]
pub(crate) fn rust_texts(source: &str) -> String {
    let source = source.replace("\r\n", "\n");
    let mut out = String::with_capacity(source.len());
    let mut rest = source.as_str();
    while let Some(at) = rest.find('\\') {
        out.push_str(&rest[..at]);
        let after = &rest[at + 1..];
        rest = match after.chars().next() {
            Some('\n') => after.trim_start(),
            Some(c @ ('"' | '\\')) => {
                out.push(c);
                &after[1..]
            }
            _ => {
                out.push('\\');
                after
            }
        };
    }
    out.push_str(rest);
    out
}

/// Whether `source` (`rust_texts`) has the text of `template`: what is between its {placeholders}, in order, each of them
/// a `{...}` of `format!`'s there.
#[cfg(test)]
pub(crate) fn is_said(source: &str, template: &str) -> bool {
    let mut parts = Vec::new();
    let mut rest = template;
    while let Some((before, after)) = rest.split_once('{') {
        parts.push(before);
        rest = after.split_once('}').expect("a placeholder ends").1;
    }
    parts.push(rest);
    // From each place its first words are: the quote it opens with, so that "x not found" is not the end of another line.
    let first = format!("\"{}", parts[0]);
    let follows = |mut at: &str| {
        for part in &parts[1..] {
            let Some(after) = at.strip_prefix('{').and_then(|a| a.split_once('}')).map(|(_, a)| a) else { return false };
            let Some(next) = after.strip_prefix(part) else { return false };
            at = next;
        }
        at.starts_with('"')
    };
    source.match_indices(&first).any(|(i, _)| follows(&source[i + first.len()..]))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The page finds an error by its English text (launcher/app.js, errorText), so `err.` in en.json must say what the
    /// sources say, and each placeholder only once.
    #[test]
    fn the_errors_in_en_json_are_the_ones_in_the_sources() {
        let sources: Vec<String> = [
            include_str!("audio.rs"),
            include_str!("client_digest.rs"),
            include_str!("gamelink.rs"),
            include_str!("hostcfg.rs"),
            include_str!("hub.rs"),
            include_str!("main.rs"),
            include_str!("masterlist.rs"),
            include_str!("modguard.rs"),
            include_str!("rescache.rs"),
            include_str!("runtime.rs"),
            include_str!("streamcache.rs"),
            include_str!("update.rs"),
            include_str!("window.rs"),
        ]
        .into_iter()
        .map(rust_texts)
        .collect();
        let mut seen = 0;
        for (key, text) in texts("en").iter().filter(|(k, _)| k.starts_with("err.")) {
            assert!(sources.iter().any(|s| is_said(s, text)), "{key}: no source says \"{text}\"");
            let mut names: Vec<&str> = text.split('{').skip(1).filter_map(|p| p.split('}').next()).collect();
            names.sort_unstable();
            assert!(names.windows(2).all(|w| w[0] != w[1]), "{key} has a placeholder twice");
            seen += 1;
        }
        assert!(seen > 50, "{seen}");
        let two = rust_texts("format!(\"{a} is \\\"b\\\", \\\r\n     and {}: gone\")");
        assert!(is_said(&two, "{x} is \"b\", and {y}: gone"));
        assert!(!is_said(&two, "{x} is \"b\", and {y}") && !is_said(&two, "is \"b\", and {y}: gone"));
    }

    #[test]
    fn language_passed_to_the_game() {
        assert_eq!(launch_language(Some("pt-br".into()), Some("en".into())), "pt-BR");
        assert_eq!(launch_language(None, Some("fr".into())), "fr");
        assert_eq!(launch_language(Some("invalid".into()), None), "");
        assert_eq!(launch_language(None, None), "");
    }
    use crate::update::Json;

    fn json(code: &str) -> Vec<(String, Json)> {
        let (_, b) = FILES.iter().find(|(p, _)| *p == format!("launcher/locales/{code}.json")).unwrap();
        match Json::parse(std::str::from_utf8(b).unwrap().trim_start_matches('\u{feff}')) {
            Some(Json::Obj(o)) => o,
            _ => panic!("{code}.json is not a JSON object"),
        }
    }

    /// The {placeholders} and <tags> of a text, in order of appearance, sorted.
    fn marks(s: &str) -> Vec<String> {
        let mut out = Vec::new();
        let b = s.as_bytes();
        let mut i = 0;
        while i < b.len() {
            let close = match b[i] {
                b'{' => b'}',
                b'<' => b'>',
                _ => {
                    i += 1;
                    continue;
                }
            };
            match s[i + 1..].find(close as char) {
                Some(n) if s[i + 1..i + 1 + n].trim_start_matches('/').chars().all(|c| c.is_ascii_alphanumeric() || c == '_') && n > 0 => {
                    out.push(s[i..i + 2 + n].to_string());
                    i += n + 2;
                }
                _ => i += 1,
            }
        }
        out.sort();
        out
    }

    fn plural_base(k: &str) -> &str {
        ["zero", "one", "two", "few", "many", "other"].iter().find_map(|f| k.strip_suffix(&format!(".{f}")[..])).unwrap_or(k)
    }

    #[test]
    fn languages_json_lists_every_file() {
        let (_, b) = FILES.iter().find(|(p, _)| *p == "launcher/locales/languages.json").expect("languages.json");
        let Some(Json::Arr(list)) = Json::parse(std::str::from_utf8(b).unwrap()) else { panic!("languages.json is not a list") };
        let listed: Vec<String> = list.iter().map(|l| l.str("code").expect("code").to_string()).collect();
        assert!(list.iter().all(|l| l.str("name").is_some_and(|n| !n.is_empty())), "every language needs its own name");
        for c in codes() {
            assert!(listed.iter().any(|l| l == c), "{c}.json is not in languages.json");
        }
        for l in &listed {
            assert!(codes().any(|c| c == l), "languages.json lists {l}, but there is no {l}.json");
        }
    }

    #[test]
    fn translations_match_english() {
        let en = json("en");
        let get = |k: &str| en.iter().find(|(x, _)| x == k).map(|(_, v)| v);
        for code in codes().filter(|c| *c != "en") {
            for (k, v) in json(code) {
                if k.starts_with('_') {
                    continue;
                }
                let base = plural_base(&k);
                let Some(Json::Str(src)) = get(&k).or_else(|| (base != k).then(|| get(&format!("{base}.other"))).flatten()) else {
                    panic!("{code}.json: \"{k}\" is not in en.json (renamed or removed?)");
                };
                let Json::Str(v) = v else { panic!("{code}.json: \"{k}\" is not text") };
                assert!(!v.trim().is_empty(), "{code}.json: \"{k}\" is empty");
                // A singular may leave out {n} ("one server" rather than "1 server").
                let singular = ["zero", "one", "two"].iter().any(|f| k.ends_with(&format!(".{f}")[..]));
                let keep = |m: Vec<String>| m.into_iter().filter(|x| !(singular && x == "{n}")).collect::<Vec<_>>();
                assert_eq!(keep(marks(&v)), keep(marks(src)), "{code}.json: \"{k}\" must keep the same {{placeholders}} and <tags> as English");
            }
        }
    }

    #[test]
    fn checks_the_setting() {
        assert_eq!(check("es").as_deref(), Ok("es"));
        assert_eq!(check("pt-br").as_deref(), Ok("pt-BR"));
        assert!(check("xx").is_err());
        assert!(marks("a {n} <b>x</b> {}").len() == 3);
    }
}
