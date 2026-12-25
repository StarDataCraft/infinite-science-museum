// node scripts/render_film.mjs sheet          one contact sheet of key moments
// node scripts/render_film.mjs                the whole film, in segments, then sound and Chinese subtitles
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
const out = 'film/build'; mkdirSync(out, { recursive: true }); mkdirSync('media', { recursive: true });
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const open = async () => { const p = await browser.newPage(); p.on('pageerror', (e) => console.error(e.message)); await p.goto('http://localhost:5199/film/index.html'); await p.waitForFunction(() => window.film); await p.evaluate(() => window.film.ready.then(() => 0)); return p; };
const page = await open(), info = await page.evaluate(() => ({ frames: film.frames, fps: film.fps, caps: film.caps, results: film.results }));
console.log(info.results);
if (process.argv[2] === 'sheet') {
  const times = process.argv[3]?.split(',').map(Number) ?? [2, 3.9, 5.5, 9, 13, 15, 20, 25, 28.5, 34, 39.4, 41, 47, 50, 56, 60, 62.4, 64.5, 68, 71, 75, 82, 92, 99];
  for (const [i, t] of times.entries()) writeFileSync(`${out}/k${String(i).padStart(2, '0')}.jpg`, Buffer.from(await page.evaluate((f) => film.frame(f), Math.round(t * info.fps)), 'base64'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', `${out}/k%02d.jpg`, '-frames:v', '1', '-vf', 'scale=640:-1,tile=4x6:padding=4', `${out}/sheet.png`]);
} else {
  const SEG = 303, segs = Array.from({ length: Math.ceil(info.frames / SEG) }, (_, i) => i), names = segs.map((i) => `seg${String(i).padStart(2, '0')}.mp4`);
  const work = async (p) => { for (let i = segs.shift(); i !== undefined; i = segs.shift()) {
    if (existsSync(`${out}/${names[i]}`)) continue;
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(info.fps), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', `${out}/tmp${i}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((r, j) => ff.on('close', (c) => (c ? j(new Error(`ffmpeg ${c}`)) : r())));
    for (let f = i * SEG; f < Math.min(info.frames, (i + 1) * SEG); f++) { const b = Buffer.from(await p.evaluate((x) => film.frame(x), f), 'base64'); if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await done; renameSync(`${out}/tmp${i}.mp4`, `${out}/${names[i]}`); console.log(names[i]);
  } };
  await Promise.all([work(page), work(await open())]);
  writeFileSync(`${out}/sound.raw`, Buffer.from(await page.evaluate(() => film.score()), 'base64'));
  const ts = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',');
  writeFileSync(`${out}/zh.srt`, info.caps.map(([a, b, , , zh], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${zh}\n`).join('\n'));
  writeFileSync(`${out}/list.txt`, names.map((n) => `file '${n}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-i', `${out}/list.txt`, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', `${out}/sound.raw`, '-i', `${out}/zh.srt`, '-map', '0:v', '-map', '1:a', '-map', '2:s', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=chi', '-disposition:s:0', '0', '-metadata', 'title=Almost the Same / ほとんど おなじ', '-movflags', '+faststart', 'media/almost-the-same.mp4'], { stdio: 'inherit' });
}
await browser.close(); await server.close();
