// node scripts/render_kit.mjs   prints kit/ to media/museum-at-home.pdf
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdirSync } from 'node:fs';
mkdirSync('media', { recursive: true });
const server = await createServer({ server: { port: 5198 }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), p = await browser.newPage();
p.on('pageerror', (e) => console.error(e.message));
await p.goto('http://localhost:5198/kit/index.html'); await p.waitForSelector('body[data-ready]');
console.log(await p.evaluate(() => window.odds));
const over = await p.evaluate(() => [...document.querySelectorAll('.page')].map((e, i) => [i + 1, e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]).filter((x) => x[1] > 0 || x[2] > 0));
if (over.length) { console.error('pages overflow (page, down, right):', over); process.exitCode = 1; }
await p.pdf({ path: 'media/museum-at-home.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
await browser.close(); await server.close();
