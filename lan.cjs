// Run from the project root after building frontend. Only the Wi-Fi interface is public.
const http = require('node:http');
const { networkInterfaces } = require('node:os');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { createInterface } = require('node:readline');

const wifi = Object.entries(networkInterfaces()).find(([name, entries]) =>
  /^wi-?fi\b|^wlan\b/i.test(name) && entries.some(e => e.family === 'IPv4' && !e.internal));
const host = wifi?.[1].find(e => e.family === 'IPv4' && !e.internal)?.address;
if (!host) throw new Error('Connect to Wi-Fi before starting Atlas.');
const port = Number(process.env.PORT || 3000);
const root = path.join(__dirname, 'frontend', 'build');
fs.accessSync(path.join(root, 'index.html'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const files = new Map(fs.readdirSync(root, { recursive: true })
  .filter(f => types[path.extname(f)])
  .map(f => ['/' + f.split(path.sep).join('/'), path.join(root, f)]));
files.set('/', files.get('/index.html'));

const python = path.join(__dirname, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const api = spawn(fs.existsSync(python) ? python : 'python', ['-u', 'lan_api.py'], {
  cwd: __dirname, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
});
process.on('exit', () => api.kill());
api.on('exit', code => process.exit(code ?? 1));
createInterface({ input: api.stdout }).on('line', line => {
  if (!line.startsWith('ATLAS_PORT=')) return console.log(line);
  const apiPort = Number(line.split('=')[1]);
  http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (req.headers.host !== host + ':' + port ||
        (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host && req.headers.origin !== 'https://localhost')) {
      res.writeHead(403).end();
      return;
    }
    if (url.startsWith('/api/') || ['/translate', '/suggest-words', '/add-words'].includes(url)) {
      const headers = {};
      for (const name of ['content-type', 'content-length', 'cookie', 'accept']) {
        if (req.headers[name]) headers[name] = req.headers[name];
      }
      const upstream = http.request({ hostname: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers }, response => {
        // Connection lifetime is per hop. Let Node keep the Android connection alive.
        const outgoing = { ...response.headers };
        delete outgoing.connection;
        delete outgoing['transfer-encoding'];
        res.writeHead(response.statusCode, outgoing);
        response.pipe(res);
      });
      upstream.on('error', () => res.writeHead(502).end());
      req.pipe(upstream);
      return;
    }
    if (url === '/Atlas.apk' && ['HEAD', 'GET'].includes(req.method)) {
      const apk = path.join(__dirname, 'instance', 'Atlas.apk');
      if (!fs.existsSync(apk)) return res.writeHead(404).end();
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': 'attachment; filename="Atlas.apk"',
        'Content-Length': fs.statSync(apk).size,
        'Cache-Control': 'no-store'
      });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(apk).on('error', () => res.destroy()).pipe(res);
    }
    const file = files.get(url);
    if (!file) return res.writeHead(404).end();
    res.setHeader('Content-Type', types[path.extname(file)]);
    res.setHeader('Cache-Control', 'no-cache');
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }).listen(port, host, () => console.log('Atlas ready at http://' + host + ':' + port));
});
