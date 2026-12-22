//! The commands of a server.cfg, read as FXServer's console reads them. The server takes its settings from there, and the
//! launcher's Host server screen edits the same file.

/// A command of the file. A blank line, or one with only a comment, is none.
#[derive(Debug, Clone, PartialEq)]
pub struct Line<'a> {
    /// The command and its arguments.
    pub words: Vec<String>,
    /// As it is written, without the comment after it.
    pub code: &'a str,
    /// As it is written, with that comment.
    pub text: &'a str,
}

/// The commands of a server.cfg, in order. Each is one line, but a JSON value may take several.
pub fn lines(mut src: &str) -> impl Iterator<Item = Line<'_>> {
    std::iter::from_fn(move || loop {
        if src.is_empty() {
            return None;
        }
        let (line, rest) = first(src);
        src = rest;
        if !line.words.is_empty() {
            return Some(line);
        }
    })
}

/// `value` as it goes in a line, for `lines` to read it back: JSON as it is, the rest in double quotes.
pub fn quoted(value: &str) -> String {
    if json_end(value) == Some(value.len()) {
        return value.to_string();
    }
    format!("\"{}\"", value.replace(['\r', '\n'], " ").replace('"', "\\\""))
}

/// The first line of `src`, and what comes after it.
///
/// - A comment is a `#` or a `//` where a word starts: after a space, or right after a closing quote. Inside quotes, or
///   inside a word, it is text: `https://example.com/#news` is whole.
/// - Double quotes make one word of several. `\"` is a quote inside them, except the last one of the line: a folder of
///   Windows can end in a backslash.
/// - An object or an array of JSON is one word, with the quotes and spaces it has.
/// - Single quotes around a whole word do what double ones do. That is ours: for FXServer they are text, and so are
///   the others here (`it's`).
fn first(src: &str) -> (Line<'_>, &str) {
    let b = src.as_bytes();
    // Where the line that `from` is in ends: its text, without the spaces after it, and the line itself.
    let ends = |from: usize| {
        let eol = src[from..].find('\n').map_or(src.len(), |n| from + n);
        (from + src[from..eol].trim_end().len(), eol)
    };
    let (mut end, mut eol) = ends(0);
    let mut words = Vec::new();
    let mut word: Option<String> = None;
    let mut starts = true; // whether a word, and so a comment, can start here
    let mut i = 0;
    while i < end {
        let rest = &src[i..end];
        let Some(c) = rest.chars().next() else { break };
        if starts && (c == '#' || rest.starts_with("//")) {
            break;
        }
        if c.is_whitespace() {
            words.extend(word.take());
            starts = true;
            i += c.len_utf8();
        } else if c == '"' {
            let w = word.get_or_insert_with(String::new);
            i += 1;
            while i < end && b[i] != b'"' {
                let quote = b[i] == b'\\' && src[i + 1..end].starts_with('"') && src[i + 2..end].contains('"');
                let c = if quote { '"' } else { src[i..].chars().next().unwrap_or_default() };
                w.push(c);
                i += if quote { 2 } else { c.len_utf8() };
            }
            i = (i + 1).min(end);
            starts = true;
        } else if let Some(n) = word.is_none().then(|| single_quoted(rest)).flatten() {
            word = Some(rest[1..n - 1].to_string());
            i += n;
        } else if let Some(n) = word.is_none().then(|| json_end(&src[i..])).flatten() {
            word = Some(src[i..i + n].to_string());
            i += n;
            starts = true;
            (end, eol) = ends(i);
        } else {
            word.get_or_insert_with(String::new).push(c);
            starts = false;
            i += c.len_utf8();
        }
    }
    words.extend(word);
    let line = Line { words, code: src[..i.min(end)].trim(), text: src[..end].trim() };
    (line, src.get(eol + 1..).unwrap_or(""))
}

/// The length of the word in single quotes that `s` starts with: up to a quote with a space, or nothing, after it.
fn single_quoted(s: &str) -> Option<usize> {
    let inside = s.strip_prefix('\'')?;
    let closes = |(n, _): &(usize, &str)| !inside[n + 1..].starts_with(|c: char| !c.is_whitespace());
    inside.match_indices('\'').find(closes).map(|(n, _)| n + 2)
}

