import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { verifyRelease, site } from '../travel/release.mjs';

import { fileURLToPath } from 'node:url';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.zip': 'application/zip',
};
export function previewServer() {
  const files = verifyRelease();
  return createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
      const url = new URL(req.url, 'http://localhost');
      let file = url.pathname.slice(1);
      if (files.has(file + '/index.html'))
        return res.writeHead(308, { Location: '/' + file + '/' + url.search }).end();
      if (!file || file.endsWith('/')) file += 'index.html';
      if (!files.has(file)) return res.writeHead(404).end();
      const data = await readFile(path.join(site, file));
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Content-Length': data.length,
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      res.writeHead(404).end();
    }
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = previewServer();
  server.listen(Number(process.env.PORT || 3456), '127.0.0.1', () =>
    console.log('http://127.0.0.1:' + server.address().port + '/')
  );
}
