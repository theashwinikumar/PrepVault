/**
 * Static prerendering.
 *
 * Renders every public route to real HTML at build time and writes it into
 * dist/, so a crawler that does not execute JavaScript still sees the question
 * text, the headings, and the JSON-LD.
 *
 * Without this, every route served the same empty index.html shell and the
 * entire SEO surface was invisible to anything but a JS-executing crawler.
 *
 * Runs AFTER `vite build`, against the built dist/index.html as its template.
 * The build emits static route shells. The browser loads published data from FastAPI.
 *
 *   node scripts/prerender.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const DIST = join(ROOT, 'dist');

// Vite outputs ESM that Node can import directly, but the source tree uses JSX.
// The prerender entry is built separately by vite (see prerender:bundle) into
// a Node-loadable module.
const ENTRY = join(DIST, 'prerender-entry', 'entry.js');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/index.html not found. Run `vite build` first.');
  process.exit(1);
}
if (!existsSync(ENTRY)) {
  console.error(`${ENTRY} not found. Run the prerender bundle step first.`);
  process.exit(1);
}

/**
 * The pristine shell, cached separately from dist/index.html.
 *
 * Route "/" is written back to dist/index.html, so on a second run without an
 * intervening `vite build` that file no longer contains an empty
 * `<div id="root"></div>`. The replace below would then match nothing and every
 * route would be written the stale, already-rendered homepage -- silently, with
 * a success message. Keeping an untouched copy makes re-runs idempotent.
 */
const TEMPLATE_CACHE = join(DIST, '.prerender-template.html');
const built = readFileSync(join(DIST, 'index.html'), 'utf8');

if (built.includes('<div id="root"></div>')) {
  // Fresh from vite build: this is the pristine shell.
  writeFileSync(TEMPLATE_CACHE, built, 'utf8');
} else if (!existsSync(TEMPLATE_CACHE)) {
  console.error(
    'dist/index.html has already been prerendered and no template cache exists.\n' +
    'Run `vite build` to regenerate a clean shell, then prerender again.'
  );
  process.exit(1);
}

const template = readFileSync(TEMPLATE_CACHE, 'utf8');

const { AppRoutes, StaticRouter } = await import(
  'file://' + ENTRY.replace(/\\/g, '/')
);

// ---------------------------------------------------------------------------
// Meta names/properties contain characters that are regex-significant (":" in
// og:title is harmless, but escaping keeps this correct for any future tag).
const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let written = 0;
let failed = 0;

for (const route of ['/', '/questions', '/companies', '/about', '/share-experience']) {
  try {
    const html = renderToStaticMarkup(
      React.createElement(StaticRouter, { location: route }, React.createElement(AppRoutes))
    );

    // Seo renders <title>/<meta>/<link> as real elements, so in static markup
    // they land in the body. React hoists them into <head> in the browser, but
    // a non-JS crawler reads the raw file, and a <title> inside <body> is not
    // reliably honoured. So lift them out of the body and into the head.
    const hoisted = [];
    const body = html
      .replace(/<title>[\s\S]*?<\/title>/g, (m) => { hoisted.push(m); return ''; })
      .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, (m) => { hoisted.push(m); return ''; })
      .replace(/<meta\b[^>]*>/g, (m) => { hoisted.push(m); return ''; });

    // The hoisted tags must REPLACE the shell's defaults, not sit alongside
    // them: two <title> elements means the crawler may read the generic one.
    let head = template;
    for (const tag of hoisted) {
      if (tag.startsWith('<title')) {
        head = head.replace(/<title>[\s\S]*?<\/title>/, '');
        continue;
      }
      const name = tag.match(/\bname="([^"]+)"/)?.[1];
      const prop = tag.match(/\bproperty="([^"]+)"/)?.[1];
      if (name) {
        head = head.replace(new RegExp(`<meta[^>]*\\bname="${escapeRe(name)}"[^>]*>`, 'g'), '');
      } else if (prop) {
        head = head.replace(new RegExp(`<meta[^>]*\\bproperty="${escapeRe(prop)}"[^>]*>`, 'g'), '');
      } else if (tag.startsWith('<link')) {
        head = head.replace(/<link[^>]*rel="canonical"[^>]*>/g, '');
      }
    }

    const page = head
      .replace('</head>', `  ${hoisted.join('\n    ')}\n  </head>`)
      .replace('<div id="root"></div>', `<div id="root">${body}</div>`);

    const outDir = route === '/' ? DIST : join(DIST, route);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'index.html'), page, 'utf8');
    written++;
  } catch (err) {
    failed++;
    console.error(`  FAILED ${route}: ${err.message}`);
  }
}

// Build artefacts that must not ship: the SSR bundle and the template cache
// are written inside dist/, so without this they are served publicly alongside
// the site. Neither contains secrets, but neither belongs on the CDN.
for (const junk of ['prerender-entry', '.prerender-template.html']) {
  rmSync(join(DIST, junk), { recursive: true, force: true });
}

console.log(`prerendered ${written} routes${failed ? `, ${failed} failed` : ''}`);
if (failed) process.exit(1);
