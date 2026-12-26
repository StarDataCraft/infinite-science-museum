import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { defaults } from '../src/engine/params';
import { runSync } from '../src/engine/run';
import * as P from '../src/models/pendulum';

const url = pathToFileURL('dist/index.html').href;
const open = (p: Page, h = '#/') => p.goto(url + h);
const b = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const saveDownload = async (p: Page, click: () => Promise<void>) => { const [d] = await Promise.all([p.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), text: readFileSync((await d.path())!, 'utf8') }; };

let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('request', (r) => /^https?:/.test(r.url()) && problems.push(`network request: ${r.url()}`));
});
test.afterEach(() => expect(problems).toEqual([]));

test('the entrance leads to all three rooms, with no network requests', async ({ page }) => {
  for (const [door, id] of [['Edge of Chaos', 'chaos'], ['Information Laboratory', 'information'], ['Evolution of Exploration', 'exploration']]) {
    await open(page);
    await page.getByRole('link', { name: new RegExp(door) }).click();
    await expect(page).toHaveURL(new RegExp(`#/${id}/play`));
    await expect(page.getByRole('heading', { level: 1 })).toContainText(door);
  }
});

test('chaos: dragging a ball sets the angle, and pause stops the clock', async ({ page }) => {
  await open(page, '#/chaos/play');
  await b(page, 'Pause').click(); await b(page, 'Start over').click(); await b(page, 'Pause').click();
  await b(page, 'Start over').click(); await b(page, 'Pause').click();
  const c = page.locator('canvas').first(), r = (await c.boundingBox())!, k = (Math.min(r.width, r.height) / 2 - 22) / 2, cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  // Grab the upper ball near its starting place (120°) and pull it straight right (90°).
  await page.mouse.move(cx + k * Math.sin(2.094), cy + k * Math.cos(2.094)); await page.mouse.down(); await page.mouse.move(cx + k, cy, { steps: 6 });
  await expect(page.getByLabel('Upper arm angle')).toHaveValue('90');
  await page.mouse.up();
  await b(page, 'Pause').click();
  const clock = page.locator('.readouts b').first(), t0 = await clock.textContent();
  await page.waitForTimeout(400);
  expect(await clock.textContent()).toBe(t0);
  await b(page, 'One step').click();
});

test('chaos: the twins really part, slow motion is slower, and forty pendulums run', async ({ page }) => {
  await open(page, '#/chaos/play');
  await b(page, '2×').click();
  await expect(page.locator('[data-hot="true"]')).toBeVisible({ timeout: 20_000 });
  const at = parseFloat((await page.locator('[data-hot="true"] b').textContent())!);
  expect(at).toBeCloseTo(P.partingTime(defaults(P.pendulumSpecs), 60)!, 1);
  await b(page, 'Forty at once').click(); await b(page, '0.1×').click(); await b(page, 'Start over').click();
  await page.waitForTimeout(1500);
  expect(parseFloat((await page.locator('.readouts b').first().textContent())!)).toBeLessThan(0.4);
});

test('chaos: the browser reproduces the test runner’s chaotic trajectory exactly', async ({ page }) => {
  await open(page, '#/chaos/research');
  await b(page, '60 s').click(); await b(page, 'Measure').click();
  const bar = page.locator('section').filter({ hasText: 'Measure the divergence rate' });
  const f = await saveDownload(page, () => bar.getByRole('button', { name: 'JSON' }).click());
  const c = defaults(P.pendulumSpecs), here = runSync(P.ftleJob(c, P.initialState(c), 60));
  // Without portable sine and cosine this value differed by 30% between Node and Chrome.
  expect(Math.abs(JSON.parse(f.text).summary.ftle_per_s - here.ftle)).toBeLessThan(1e-9);
});

