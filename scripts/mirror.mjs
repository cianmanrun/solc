import {cpSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pages = readdirSync(root).filter(file => file.endsWith('.html'));
for (const file of [...pages, 'assets', 'shots', 'banner.png', 'logo.png']) {
  cpSync(join(root, file), join(root, 'site', file), {recursive: true});
}
console.log('SOLCOVE preview updated: ' + pages.length + ' pages.');
