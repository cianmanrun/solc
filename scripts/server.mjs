import { handle } from './companion.mjs';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../site/', import.meta.url));
const port = Number(process.env.SOLCOVE_PORT || 4391);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

createServer((request, response) => {
  const host = '127.0.0.1:' + port;
  if (request.headers.host !== host) return response.writeHead(403).end();
  const origin = 'http://' + host;
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('X-Frame-Options','DENY');
  response.setHeader('Referrer-Policy','no-referrer');
  response.setHeader('Content-Security-Policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
  let pathname;
  try { pathname = decodeURIComponent(new URL(request.url,origin).pathname); }
  catch { return response.writeHead(400).end(); }
  if (pathname.startsWith('/api/')) return handle(request,response,pathname,origin);
  if (!['GET','HEAD'].includes(request.method))return response.writeHead(405).end();
  if (!/^\/(?:[a-z]+\.html|(?:assets|shots)\/[a-zA-Z0-9_.-]+\.(?:png|css|js)|(?:banner|logo)\.png)?$/.test(pathname))return response.writeHead(404).end();
  const safe = normalize(pathname).replace(/^(?:\.\.[/\\])+/, '');
  let file = join(root, safe === '/' ? 'index.html' : safe.replace(/^[/\\]/, ''));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }
  response.writeHead(200, { 'content-type': types[extname(file).toLowerCase()] || 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`SOLCOVE local: http://127.0.0.1:${port}/`));