test('chaos: the atlas draws, loads a clicked start, and the audit runs', async ({ page }) => {
  await open(page, '#/chaos/research');
  await b(page, '31 × 31').click(); await b(page, '10 s each').click(); await b(page, 'Draw the atlas').click();
  const map = page.locator('canvas.map'); await expect(map).toBeVisible({ timeout: 30_000 });
  await map.click({ position: { x: 5, y: 5 } });
  await expect(page.getByLabel('Upper arm angle', { exact: true })).toHaveValue('-174.2');
  await b(page, '5 s').click(); await b(page, 'Run the audit').click();
  await expect(page.getByText('Is energy conserved?')).toBeVisible({ timeout: 30_000 });
});

test('prediction: guess, reveal, open the setting, and save to the notebook', async ({ page }) => {
  await open(page, '#/chaos/understand');
  const card = page.locator('.inquiry').nth(1);
  await expect(card.getByText('Nothing changes at all')).toHaveCount(0);
  await card.getByRole('button', { name: 'Goes down' }).click();
  await expect(card.getByText('stayed about the same')).toBeVisible();
  await expect(card.getByText('A surprise. Those are the useful ones.')).toBeVisible();
  await card.getByRole('button', { name: 'Open this setting in the room' }).click();
  await expect(page.getByLabel('Upper mass')).toHaveValue('5');
  await card.getByRole('button', { name: 'Save to notebook' }).click();
  await page.getByLabel('What I still wonder').fill('What if only one is heavier? 重さ');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved');
  await page.reload(); // must survive a reload
  await page.getByRole('link', { name: /Notebook/ }).click();
  await expect(page.getByLabel('What I still wonder')).toHaveValue('What if only one is heavier? 重さ');
  await expect(page.locator('.pred')).toContainText('Predicted: Goes down');
});

test('prediction can be skipped', async ({ page }) => {
  await open(page, '#/information/understand');
  const card = page.locator('.inquiry').first();
  await card.getByRole('button', { name: /Skip/ }).click();
  await expect(card.locator('.verdict')).toHaveText(/^It went up/);
});

test('notebook: export, delete, import, compare, and reload settings', async ({ page }) => {
  await open(page, '#/exploration/research');
  const go = async () => { await b(page, 'Run the comparison').click(); await page.locator('section', { hasText: 'One run is luck' }).getByRole('button', { name: 'Save to notebook' }).click({ timeout: 30_000 }); await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click(); };
  await page.getByLabel('Number of runs, exact value').fill('20'); await page.getByLabel('Number of runs, exact value').press('Enter');
  await go();
  await page.getByLabel('Epsilon: share of random choices, exact value').fill('0.37'); await page.getByLabel('Epsilon: share of random choices, exact value').press('Enter');
  await expect(page.getByText('Settings have changed since this result.')).toBeVisible();
  await go();
  await page.getByRole('link', { name: /Notebook/ }).click();
  await expect(page.locator('.entry')).toHaveCount(2);
  for (const x of await page.getByLabel('Select to compare').all()) await x.check();
  await expect(page.getByRole('cell', { name: 'Setting epsilon' })).toBeVisible();
  const f = await saveDownload(page, () => b(page, 'Export notebook').click());
  expect(JSON.parse(f.text).entries).toHaveLength(2);
  await page.locator('.entry').first().getByRole('button', { name: 'Delete', exact: true }).click(); await b(page, 'Delete for good').click();
  await expect(page.locator('.entry')).toHaveCount(1);
  await page.locator('input[type=file]').setInputFiles({ name: 'n.json', mimeType: 'application/json', buffer: Buffer.from(f.text) });
  await expect(page.getByText('Added 1. Already here: 1. Unreadable: 0.')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('oops') });
  await expect(page.getByText('not readable JSON')).toBeVisible();
  await page.locator('.entry').last().getByRole('button', { name: 'Load these settings' }).click();
  await expect(page.getByLabel('Epsilon: share of random choices', { exact: true })).toHaveValue('0.1');
});