/// Where the object or the array of JSON that `s` starts with ends. None: `s` does not start with one.
fn json_end(s: &str) -> Option<usize> {
    fn blank(b: &[u8], mut i: usize) -> usize {
        while matches!(b.get(i), Some(b' ' | b'\t' | b'\r' | b'\n')) {
            i += 1;
        }
        i
    }
    fn string(b: &[u8], mut i: usize) -> Option<usize> {
        if b.get(i) != Some(&b'"') {
            return None;
        }
        i += 1;
        loop {
            match *b.get(i)? {
                b'"' => return Some(i + 1),
                b'\\' => i += 2,
                c if c < 0x20 => return None,
                _ => i += 1,
            }
        }
    }
    fn list(b: &[u8], mut i: usize, depth: u32) -> Option<usize> {
        let (keys, close) = match *b.get(i)? {
            b'{' => (true, b'}'),
            b'[' => (false, b']'),
            _ => return None,
        };
        i = blank(b, i + 1);
        if b.get(i) == Some(&close) {
            return Some(i + 1);
        }
        loop {
            if keys {
                i = blank(b, string(b, i)?);
                if b.get(i) != Some(&b':') {
                    return None;
                }
                i = blank(b, i + 1);
            }
            i = blank(b, value(b, i, depth)?);
            match *b.get(i)? {
                b',' => i = blank(b, i + 1),
                c if c == close => return Some(i + 1),
                _ => return None,
            }
        }
    }
    fn value(b: &[u8], i: usize, depth: u32) -> Option<usize> {
        match *b.get(i)? {
            b'"' => string(b, i),
            b'{' | b'[' => list(b, i, depth.checked_sub(1)?),
            _ => {
                let n = b[i..].iter().take_while(|c| c.is_ascii_alphanumeric() || b"+-.".contains(c)).count();
                let word = std::str::from_utf8(&b[i..i + n]).ok()?;
                let number = word.starts_with(|c: char| c == '-' || c.is_ascii_digit()) && word.parse::<f64>().is_ok();
                (number || ["true", "false", "null"].contains(&word)).then_some(i + n)
            }
        }
    }
    list(s.as_bytes(), 0, 64)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(line: &str) -> Vec<String> {
        lines(line).next().map(|l| l.words).unwrap_or_default()
    }

    /// FXServer's own reading of these (Tokenize in code/client/citicore/console/Console.cpp), but for `said`.
    #[test]
    fn a_comment_after_a_value_as_in_fxserver() {
        for (line, wanted) in [
            ("set a b # note", vec!["set", "a", "b"]),
            ("set a b\t# note", vec!["set", "a", "b"]),
            ("set a b#c", vec!["set", "a", "b#c"]),
            ("set a \"b\"#c", vec!["set", "a", "b"]),
            ("set a \"b\" #c", vec!["set", "a", "b"]),
            ("set a \"b # c\" # d", vec!["set", "a", "b # c"]),
            ("set a \"b // c\" // d", vec!["set", "a", "b // c"]),
            ("set url https://example.com/x#frag // note", vec!["set", "url", "https://example.com/x#frag"]),
            ("set url \"https://example.com\" // note", vec!["set", "url", "https://example.com"]),
            ("set url https://example.com # note", vec!["set", "url", "https://example.com"]),
            ("set a it's # note", vec!["set", "a", "it's"]),
            ("set a \"b\\\"c # d\" # e", vec!["set", "a", "b\"c # d"]),
            ("set a \"a\\\\b\\n\" # e", vec!["set", "a", "a\\\\b\\n"]),
            ("set a //b", vec!["set", "a"]),
            ("set a b //c", vec!["set", "a", "b"]),
            ("set a \"\" # none", vec!["set", "a", ""]),
            ("set a \"unclosed # x", vec!["set", "a", "unclosed # x"]),
            ("  # whole line", vec![]),
            ("// whole line", vec![]),
            ("add_ace group.admin command allow # all", vec!["add_ace", "group.admin", "command", "allow"]),
            ("ensure [qb] # all of them", vec!["ensure", "[qb]"]),
        ] {
            assert_eq!(words(line), wanted, "{line}");
        }
    }

    #[test]
    fn what_vi_dino_already_read_stays() {
        for (line, wanted) in [
            (r#"set sv_hostname "My VI-DINO server""#, vec!["set", "sv_hostname", "My VI-DINO server"]),
            ("setr voice_useNativeAudio false", vec!["setr", "voice_useNativeAudio", "false"]),
            // Single quotes around a word, also with a # inside.
            ("set sv_hostname 'Server #1, it's ours' # note", vec!["set", "sv_hostname", "Server #1, it's ours"]),
            ("set a ''", vec!["set", "a", ""]),
            // A folder of Windows that ends in a backslash, as the launcher writes it.
            (r#"set vidino_resources "D:\my server\resources\""#, vec!["set", "vidino_resources", r"D:\my server\resources\"]),
            (r#"set vidino_resources "D:\my server\resources\" # there"#, vec!["set", "vidino_resources", r"D:\my server\resources\"]),
            ("set a b\"c d\"e", vec!["set", "a", "bc de"]),
            ("set motd Hola a todos, ¿qué tal? # saludo", vec!["set", "motd", "Hola", "a", "todos,", "¿qué", "tal?"]),
        ] {
            assert_eq!(words(line), wanted, "{line}");
        }
        // For FXServer these single quotes are text, and here too when they do not go around a word.
        for (line, last) in [("set a 'b'#c", "'b'#c"), ("set a 'tis # note", "'tis"), ("set a b'c", "b'c"), ("set a '", "'")] {
            assert_eq!(words(line), ["set", "a", last], "{line}");
        }
    }

    #[test]
    fn a_json_value_is_one_word() {
        for (line, value) in [
            (r##"setr c { "color": "#fff", "x": [1, -2.5e3, true, null] } # note"##, r##"{ "color": "#fff", "x": [1, -2.5e3, true, null] }"##),
            (r##"set c [["cola", 1, 1]]# note"##, r##"[["cola", 1, 1]]"##),
            (r#"set c [] // none"#, "[]"),
            (r#"set c {"a \" b": "c\\"} // note"#, r#"{"a \" b": "c\\"}"#),
        ] {
            assert_eq!(words(line)[2..], [value], "{line}");
        }
        // What is not JSON is words, as it was.
        assert_eq!(words("set c [abc x] # note"), ["set", "c", "[abc", "x]"]);
        assert_eq!(words("set c {\"a\" 1} # note"), ["set", "c", "{a", "1}"]);
        assert_eq!(words(&format!("set c {} # note", "[".repeat(5000))), ["set", "c", &"[".repeat(5000)]);

        let src = "set c [\r\n    [\"cola\", 1, 1], \r\n    [\"money #2\", 1, 50]\r\n] # note\r\n\r\n# x\r\nensure chat\r\nset d [\nensure voice";
        let all: Vec<Line> = lines(src).collect();
        assert_eq!(all.len(), 4, "{all:?}");
        assert_eq!(all[0].words[2], "[\r\n    [\"cola\", 1, 1], \r\n    [\"money #2\", 1, 50]\r\n]");
        assert!(all[0].code.ends_with(']') && all[0].text.ends_with("# note"));
        assert_eq!((all[1].code, all[2].code, all[3].code), ("ensure chat", "set d [", "ensure voice"));
    }

    #[test]
    fn a_value_is_read_back_as_it_was() {
        for value in [
            "", "plain", " two  words ", "#1234", "a # b // c", "'single'", "¿Qué? ñ", r#"hunter "2""#, "\"",
            // A backslash before a quote, before the end, and both.
            r#"a\"b"#, r"D:\my server\", r#"a"b\"#, r#"a\""#,
            r##"{ "a": "#1", "b": [1, true] }"##, "[1,\n 2]", "[]", "[qb]", r#"{"a": 1} and more"#,
        ] {
            let line = format!("set a {}", quoted(value));
            assert_eq!(words(&line), ["set", "a", value], "{line}");
        }
        assert_eq!(quoted("two\nlines"), "\"two lines\"");
        // Whatever is in it: all the values of up to five of these.
        let mut all = vec![String::new()];
        for _ in 0..5 {
            let longer = |v: &String| ["a", " ", "\"", "'", "\\", "#", "//", "[", "]", "{", "}"].map(|p| format!("{v}{p}"));
            all = all.iter().flat_map(longer).collect();
            for value in &all {
                assert_eq!(words(&format!("set a {}", quoted(value))), ["set", "a", value]);
            }
        }
    }

    #[test]
    fn lines_with_and_without_their_comment() {
        let src = "# first\r\n\r\n  ensure chat # the chat\r\nset a \"b # c\"\n#ensure voice\nset x\tñ // é\nset u \"open  \r\nlast";
        let all: Vec<Line> = lines(src).collect();
        let code: Vec<&str> = all.iter().map(|l| l.code).collect();
        assert_eq!(code, ["ensure chat", "set a \"b # c\"", "set x\tñ", "set u \"open", "last"]);
        assert_eq!((all[0].text, all[2].text), ("ensure chat # the chat", "set x\tñ // é"));
        assert_eq!(all[3].words, ["set", "u", "open"]);
        assert_eq!(lines("").count() + lines("\n\r\n   \n").count(), 0);
    }
}
