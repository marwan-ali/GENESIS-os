# Local assets

Vite emits local hashed assets under docs/assets. There are no runtime font, map or icon requests to third parties. package-lock.json pins the source packages. The downloadable release includes the built assets.

| Resource | Origin | License and attribution |
|---|---|---|
| IBM Plex Sans Arabic, IBM Plex Mono | Fontsource npm packages | IBM, SIL OFL 1.1, public/licenses/ibm-plex-*.txt |
| Interface SVGs | lucide-react | ISC and MIT for inherited Feather icons, public/licenses/lucide-react.txt |
| Globe land polygons | world-atlas/land-110m.json | Natural Earth public domain, world-atlas ISC, public/licenses/world-atlas.txt |
| Projection and topology conversion | d3-geo, topojson-client | ISC |
| Graph and code viewer | Cytoscape.js, CodeMirror, react-codemirror | MIT |
| Mark, avatars, globe lighting and orbit rendering | app/src/main.jsx and app/src/planet.jsx | Original project graphics |
| Python runtime (Pyodide 0.29.3, CPython 3.13.2) | npm `pyodide`, unmodified, public/runtime | MPL 2.0 and PSF, public/licenses/Pyodide.txt, MPL-2.0.txt, Python.txt. Source: https://github.com/pyodide/pyodide/tree/0.29.3 |
| NumPy 2.2.5, SymPy 1.13.3, mpmath 1.3.0 | Pyodide distribution, checksums verified by tools/runtime.js | BSD, texts inside the wheels |