test('exported comparison is reproducible from its own settings', async ({ page }) => {
  await open(page, '#/exploration/research');
  await page.getByLabel('Number of runs, exact value').fill('10'); await page.getByLabel('Number of runs, exact value').press('Enter');
  await b(page, 'Run the comparison').click();
  const sec = page.locator('section', { hasText: 'One run is luck' });
  const csv = await saveDownload(page, () => sec.getByRole('button', { name: 'CSV' }).click({ timeout: 30_000 }));
  const lines = csv.text.split('\n'), cfg = JSON.parse(lines.find((l) => l.startsWith('# config: '))!.slice(10)), data = lines.filter((l) => l && !l.startsWith('#'));
  expect(data).toHaveLength(11);
  const { trialsJob } = await import('../src/models/bandit'), again = runSync(trialsJob(cfg));
  data.slice(1).forEach((l, i) => expect(Number(l.split(',')[1])).toBeCloseTo(again.final.greedy.regret[i], 9));
});

test('information: full noise plus swapping black and white restores the picture', async ({ page }) => {
  await open(page, '#/information/play');
  const pix = (n: number) => page.locator('.picture canvas').nth(n).evaluate((c: HTMLCanvasElement) => { const g = c.getContext('2d')!, s = c.width / 16; return Array.from({ length: 256 }, (_, i) => (g.getImageData(((i % 16) + 0.5) * s, (Math.floor(i / 16) + 0.5) * s, 1, 1).data[0] > 128 ? 0 : 1)).join(''); });
  await page.getByLabel(/Noise/).fill('1');
  await expect(page.locator('.readouts b').first()).toHaveText('100%');
  expect(await pix(1)).not.toBe(await pix(0));
  await b(page, 'Swap black and white on arrival').click();
  expect(await pix(1)).toBe(await pix(0));
  await b(page, 'Blank').click(); await page.locator('.picture canvas').first().click({ position: { x: 4, y: 4 } });
  expect((await pix(0))[0]).toBe('1');
  await page.locator('.picture canvas').first().press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space');
  expect((await pix(0)).slice(0, 2)).toBe('11');
});

test('information: a challenge can be solved through the interface', async ({ page }) => {
  await open(page, '#/information/understand');
  await b(page, 'Meaning').click();
  const card = page.locator('.challenge', { hasText: 'Loud and useless' });
  await card.getByRole('button', { name: 'Test my current settings' }).click();
  await expect(card.getByText('Not yet.')).toBeVisible();
  await page.getByLabel('Useless coin flips in the report').fill('6'); await page.getByLabel('How often the rain hint is right').fill('0.55');
  await card.getByRole('button', { name: 'Test my current settings' }).click();
  await expect(card.getByText('You did it')).toBeVisible();
});

test('information: every research study runs', async ({ page }) => {
  await open(page, '#/information/research');
  for (const [bench, title] of [['Surprise Machine', 'Average estimate against sample size'], ['Pair', 'Estimated mutual information'], ['Meaning', 'Forecast accuracy as junk is added']]) {
    await b(page, bench).click(); await b(page, 'Run the study').click();
    await expect(page.getByText(title)).toBeVisible({ timeout: 40_000 });
  }
});

test('exploration: thirty casts, then the robots play', async ({ page }) => {
  await open(page, '#/exploration/play');
  for (let i = 0; i < 30; i++) await page.locator('.pond').nth(i % 4).click();
  await expect(page.getByText('Same lake, same luck')).toBeVisible();
  await expect(page.locator('.pond').first()).toBeDisabled();
  await b(page, 'A new lake').click();
  await expect(page.locator('.pond').first()).toBeEnabled();
});

test('Japanese: a child can switch language; furigana appears; the choice is remembered', async ({ page }) => {
  await open(page);
  await b(page, '日本語').click();
  await expect(page.locator('h1 rt')).toHaveText('かがくかん');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await open(page, '#/exploration/play');
  await expect(page.locator('.guide')).not.toContainText('|');
});

