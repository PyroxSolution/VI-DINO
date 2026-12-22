// Shows the page on this PC as a web host would, with the headers of public/_headers: node web/serve.mjs [port]
// Only this PC can see it (127.0.0.1). Nothing to install, and nothing is built: run web/build.mjs first.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.argv[2]) || 8138;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };

// The headers for every address (the "/*" part of the file). Read each time, so a new build shows at once.
function headers() {
  const out = {};
  let on = false;
  for (const line of readFileSync(join(PUBLIC, '_headers'), 'utf8').split(/\r?\n/)) {
    if (/^\S/.test(line)) on = line.trim() === '/*';
    else if (on && line.includes(':')) out[line.slice(0, line.indexOf(':')).trim()] = line.slice(line.indexOf(':') + 1).trim();
  }
  return out;
}

createServer((req, res) => {
  let file;
  try { file = normalize(join(PUBLIC, decodeURIComponent(new URL(req.url, 'http://x').pathname))); } catch { res.writeHead(400).end(); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  const found = file.startsWith(PUBLIC + sep) && existsSync(file);
  if (!found) file = join(PUBLIC, '404.html');
  res.writeHead(found ? 200 : 404, { ...headers(), 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(readFileSync(file));
}).listen(PORT, '127.0.0.1', () => console.log(`VI-DINO's web page: http://localhost:${PORT} (Ctrl+C to stop)`))
  .on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use: node web/serve.mjs <another port>` : e.message); process.exit(1); });
