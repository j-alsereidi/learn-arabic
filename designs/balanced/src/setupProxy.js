// Dev server only (Create React App loads this file automatically; production builds never see it).
// Stores the annotation tool's notes in notes/annotations.json beside the design, so they can be read and answered
// from the repo: GET returns { notes: [...] }, PUT replaces the whole file. Everything else still proxies to the API.
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'notes');
const FILE = path.join(DIR, 'annotations.json');
const read = () => {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { notes: [] }; }
};

module.exports = function (app) {
  app.get('/__notes', (req, res) => res.json(read()));
  app.put('/__notes', (req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { body += chunk; if (body.length > 5e6) req.destroy(); });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        if (!Array.isArray(data.notes)) throw new Error('notes must be a list');
        fs.mkdirSync(DIR, { recursive: true });
        fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + '\n');
        res.json({ ok: true });
      } catch (e) {
        res.status(400).json({ error: e.message });
      }
    });
  });
};
