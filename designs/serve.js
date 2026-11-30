#!/usr/bin/env node
// Serve the current app and every alternative design side by side, each on its own port.
//
//   node designs/serve.js              all of them: frontend/ on 3000, each designs/<name>/ on the PORT in its .env.development
//   node designs/serve.js mint-teal    only the named designs (use "current" for frontend/)
//
// Every design is a standalone Create React App with its own package-lock.json; its packages are installed (npm ci)
// the first time it's served. All of them proxy /api to the Flask server on 5001 (`python run.py`), so start that too.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const portOf = (dir) => {
  const env = path.join(dir, '.env.development');
  const m = fs.existsSync(env) && fs.readFileSync(env, 'utf8').match(/^PORT=(\d+)/m);
  return m ? +m[1] : 3000;
};

const designs = [{ name: 'current', dir: path.join(root, 'frontend') }].concat(
  fs.readdirSync(__dirname, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(__dirname, d.name, 'package.json')))
    .map(d => ({ name: d.name, dir: path.join(__dirname, d.name) })),
).map(d => ({ ...d, port: portOf(d.dir) }));

const wanted = process.argv.slice(2);
const chosen = wanted.length ? designs.filter(d => wanted.includes(d.name)) : designs;
const unknown = wanted.filter(w => !designs.some(d => d.name === w));
if (unknown.length) { console.error(`Unknown design: ${unknown.join(', ')}. Known: ${designs.map(d => d.name).join(', ')}`); process.exit(1); }

const ports = new Map();
for (const d of designs) {
  if (ports.has(d.port)) { console.error(`designs "${ports.get(d.port)}" and "${d.name}" both use port ${d.port}: give one a new PORT in its .env.development`); process.exit(1); }
  ports.set(d.port, d.name);
}

const children = [];
for (const d of chosen) {
  if (!fs.existsSync(path.join(d.dir, 'node_modules'))) {
    console.log(`[${d.name}] installing packages (first run)...`);
    const r = spawnSync(npm, ['ci', '--no-audit', '--no-fund'], { cwd: d.dir, stdio: 'inherit', shell: process.platform === 'win32' });
    if (r.status !== 0) { console.error(`[${d.name}] npm ci failed`); process.exit(r.status || 1); }
  }
  console.log(`[${d.name}] http://localhost:${d.port}`);
  const child = spawn(npm, ['start'], {
    cwd: d.dir, shell: process.platform === 'win32',
    env: { ...process.env, PORT: String(d.port), BROWSER: 'none' },
  });
  const prefix = (chunk) => chunk.toString().split('\n').filter(Boolean).map(l => `[${d.name}] ${l}`).join('\n') + '\n';
  child.stdout.on('data', c => process.stdout.write(prefix(c)));
  child.stderr.on('data', c => process.stderr.write(prefix(c)));
  children.push(child);
}
const stop = () => { children.forEach(c => c.kill()); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
