# The web page

A page that presents VI-DINO, in English and Spanish, with the launcher's look ([docs/IDENTITY.md](../docs/IDENTITY.md)).
`public/` is the whole site: static files that any host can serve. It is not vimp.app, which is the
[VI-MP/web](https://github.com/VI-MP/web) repository.

## See it

Open `public/index.html` in your browser. If you changed something, build it first; and to see it as a web host serves
it, with its security headers, use the small server beside it (Node 22 or newer, nothing to install):

```
node web/build.mjs
node web/serve.mjs
```

## Change it

| What | Where |
|---|---|
| The texts | `texts/en.json` (the source) and `texts/es.json`. A new language is one more file, and its name in `NAMES` in `build.mjs` |
| The sections and their order | `page.mjs`, written once for every language |
| The links (download, Discord, guides) | `site.json` |
| The look, and what moves | `public/site.css`, `public/site.js` |
| The launcher's pictures | `node design/shots.mjs`: taken from the real page of the launcher, with sample servers |
| The picture a chat shows for a link | `node design/shots.mjs share` |
| The illustrations | `design/art` (see `export.cjs`) |
| The icon and the logo beside the name | `node design/art/icons.cjs` |

The name has a hyphen, where a browser may end a line: write it as it is, and the build keeps it whole.

Then `node web/build.mjs`. It stops, without writing anything, if a language misses a text, a text is not used, or the
page names a file that is not there. The version the page shows is the one of `cli/Cargo.toml`: build it again with each
release. The Download button goes to the latest stable release or, when the version is a beta, to that beta's own release.

Do not edit `public/index.html`, `public/es/`, `public/404.html`, `public/robots.txt`, `public/_headers` or
`public/sitemap.xml`: the build writes them.

## Publish it

1. Put the site's address in `site.json` (`"url": "https://example.com"`) and run `node web/build.mjs`. That adds what
   search engines and chats need: the canonical address, `sitemap.xml` and the picture of a shared link.
2. Upload everything in `public/`.
   - **Cloudflare Pages or Netlify:** the folder to publish is `web/public`, with no build command. They read
     `_headers`, which has the security policy and the caching.
   - **Your own server** (nginx, Caddy, Apache): serve the folder over https, with `404.html` as its error page, and send
     the headers of `_headers`.
   - **GitHub Pages:** it works too, also in a folder of another site; it does not send the headers.

The page asks nothing from any other site and has no cookies or statistics. It keeps one thing in the visitor's
browser, the language they picked, and what "Your PC" says is worked out there and sent nowhere.
