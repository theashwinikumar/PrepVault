
/**
 * Generates frontend/public/sitemap.xml at build time.
 * Only static public routes belong in an offline build.
 */

import {
  writeFileSync,
  mkdirSync
} from 'node:fs';

import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const SITE = process.env.SITE_URL || 'https://cmritplacement.vercel.app';

const urls = [
  { loc: '/', priority: '1.0', changefreq: 'weekly' },
  { loc: '/questions', priority: '1.0', changefreq: 'daily' },
  { loc: '/companies', priority: '0.9', changefreq: 'weekly' },
  { loc: '/share-experience', priority: '0.7', changefreq: 'monthly' },
  { loc: '/about', priority: '0.8', changefreq: 'monthly' },
];

const today = new Date().toISOString().slice(0, 10);

const body = urls
  .map(
    (u) => `  <url>
    <loc>${SITE}${u.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;

// Automatically create the sitemap directory
const sitemapPath = join(ROOT, 'frontend/public/sitemap.xml');

mkdirSync(dirname(sitemapPath), { recursive: true });

// Write the sitemap
writeFileSync(sitemapPath, xml, 'utf8');

console.log(`sitemap.xml: ${urls.length} static URLs`);
