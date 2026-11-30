# Designs

Alternative designs of the ATLAS front end, kept side by side so they can be browsed and compared.
`frontend/` is the current design; each folder here is a complete, standalone copy of the front end in another design.

| Design | Folder | Port |
|---|---|---|
| Current ("Ledger") | `frontend/` | 3000 |
| Mint and teal (previous) | `designs/mint-teal/` | 3001 |
| Biro and ink (calligraphy) | `designs/calligraphy/` | 3002 |
| Workspace (full-window app layout) | `designs/workspace/` | 3003 |
| Balanced (app layout with breathing room) | `designs/balanced/` | 3004 |

## Browse them

1. Start the API: `python run.py` (port 5001). Every design proxies `/api` to it.
2. Start the designs: `node designs/serve.js` (all of them) or `node designs/serve.js mint-teal` (just one; `current` is `frontend/`).
   The first run installs each design's packages with `npm ci`.

## Add a design

1. Copy an existing design folder to `designs/<name>/` (or `frontend/` for a variation of the current one), without `node_modules/` or `build/`.
2. Set `"name"` in its `package.json` and `package-lock.json` to `atlas-design-<name>`.
3. Copy `designs/mint-teal/.env.development` into it and change `PORT=` to the next free port (3002, 3003, …).
   Keep its `DANGEROUSLY_DISABLE_HOST_CHECK=true`: with the `/api` proxy, the dev server won't start without it on
   machines where it can't find a LAN address (local development only). Then add a row to the table above.

`serve.js` finds it automatically and refuses to start if two designs share a port.

## Review notes (balanced design)

On the dev server, `balanced` (3004) has a Notes panel: Alt-click anything, or press **Add note** and click, to
comment on that spot. Notes are saved to `balanced/notes/annotations.json`; replies written into that file show up
in the panel within a few seconds. A note is *open* until it's answered, *fixed* once there's a change to check, and
*done* when you press **Looks good**. The tool is development-only and never reaches a production build.
