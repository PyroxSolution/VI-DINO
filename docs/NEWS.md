# News in the launcher

The launcher has a **News** tab: releases, events and maintenance, from the VI-DINO team. The tab counts what the
player has not read yet, and a **pinned** item also shows above the server list until it is read or closed. Players
can turn the news off in Settings > Updates (`news = off` in `config.ini`): the launcher then asks for nothing and
hides the tab.

## Where they come from

[`launcher/news.json`](../launcher/news.json) of this repository, on the `develop` branch, which the launcher reads from
`raw.githubusercontent.com`: a merge to `develop` publishes it in a few minutes. The launcher's tests read the file, so
one that is broken does not pass a pull request.

The launcher asks when it opens and every half hour; `vidino.exe` keeps what it got for 15 minutes, and Refresh on
the tab asks again. It downloads with Windows' own `curl.exe`: HTTPS only, 10 seconds and 256 KiB at most
(`cli/src/news.rs`). `news_url` in `config.ini` points it at another file, for a test (plain `http` only on
`127.0.0.1` or `localhost`).

## The file

```json
{
  "format": 1,
  "news": [
    {
      "id": "maintenance-2026-12-20",
      "date": "2026-12-15",
      "until": "2026-12-20",
      "kind": "maintenance",
      "pinned": true,
      "title": { "en": "Official servers down on Saturday", "es": "Servidores oficiales caídos el sábado" },
      "text": { "en": "From 10:00 to 12:00 UTC.\nYour progress is kept.", "es": "De 10:00 a 12:00 UTC.\nTu progreso se mantiene." },
      "link": "https://dinolauncher.lat/vi-dino/"
    }
  ]
}
```

| Field | | |
|---|---|---|
| `id` | required | 1 to 64 of `a-z`, `0-9`, `.`, `_`, `-`. Never reuse one: the launcher remembers read items by it. |
| `date` | required | `YYYY-MM-DD`, shown in the player's language. |
| `until` | optional | `YYYY-MM-DD`: from the day after, the item is not shown. |
| `kind` | optional | `info` (default), `release`, `event` or `maintenance`: its tag and colour. |
| `pinned` | optional | `true`: also above the server list until read or closed. Keep it for what everyone must see now. |
| `title` | required | One line, 120 characters at most. |
| `text` | optional | 1000 characters at most; `\n` starts a new line. |
| `link` | optional | "Read more": HTTPS on `dinolauncher.lat` or a subdomain, this repository on GitHub, or `discord.gg`. |

- **Newest first**, 20 items at most (the rest are not read).
- `title` and `text` are `{ "<language>": text }` with the launcher's language codes (`launcher/locales/`), or a
  plain string for English only. The launcher shows the player's language, else the same language from another
  country (`pt` for `pt-BR`), else English: always give `en`.
- **Plain text only.** No HTML, no Markdown, no pictures: the launcher shows the text as it is.

## What the launcher checks

`cli/src/news.rs` reads the file and drops, without a word, an item with a bad `id` or `date`, or with no title; an
unknown `kind` becomes `info`, control characters go, and texts are cut to their length. A `link` anywhere else
than the places above is dropped, and the page never gets an address: "Read more" sends the item's id
(`{ cmd: 'news_open', id }`), and `vidino.exe` opens the link it read and checked itself (`news::safe_link`), the same
way as the footer's links.
