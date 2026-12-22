// The address of this repository on GitHub, in one command.
//
//   node tools/repository.mjs               says which one VI-DINO asks for its updates, and which files name it
//   node tools/repository.mjs OWNER/NAME    writes another one in all of them: the code, the docs, the packages, the page
//
// The code reads it from REPO in cli/src/update.rs and REPOS in server/src/integrity.rs; the rest are links. Two things
// it leaves alone: the notes of versions that are out (docs/releases), and VI:MP's own addresses (docs/RENAME.md).
//
// If versions are out that ask the old address, add it in cli/src/update.rs as one more trusted name (docs/UPDATES.md).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const now = /^pub const REPO: &str = "([\w.-]+\/[\w.-]+)";/m.exec(readFileSync(join(ROOT, 'cli/src/update.rs'), 'utf8'))?.[1];
if (!now) throw new Error('cli/src/update.rs has no REPO');

const names = new RegExp(`(?<![\\w.-])${now.replace(/[.]/g, '\\.')}(?![\\w-])`, 'g');
const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0')
  .filter((f) => f && !f.startsWith('docs/releases/') && !f.startsWith('server-data'))
  .flatMap((f) => {
    const bytes = readFileSync(join(ROOT, f));
    if (bytes.includes(0)) return []; // not text
    const text = bytes.toString('utf8');
    const times = text.match(names)?.length || 0;
    return times ? [{ f, text, times }] : [];
  });

const to = process.argv[2];
if (!to) {
  console.log(`${now}, in ${files.length} files:`);
  for (const { f, times } of files) console.log(`  ${f} (${times})`);
} else if (!/^[\w-]+\/[\w.-]+$/.test(to) || /^VI-MP\/VI-MP$/i.test(to)) {
  console.error(`"${to}" is not OWNER/NAME of a repository of VI-DINO's own`);
  process.exitCode = 1;
} else {
  for (const { f, text } of files) writeFileSync(join(ROOT, f), text.replace(names, to));
  console.log(`${now} is ${to} now, in ${files.length} files.\nRun the tests, and node web/build.mjs.`);
}
