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
  '.mp4': 'video/mp4',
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
      let data = await readFile(path.join(site, file));
      let status = 200;
      if (file.endsWith('.mp4')) {
        // Browsers seek by requesting a single range of the video.
        res.setHeader('Accept-Ranges', 'bytes');
        const range = req.method === 'GET' && req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
        if (range && (range[1] || range[2])) {
          const size = data.length;
          const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
          const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
          if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
          res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
          data = data.subarray(start, end + 1);
          status = 206;
        }
      }
      res.writeHead(status, {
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