test('Chinese: chosen by browser language or link, complete on every page, and used in results', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'zh-CN' }), page = await ctx.newPage(), left: string[] = [];
  await open(page);
  await expect(page.locator('h1')).toHaveText('无限科学博物馆');
  for (const h of PAGES) {
    await page.goto('about:blank'); await open(page, h); await page.waitForTimeout(150);
    // Kana, or a whole English sentence, would mean a missed translation. References stay in their own language.
    left.push(...await page.evaluate((where) => {
      const out: string[] = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const n = w.currentNode, s = n.textContent!.trim(); if (!s || n.parentElement!.closest('.katex, .lang, .refs, script, style, noscript, textarea, code')) continue; if (/[\u3040-\u30ff]/.test(s) || /[A-Za-z]{3,} [A-Za-z]{2,} [A-Za-z]{2,}/.test(s)) out.push(`${where}: ${s.slice(0, 60)}`); }
      for (const e of document.querySelectorAll('[aria-label]')) { const s = e.getAttribute('aria-label')!; if (!e.closest('.lang') && !/[\u4e00-\u9fff]/.test(s) && /[A-Za-z]{3,}/.test(s)) out.push(`${where} aria: ${s}`); }
      return out;
    }, h));
  }
  expect(left).toEqual([]);
  await page.goto('about:blank'); await open(page, '#/chaos/understand');
  const card = page.locator('.inquiry').nth(1);
  await card.getByRole('button', { name: '减少' }).click();
  await expect(card.locator('.verdict')).toHaveText('你预测“减少”。结果基本没变。意外！有用的正是这些意外。');
  await ctx.close();
  const en = await browser.newContext({ locale: 'en-US' }), p2 = await en.newPage();
  await p2.goto(`${url}?lang=zh#/`); await expect(p2.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await en.close();
});

test('step-by-step explanation: walk through to the formula in every room', async ({ page }) => {
  for (const r of ['chaos', 'information', 'exploration']) {
    await page.goto('about:blank'); await open(page, `#/${r}/understand`);
    const card = page.locator('.story'), seen = new Set<string>();
    for (let i = 0; i < 5; i++) { seen.add((await card.locator('h3').textContent())!); if (i < 4) await b(page, 'Next step').click(); }
    expect(seen.size).toBe(5);
    await expect(card.locator('.katex').first()).toBeVisible();
    await b(page, 'From the beginning').click();
    await expect(card.locator('.fig, .say').first()).toBeVisible();
  }
});

test('reduced motion starts paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/chaos/play');
  await page.waitForTimeout(500);
  await expect(page.locator('.readouts b').first()).toHaveText('0.0 s');
});

test('without browser storage the museum still works and says so', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
  await open(page, '#/notebook');
  await expect(page.getByText('This browser is not storing the notebook')).toBeVisible();
});

const PAGES = ['#/', '#/notebook', ...['chaos', 'information', 'exploration'].flatMap((r) => ['play', 'understand', 'research'].map((m) => `#/${r}/${m}`))];
for (const lang of ['en', 'ja', 'zh']) test(`accessibility (axe, WCAG 2 A and AA) on every page: ${lang}`, async ({ browser }) => {
  const ctx = await browser.newContext({ locale: { en: 'en-US', ja: 'ja-JP', zh: 'zh-CN' }[lang], reducedMotion: 'reduce' }), page = await ctx.newPage(), bad: string[] = [];
  for (const h of PAGES) {
    await page.goto('about:blank'); await open(page, h); await page.waitForTimeout(200);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    r.violations.forEach((v) => bad.push(`${h} ${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} (${v.nodes[0].failureSummary?.split('\n')[1]})`));
  }
  await ctx.close(); expect(bad).toEqual([]);
});

for (const lang of ['ja-JP', 'zh-CN', 'en-US']) for (const [name, width, height] of [['phone', 360, 740], ['tablet', 820, 1100], ['desktop', 1440, 900]] as const) test(`no sideways scrolling: ${name}, ${lang}`, async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang }), page = await ctx.newPage(), bad: string[] = [];
  for (const h of PAGES) { await page.goto('about:blank'); await open(page, h); await page.waitForTimeout(150); const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (o > 0) bad.push(`${h}: ${o}px`); }
  await ctx.close(); expect(bad).toEqual([]);
});
