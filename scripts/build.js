// Builds dist/ from content/ and the project folders next to this one: node scripts/build.js
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withPage } from '../../_kit/chrome.js';

const here = fileURLToPath(new URL('..', import.meta.url)), work = join(here, '..'), dist = join(here, 'dist');
const site = JSON.parse(readFileSync(join(here, 'content/site.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (href, text, extra = '') => (href ? `<a href="${esc(href)}"${extra}>${text}</a>` : '');
const needsServer = new Set(['transformer-health-monitor', 'sensorless-motor-drive']);
rmSync(dist, { recursive: true, force: true });
for (const d of ['art', 'share', 'projects', 'reports', 'tools', 'files']) mkdirSync(join(dist, d), { recursive: true });
for (const f of ['style.css', 'app.js']) cpSync(join(here, 'content', f), join(dist, f));
const own = (name) => { if (!name) return ''; cpSync(join(here, 'content', name), join(dist, 'files', basename(name))); return `files/${basename(name)}`; };
const photo = own(site.photo), cv = own(site.cv);

// Tools: the same files as in each project, with addresses that work from any folder.
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'";
for (const p of site.projects) {
  cpSync(join(work, p.dir, 'report/report.pdf'), join(dist, 'reports', `${p.dir}.pdf`));
  if (needsServer.has(p.dir)) continue;
  for (const part of ['public', 'src']) {
    const to = join(dist, 'tools', p.dir, part);
    cpSync(join(work, p.dir, part), to, { recursive: true });
    for (const f of readdirSync(to)) {
      if (!/\.(html|js|css)$/.test(f)) continue;
      let text = readFileSync(join(to, f), 'utf8').replace(/(["'(])\/public\//g, '$1./').replace(/(["'(])\/src\//g, '$1../src/');
      if (f.endsWith('.html')) text = text.replace(/<meta charset[^>]*>/i, (m) => `${m}<meta http-equiv="Content-Security-Policy" content="${csp}">`);
      writeFileSync(join(to, f), text);
    }
  }
}

// Pictures: right part of each slide cover, saved small.
const coils = [180, 480, 780].map((x) => Array.from({ length: 10 }, (_, i) => `<path d="M${x - 62} ${205 + i * 34}H${x + 62}.1"/>`).join('')).join('');
const svg = readFileSync(join(here, 'content/transformer.svg'), 'utf8').replace('COILS', coils);
// A gradient on a flat line has no height to work with, so colour each turn by its place instead.
const hot = ['#ff6b3d', '#ff7d3e', '#fb983f', '#f7ae41', '#f5c242', '#cdbf4b', '#a3bd55', '#7cba5f', '#54b869', '#2bb673'];
let turn = 0; const painted = svg.replace(/<path d="(M[^"]+)\.1"\/>/g, (_, d) => `<path stroke="${hot[turn++ % 10]}" d="${d}"/>`);
await withPage(async ({ evaluate }) => {
  for (const p of site.projects) {
    const cover = join(work, 'slides-art/out', `${p.art}-cover.png`), has = existsSync(cover);
    const src = has ? `data:image/png;base64,${readFileSync(cover).toString('base64')}` : `data:image/svg+xml;base64,${Buffer.from(painted).toString('base64')}`;
    const out = await evaluate(`(async()=>{const i=new Image();i.src=${JSON.stringify(src)};await i.decode();const c=document.createElement('canvas');c.width=960;c.height=720;const h=i.naturalHeight,w=h*4/3;c.getContext('2d').drawImage(i,${has ? 'i.naturalWidth-w' : 0},0,${has ? 'w,h' : 'i.naturalWidth,i.naturalHeight'},0,0,960,720);return c.toDataURL('image/webp',.86)})()`);
    writeFileSync(join(dist, 'art', `${p.art}.webp`), Buffer.from(out.split(',')[1], 'base64'));
    // Picture for shared links: the top of the tool, 1200 x 627.
    const shot = join(work, 'slides-art/out', `${p.art}-tool.png`), pic = existsSync(shot) ? `data:image/png;base64,${readFileSync(shot).toString('base64')}` : src;
    const share = await evaluate(`(async()=>{const i=new Image();i.src=${JSON.stringify(pic)};await i.decode();const c=document.createElement('canvas');c.width=1200;c.height=627;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#111';x.fillRect(0,0,1200,627);x.drawImage(i,0,${existsSync(shot) ? 0 : -130},1200,1200*i.naturalHeight/i.naturalWidth);return c.toDataURL('image/jpeg',.9)})()`);
    writeFileSync(join(dist, 'share', `${p.dir}.jpg`), Buffer.from(share.split(',')[1], 'base64'));
  }
});

const card = (p) => {
  const tool = needsServer.has(p.dir) ? '' : `tools/${p.dir}/public/index.html`, report = `reports/${p.dir}.pdf`;
  return `<article><a class="art" href="${tool || report}" tabindex="-1" aria-hidden="true"><img src="art/${p.art}.webp" width="960" height="720" loading="lazy" alt=""></a>
<h4>${esc(p.name)}</h4><p class="field">${esc(p.field)}</p><p>${esc(p.text)}</p><p class="value">${esc(p.value)}</p><p class="note">${esc(p.note)}</p>
<p class="links">${link(tool, 'Try it', ` aria-label="Try ${esc(p.name)}"`)}${link(report, 'Report', ` aria-label="Report: ${esc(p.name)}"`)}${link(p.slides, 'Slides')}${link(p.code, 'Code')}</p></article>`;
};
const groups = [...new Set(site.projects.map((p) => p.area))].map((a) => `<h3>${esc(a)}</h3><div class="grid">${site.projects.filter((p) => p.area === a).map(card).join('\n')}</div>`).join('\n');
// One page per project, so a shared link shows its own title and picture.
for (const p of site.projects) {
  const tool = needsServer.has(p.dir) ? '' : `../tools/${p.dir}/public/index.html`, pic = `share/${p.dir}.jpg`;
  writeFileSync(join(dist, 'projects', `${p.dir}.html`), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; base-uri 'none'; form-action 'none'">
<title>${esc(p.name)}, ${esc(site.name)}</title><meta name="description" content="${esc(p.text)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(p.name)}"><meta property="og:description" content="${esc(p.text)}"><meta property="og:url" content="${site.url}projects/${p.dir}.html"><meta property="og:image" content="${site.url}${pic}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="627">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&display=swap"><link rel="stylesheet" href="../style.css"></head>
<body><main class="one"><p><a href="../index.html">${esc(site.name)}</a></p><h1>${esc(p.name)}</h1><p class="field">${esc(p.field)}</p><p>${esc(p.text)}</p>
<img src="../${pic}" width="1200" height="627" alt="${esc(p.name)}, picture of the tool">
<p class="value">${esc(p.value)}</p><p class="note">${esc(p.note)}</p>
<p class="links">${link(tool, 'Try it')}${link(`../reports/${p.dir}.pdf`, 'Report')}${link(p.code, 'Code')}</p>
<p class="field">Independent project. Results come from simulation. Developed with AI assistance (Claude).</p></main></body></html>`);
}
writeFileSync(join(dist, '.nojekyll'), '');
const [first, last] = site.name.split(' ');
const arm = (k, c) => `<g data-arm="${k}" transform="rotate(${k * 120} 100 100)"><path d="M100 100H170" stroke="${c}" stroke-width="6"/><path d="M186 100l-20-9v18z" fill="${c}"/></g>`;
const disc = photo ? `<img src="${photo}" alt="${esc(site.name)}">` : `<svg viewBox="0 0 200 200" role="img" aria-label="Three rotating phasors">${arm(0, '#ff5a4d')}${arm(1, '#ffc400')}${arm(2, '#6f9bff')}<circle cx="100" cy="100" r="7" fill="#fff"/></svg>`;
const social = `${link(cv, 'CV')}${link(site.github, 'GitHub')}${link(site.linkedin, 'LinkedIn')}`;
writeFileSync(join(dist, 'index.html'), `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; base-uri 'none'; form-action 'none'">
<title>${esc(site.name)}, ${esc(site.role.toLowerCase())}</title><meta name="description" content="${esc(site.line)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(site.name)}, ${esc(site.role.toLowerCase())}"><meta property="og:description" content="${esc(site.line)}"><meta property="og:url" content="${site.url}"><meta property="og:image" content="${site.url}share/board-router.jpg">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23ffc400'/%3E%3Cpath d='M18 3L7 18h7l-1 11 12-16h-8z' fill='%2315171c'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Barlow:wght@400;600&display=swap"><link rel="stylesheet" href="style.css"></head>
<body><a class="skip" href="#projects">Skip to projects</a>
<header class="hero"><nav aria-label="Main"><a href="#projects">Projects</a><a href="#about">About</a><a href="#contact">Contact</a></nav>
<div class="stage"><svg id="waves" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke-width="5"><path stroke="#c8281e"/><path stroke="#fff"/><path stroke="#1c4fb8"/></svg>
<h1 aria-label="${esc(site.name)}"><span class="a" aria-hidden="true">${esc(first)}</span><span class="b" aria-hidden="true">${esc(last)}</span></h1><div class="disc">${disc}</div></div>
<div class="intro"><p><strong>${esc(site.role)}</strong>${esc(site.line)}</p><p class="links">${social}</p></div></header>
<main><section id="projects"><h2>Projects</h2>${groups}</section>
<section id="about" class="about"><h2>About</h2><dl><div><dt>Degree</dt><dd>BS Electrical Engineering, Namal University, Mianwali</dd></div>
${site.fyp.title ? `<div><dt>Final year project</dt><dd>${esc(site.fyp.title)}. ${esc(site.fyp.text)}</dd></div>` : ''}
${site.earlier ? `<div><dt>University projects</dt><dd>${esc(site.earlier)}</dd></div>` : ''}
<div><dt>Power</dt><dd>Load flow, transformers, line design, solar inverters</dd></div><div><dt>Machines and control</dt><dd>Field-oriented control, motor current analysis</dd></div><div><dt>Electronics and signals</dt><dd>Circuit simulation, logic testing, OFDM, filters, networks</dd></div><div><dt>Programming</dt><dd>C, C++, Python, SQL and JavaScript</dd></div><div><dt>Software</dt><dd>MATLAB, HFSS, CST, Proteus, PSpice</dd></div></dl></section>
<section id="contact" class="contact"><h2>Contact</h2><a class="mail" href="mailto:${esc(site.email)}">${esc(site.email)}</a><p class="links">${social}</p></section></main>
<footer>The 23 projects are independent work. Their results come from simulation, not field measurements. They were developed with AI assistance (Claude).</footer>
<script type="module" src="app.js"></script></body></html>`);
console.log('dist/ is ready');
