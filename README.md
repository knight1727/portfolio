# Portfolio site

Kamran Fareed's portfolio. Static pages, no packages.

- `content/site.json`: all text and links. Empty fields stay hidden.
- Photo and CV: put the files in `content/` and write their names in `photo` and `cv`.
- `npm run build` writes `dist/`; `npm start` shows it at http://127.0.0.1:4400/portfolio/

The build reads the nine project folders and `_kit/chrome.js` next to this folder. `dist/` is included, so the site can be published without a build.
