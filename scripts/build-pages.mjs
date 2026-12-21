import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Publish the root site, leaving the mirror, local server and local tools untouched.
const source = fileURLToPath(new URL('../', import.meta.url));
const out = join(source, '_pages');
const base = (process.env.PAGES_URL || 'https://cianmanrun.github.io/solc').replace(/\/+$/, '');
mkdirSync(out, { recursive: true });
for (const file of ['assets', 'shots', 'logo.png', 'banner.png', '.nojekyll']) {
  cpSync(join(source, file), join(out, file), { recursive: true });
}
function portable(text) {
  return text.replaceAll('https://cianmanrun.github.io/solc/banner.png', base + '/banner.png')
    .replace(/(["'\x60])\/(?=assets\/|shots\/|logo\.png|banner\.png|[\w-]+\.html)/g, '$1./');
}
for (const name of readdirSync(source).filter(n => n.endsWith('.html'))) {
  writeFileSync(join(out, name), portable(readFileSync(join(source, name), 'utf8')));
}
for (const name of readdirSync(join(out, 'assets')).filter(n => n.endsWith('.js'))) {
  const path = join(out, 'assets', name);
  // A visit to /solc/ should select Home just like /index.html.
  const js = portable(readFileSync(path, 'utf8'))
    .replace('d=location.pathname.replace(', 'd=(location.pathname.endsWith("/")?"index.html":location.pathname).replace(');
  writeFileSync(path, js);
}
