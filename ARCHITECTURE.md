# Architecture and limits

A static site. The simulation, storage and agent programs all live in one page.

- `engine/world.js`, `production.js`, `research.js`: rules, economy, A/B trials. Pure logic, no browser APIs.
- `engine/index.js`: clock, scheduling, model requests, budget, pause. `leave()` runs when the page is hidden or closed.
- `engine/store.js`: IndexedDB. Append-only events and messages, changed versions of items and files, one frame per hour (thinned to one a day after a week), checkpoints, decisions and bills. A budget reservation is stored before its request is sent.
- `engine/civ.js`: export and import. An imported file is untrusted: each field is checked and unknown ones are dropped. The key is never part of the state.
- `engine/provider.js`: OpenRouter requests, sent from the page. Requires the service to allow browser requests.
- `app/src/python.js`, `public/sandbox.html`, `engine/sandbox-worker.js`: agent programs.
- `app/src/*.jsx`: the interface. `docs/`: the published build.

A Web Lock lets only one tab own the world.

## Agent programs

Each program gets a fresh worker inside a frame with `sandbox="allow-scripts"` and its own CSP. The interpreter is compiled once per frame; after a program ends the next worker is prepared in advance. One program runs at a time, and NumPy, SymPy and mpmath load only if imported. Leaving the page frees all of it.

`tests/python.js` checks in Chromium, including from raw JavaScript reached through Python: no network (`fetch`, XHR, WebSocket, nested workers), no storage, no access to the page, nothing kept between programs, time limit, output limit and memory ceiling. The ceiling covers the interpreter's own memory, not what a hostile program could allocate through JavaScript. This is not an independent security audit.

Program output passes through the same action validator as model replies.

## Known limits

- Not measured on a physical phone. `tests/heavy.js` uses a 90-day world with the CPU slowed four times.
- Live models were tested with simulated replies only. No paid request has been made.
- The browser may evict stored data; export is the backup.
- The previous server edition (SQLite, Docker sandbox) is not in this repository.
- The network graph draws the latest 400 matching events.
