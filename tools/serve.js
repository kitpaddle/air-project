// Local preview with auto-reload. No dependencies.
// Usage: node tools/serve.js [port]   (or: npm start)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const port = Number(process.argv[2]) || 8080;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
};
const RELOAD = "<script>new EventSource('/__reload').onmessage = () => location.reload();</script>";
const clients = new Set();

http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url === '/__reload') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    let file = path.normalize(path.join(root, url));
    if (file !== root && !file.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      if (ext === '.html') data = Buffer.from(String(data).replace('</body>', RELOAD + '\n</body>'));
      res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  })
  .listen(port, '127.0.0.1', () => {
    console.log(`AIR local preview: http://localhost:${port}/  (reloads on save, Ctrl+C to stop)`);
  });

let timer = null;
fs.watch(root, { recursive: true }, (evt, name) => {
  if (!name || name.startsWith('.git') || name.includes('node_modules')) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`changed: ${name}, reloading ${clients.size} page(s)`);
    clients.forEach((c) => c.write('data: reload\n\n'));
  }, 150);
});
