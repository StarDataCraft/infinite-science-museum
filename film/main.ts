/**
 * "Almost the Same": a film drawn and scored from the museum's own models.
 * Nothing is keyframed except captions, transitions and the noise level.
 * window.film.draw(t) paints any moment, so frames can be rendered in any order.
 */
import '../src/styles/fonts.css';
import { defaults } from '../src/engine/params';
import { Rng } from '../src/engine/rng';
import * as B from '../src/models/bandit';
import * as I from '../src/models/information';
import * as P from '../src/models/pendulum';

const W = 1920, H = 1080, FPS = 30, SR = 48000;
const g = (document.getElementById('c') as HTMLCanvasElement).getContext('2d')!;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { const u = clamp(x); return u * u * (3 - 2 * u); };
const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

const T = { chaos: 4, go: 7, back: 24, again: 27, go2: 29.5, noise: 39.5, explore: 66, end: 95, stop: 101 };
const PLASTER = '#dfe5e4', INK = '#16211f', LIGHT = '#edf2f1', DIM = '#b9c9ca', GOLD = '#f0b429';
const ROOMS = [{ at: T.chaos, wall: '#1b3a5b', deep: '#0f2136' }, { at: T.noise, wall: '#17453a', deep: '#0d2a22' }, { at: T.explore, wall: '#5a2438', deep: '#32141f' }, { at: T.end, wall: '#c3cccb', deep: PLASTER }];

/* ---------- Act 1: 120 pendulums ---------- */
const N = 120, HZ = 120, pend = { ...defaults(P.pendulumSpecs) }, RUN1 = T.back - T.go, RUN2 = T.noise + 1 - T.go2;
const simulate = (deg: number, seconds: number) => {
  const n = Math.round(seconds * HZ) + 1, out = new Float32Array(n * N * 2);
  for (let i = 0; i < N; i++) {
    const y = P.initialState({ ...pend, th1: deg, th2: deg }, i * 0.001);
    for (let k = 0; k < n; k++) { out[(k * N + i) * 2] = y[0]; out[(k * N + i) * 2 + 1] = y[1]; for (let s = 0; s < 4; s++) P.rk4Step(pend, y, 1 / HZ / 4); }
  }
  return { n, out };
};
const wild = simulate(120, RUN1), calm = simulate(10, RUN2);
/** Which simulation, and which of its moments, is on screen at film time t. */
const chaosClock = (t: number) => t < T.again ? { d: wild, s: t < T.back ? Math.max(0, t - T.go) : RUN1 * (1 - ease(ramp(t, T.back, T.again))) } : { d: calm, s: Math.max(0, t - T.go2) };
const pose = (d: typeof wild, s: number, i: number): [number, number, number, number] => {
  const k = clamp(Math.floor(s * HZ), 0, d.n - 2), f = clamp(s * HZ - k), o = (k * N + i) * 2, q = o + N * 2;
  const a = d.out[o] + (d.out[q] - d.out[o]) * f, b = d.out[o + 1] + (d.out[q + 1] - d.out[o + 1]) * f;
  const x = Math.sin(a), y = Math.cos(a);
  return [x, y, x + Math.sin(b), y + Math.cos(b)];
};
function drawChaos(t: number) {
  const { d, s } = chaosClock(t), k = 205, cx = W / 2, cy = 455, still = t < T.go || (t >= T.again && t < T.go2);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = 'rgba(237,242,241,.09)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 2 * k, 0, 7); g.stroke();
  const rewind = t >= T.back && t < T.again;
  for (let i = N - 1; i >= 0; i--) {
    const h = 44 + (i / (N - 1)) * 176, p = pose(d, s, i);
    if (!still && !rewind) {
      g.strokeStyle = `hsla(${h},78%,62%,.13)`; g.lineWidth = 2.2; g.beginPath();
      for (let j = 0; j <= 26; j++) { const q = pose(d, Math.max(0, s - j * 0.028), i); g.lineTo(cx + q[2] * k, cy + q[3] * k); }
      g.stroke();
    }
    g.strokeStyle = `hsla(${h},74%,63%,.5)`; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + p[0] * k, cy + p[1] * k); g.lineTo(cx + p[2] * k, cy + p[3] * k); g.stroke();
    g.fillStyle = `hsl(${h},78%,64%)`; g.beginPath(); g.arc(cx + p[2] * k, cy + p[3] * k, 7, 0, 7); g.fill();
  }
  g.fillStyle = LIGHT; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.fill();
  note(rewind ? 'まきもどし ◀◀' : `${s.toFixed(1)} びょう`, 'seconds', rewind);
}
const note = (a: string, b: string, only = false) => { g.textAlign = 'right'; g.fillStyle = LIGHT; g.font = '700 40px "Zen Kaku Gothic New"'; g.fillText(a, W - 90, 120); if (!only) { g.fillStyle = DIM; g.font = '400 28px "Zen Kaku Gothic New"'; g.fillText(b, W - 90, 160); } };

/* ---------- Act 2: a picture in noise, read aloud column by column ---------- */
const cat = I.pictureBits(I.CAT), LOOP = 3.2, SWAP = T.noise + 22.4;
const flip = (t: number) => { const u = t - T.noise; return u < 9.6 ? 0.5 * ramp(u, 3.2, 9.6) : 0.5 + 0.5 * ramp(u, 12.8, 19.2); };
/** One seed throughout: a dot that has flipped stays flipped, so the noise only ever grows. */
const received = (f: number) => I.transmit(cat, f, 1, new Rng(12)).raw;
function drawNoise(t: number) {
  const f = flip(t), y = received(f), turn = ease(ramp(t, SWAP, SWAP + 0.9)), s = 44, x0 = W / 2 - 8 * s, y0 = 96, beat = Math.floor((((t - T.noise) % LOOP) / LOOP) * 16);
  for (let i = 0; i < 256; i++) {
    const c = i % 16, r = Math.floor(i / 16), on = turn > (c + 0.5) / 16 ? 1 - y[i] : y[i], play = c === beat && t >= T.noise + 0.4;
    g.fillStyle = on ? (play ? '#ffe08a' : '#e9b53a') : play ? '#2f8069' : '#1d5a4b';
    g.beginPath(); g.arc(x0 + (c + 0.5) * s, y0 + (r + 0.5) * s, s * (on ? 0.45 : 0.27), 0, 7); g.fill();
  }
  note(`まちがい ${Math.round(f * 100)}%`, 'dots flipped');
  const bits = I.bscCapacity(f), bx = 90, by = 96, bh = 704;
  g.fillStyle = 'rgba(237,242,241,.13)'; g.fillRect(bx, by, 26, bh); g.fillStyle = '#1fb0a0'; g.fillRect(bx, by + bh * (1 - bits), 26, bh * bits);
  g.textAlign = 'left'; g.fillStyle = LIGHT; g.font = '700 32px "Zen Kaku Gothic New"'; g.fillText('とどく じょうほう', bx + 48, by + 30); g.font = '700 52px "Zen Kaku Gothic New"'; g.fillText(bits.toFixed(2), bx + 48, by + 92); g.fillStyle = DIM; g.font = '400 26px "Zen Kaku Gothic New"'; g.fillText('bits per dot that get through', bx + 48, by + 134);
}

/* ---------- Act 3: 200 greedy fishers and 200 Thompson fishers in the same 200 lakes ---------- */
const M = 200, bandit = { ...defaults(B.banditSpecs), horizon: 500 }, BEST = bandit.means.indexOf(Math.max(...bandit.means)), K = bandit.means.length;
const crews = (['greedy', 'thompson'] as const).map((a) => Array.from({ length: M }, (_, i) => B.playEpisode(bandit, a, B.makeWorld(bandit, i + 1), i + 1).action));
const RUN3 = [T.explore + 4, T.end - 5] as const;
const stepAt = (t: number) => Math.min(499, Math.floor(499 * ramp(t, ...RUN3) ** 1.9));
const count = (c: number, s: number, k: number) => crews[c].reduce((n, a) => n + (a[s] === k ? 1 : 0), 0);
const place = (() => { const r = new Rng(77); return Array.from({ length: M }, () => { const a = r.next() * 6.283, d = Math.sqrt(r.next()); return [Math.cos(a) * d, Math.sin(a) * d]; }); })();
function drawExplore(t: number) {
  const names = [['よくばり', 'Greedy: always the best so far'], ['ためしながら', 'Thompson Sampling: keeps testing doubts']];
  for (const c of [0, 1]) {
    const ox = c ? W / 2 + 40 : 60, w = W / 2 - 100, pond = (k: number) => [ox + w * (k % 2 ? 0.74 : 0.26), 330 + 285 * Math.floor(k / 2)];
    g.textAlign = 'left'; g.fillStyle = LIGHT; g.font = '700 46px "Kaisei Tokumin"'; g.fillText(names[c][0], ox + 24, 110); g.fillStyle = DIM; g.font = '400 27px "Zen Kaku Gothic New"'; g.fillText(names[c][1], ox + 24, 152);
    for (let k = 0; k < K; k++) {
      const [x, y] = pond(k), best = k === BEST, show = ramp(t, RUN3[1] - 1, RUN3[1]);
      g.fillStyle = '#1c5a73'; g.beginPath(); g.ellipse(x, y, 188, 112, 0, 0, 7); g.fill(); g.fillStyle = '#2a7b96'; g.beginPath(); g.ellipse(x, y - 5, 178, 101, 0, 0, 7); g.fill();
      if (best) { g.strokeStyle = GOLD; g.lineWidth = 6; g.beginPath(); g.ellipse(x, y, 192, 116, 0, 0, 7); g.stroke(); }
      if (show > 0) { g.globalAlpha = show; g.textAlign = 'center'; g.fillStyle = LIGHT; g.font = '700 28px "Zen Kaku Gothic New"'; g.fillText(`つれる わりあい ${Math.round(bandit.means[k] * 100)}%`, x, y + 151); g.globalAlpha = 1; }
    }
    // Each dot glides between its own real choices; the average over a few frames is only for the eye.
    const started = t >= RUN3[0];
    for (let i = 0; i < M; i++) {
      let x = 0, y = 0, n = 0;
      if (!started) { x = ox + w / 2 + place[i][0] * 60; y = 474 + place[i][1] * 38; n = 1; }
      else for (let j = 0; j < 8; j++) { const q = t - j * 0.03; if (q < RUN3[0]) { x += ox + w / 2 + place[i][0] * 60; y += 474 + place[i][1] * 38; } else { const [a, b] = pond(crews[c][i][stepAt(q)]); x += a + place[i][0] * 158; y += b - 5 + place[i][1] * 82; } n++; }
      const inBest = started && crews[c][i][stepAt(t)] === BEST;
      g.fillStyle = inBest ? GOLD : '#e8eef0'; g.beginPath(); g.arc(x / n, y / n, 7, 0, 7); g.fill();
    }
    if (started) { g.textAlign = 'right'; g.fillStyle = GOLD; g.font = '700 58px "Zen Kaku Gothic New"'; g.fillText(`${count(c, stepAt(t), BEST)}`, ox + w - 92, 122); g.fillStyle = LIGHT; g.font = '400 30px "Zen Kaku Gothic New"'; g.fillText('/ 200', ox + w - 8, 122); }
  }
}

/* ---------- Captions ---------- */
type Cap = [number, number, string, string, string];
const greedyEnd = count(0, 499, BEST), clever = count(1, 499, BEST);
const CAPS: Cap[] = [
  [T.chaos + 0.5, T.go + 0.6, 'ふりこが 120こ。はじまりは 0.001° ずつ ちがう。', '120 pendulums, each starting 0.001° from the next.', '120 个双摆，起始角度依次只差 0.001°。'],
  [T.go + 1.2, T.go + 5, 'まだ ひとつに みえる。', 'They still look like one.', '看起来还是同一个。'],
  [T.go + 10, T.back - 0.3, 'きまりは ぜんぶ おなじ なのに。', 'Every one of them obeys the same rules.', '它们遵守完全相同的规则。'],
  [T.again + 0.2, T.go2 + 1.5, 'こんどは、10° から ちいさく。', 'Now a small swing, from 10°.', '这次从 10° 轻轻放开。'],
  [T.go2 + 3, T.noise - 0.2, 'おなじ きかい。でも、はなれない。', 'The same machine. This time they stay together.', '同样的机器，这次却没有散开。'],
  [T.noise + 0.6, T.noise + 5, 'えを おくる。とちゅうで、てんが うらがえる。', 'Send a picture. On the way, dots get flipped.', '传送一幅画，途中有些点被翻转。'],
  [T.noise + 9.6, T.noise + 12.8, 'はんぶん まちがうと、なにも わからない。', 'Half wrong, and the picture is gone.', '错了一半，画就完全认不出了。'],
  [T.noise + 13.4, T.noise + 18.4, 'もっと まちがうと？', 'And if even more are wrong?', '如果错得更多呢？'],
  [T.noise + 19.2, T.noise + 22.2, 'ぜんぶ まちがい。', 'Every dot is wrong.', '每一个点都错了。'],
  [T.noise + 23, T.explore - 0.2, 'うらがえせば、ぜんぶ もどる。', 'Swap the colours, and nothing was lost.', '颜色一反转，什么都没有丢。'],
  [T.explore + 0.6, RUN3[0], 'きんいろの いけが、いちばん つれる。でも だれも しらない。', 'The pond ringed in gold is the best. None of them knows it.', '金圈的池塘最容易钓到鱼，但他们谁也不知道。'],
  [RUN3[0] + 1.5, RUN3[0] + 7, 'ひだりと みぎは、おなじ いけ、おなじ うん。', 'Left and right: the same ponds, the same luck.', '左右两边：同样的池塘，同样的运气。'],
  [RUN3[1] - 0.2, T.end - 0.2, `さいごに いちばんの いけに いたのは、${greedyEnd}にんと ${clever}にん。`, `In the best pond at the end: ${greedyEnd} and ${clever} of 200.`, `最后留在最好池塘的：左边 ${greedyEnd} 人，右边 ${clever} 人。`],
  [T.end + 1, T.stop, 'ほんとうかな？ じぶんで たしかめよう。', 'Is it true? Check it yourself.', '是真的吗？自己动手验证吧。'],
];
function caption(t: number) {
  for (const [a, b, ja, en] of CAPS) {
    if (t < a || t > b || a >= T.end) continue;
    g.globalAlpha = Math.min(ramp(t, a, a + 0.35), 1 - ramp(t, b - 0.3, b)); g.textAlign = 'center';
    g.fillStyle = LIGHT; g.font = '700 50px "Kaisei Tokumin"'; g.fillText(ja, W / 2, 972); g.fillStyle = DIM; g.font = '400 31px "Zen Kaku Gothic New"'; g.fillText(en, W / 2, 1026); g.globalAlpha = 1;
  }
}

/* ---------- Rooms joined by doorways ---------- */
function nested(cx: number, base: number, s: number) { [['#1b3a5b', 36, 35], ['#17614c', 24, 28], ['#8a3350', 13, 22], [GOLD, 6, 16]].forEach(([c, w, h]) => { g.fillStyle = c as string; g.fillRect(cx - ((w as number) * s) / 2, base - (h as number) * s, (w as number) * s, (h as number) * s); }); }
function titleCard() {
  g.fillStyle = PLASTER; g.fillRect(0, 0, W, H); g.fillStyle = '#b9c3c2'; g.fillRect(0, 820, W, H - 820); nested(1440, 820, 17);
  g.textAlign = 'left'; g.fillStyle = INK; g.font = '700 124px "Kaisei Tokumin"'; g.fillText('ほとんど おなじ', 130, 480); g.font = '700 62px "Kaisei Tokumin"'; g.fillText('Almost the Same', 138, 590); g.fillStyle = '#465552'; g.font = '400 32px "Zen Kaku Gothic New"'; g.fillText('むげんかがくかん  The Infinite Science Museum', 140, 740);
}
function endCard(t: number) {
  g.fillStyle = PLASTER; g.fillRect(0, 0, W, H); g.fillStyle = '#b9c3c2'; g.fillRect(0, 820, W, H - 820); nested(W / 2, 820, 13);
  g.globalAlpha = ramp(t, T.end + 1, T.end + 1.6); g.textAlign = 'center'; g.fillStyle = INK; g.font = '700 74px "Kaisei Tokumin"'; g.fillText('ほんとうかな？ じぶんで たしかめよう。', W / 2, 190); g.font = '700 44px "Kaisei Tokumin"'; g.fillText('Is it true? Check it yourself.', W / 2, 265);
  g.fillStyle = '#26332f'; g.font = '400 28px "Zen Kaku Gothic New"'; g.fillText('じっけんの うごきと おとは、シミュレーションの データから つくりました。', W / 2, 920); g.fillText('The motion and sound of each experiment come from simulation data.', W / 2, 966); g.globalAlpha = 1;
}
const scene = (i: number, t: number) => { if (i < 0) return titleCard(); if (i === 3) return endCard(t); g.fillStyle = ROOMS[i].deep; g.fillRect(0, 0, W, H); [drawChaos, drawNoise, drawExplore][i](t); caption(t); };
const DOOR = 1.1;
export function draw(t: number) {
  g.globalAlpha = 1;
  let i = -1; ROOMS.forEach((r, k) => { if (t >= r.at) i = k; });
  const next = ROOMS[i + 1], u = next ? ease(ramp(t, next.at - DOOR / 2, next.at + DOOR / 2)) : 0, came = i >= 0 ? ease(ramp(t, ROOMS[i].at - DOOR / 2, ROOMS[i].at + DOOR / 2)) : 1;
  const from = came < 1 ? i - 1 : i, to = came < 1 ? i : i + 1, p = came < 1 ? came : u;
  scene(from, t);
  if (p > 0 && to < ROOMS.length) {
    // The next room is seen through a doorway in its own wall colour, which grows until we are inside.
    const wd = W * 1.06 * p, hd = H * 1.06 * p, mid = to === 0 ? 1440 + (W / 2 - 1440) * p : W / 2, base = to === 0 ? 820 + (H * 1.06 - 820) * p : H + H * 0.06 * p, x = mid - wd / 2, y = base - hd, b = 46 * (1 - p) + 8;
    g.fillStyle = ROOMS[to].wall; g.fillRect(x - b, y - b, wd + 2 * b, hd + 2 * b);
    g.save(); g.beginPath(); g.rect(x, y, wd, hd); g.clip(); scene(to, Math.max(t, ROOMS[to].at)); g.restore();
  }
}

/* ---------- Sound, computed from the same data ---------- */
function score(): string {
  const n = T.stop * SR, L = new Float32Array(n), R = new Float32Array(n);
  // Act 1: one voice per pendulum. Right = higher, down = lower; position also sets the stereo place.
  { const a = Math.round((T.go - 2.6) * SR), b = Math.round((T.noise + 0.5) * SR), ph = new Float64Array(N), HOP = 240, f0 = new Float64Array(N), f1 = new Float64Array(N), pan = new Float64Array(N); let norm = N / 1.4;
    const freq = (t: number, set: Float64Array) => { const { d, s } = chaosClock(t); for (let i = 0; i < N; i++) { const q = pose(d, s, i); set[i] = 196 * 2 ** (0.55 * q[2] - 0.35 * q[3]); pan[i] = 0.5 + q[2] * 0.2; } };
    freq(a / SR, f1);
    for (let k = a; k < b; k += HOP) { f0.set(f1); freq((k + HOP) / SR, f1); const l = new Float64Array(HOP), r = new Float64Array(HOP);
      for (let i = 0; i < N; i++) { let p = ph[i]; const df = (f1[i] - f0[i]) / HOP, gl = Math.cos(pan[i] * 1.5708), gr = Math.sin(pan[i] * 1.5708); for (let j = 0; j < HOP; j++) { p += (6.283185307 * (f0[i] + df * j)) / SR; const s = Math.sin(p) + 0.28 * Math.sin(2 * p) + 0.1 * Math.sin(3 * p); l[j] += s * gl; r[j] += s * gr; } ph[i] = p % 6.283185307; }
      let e = 0; for (let j = 0; j < HOP; j++) e += l[j] ** 2 + r[j] ** 2; const want = Math.max(6, Math.sqrt(e / HOP / 2)), was = norm; norm += (want - norm) * 0.12; // steady loudness, so unison and spread are heard as texture, not volume
      for (let j = 0; j < HOP && k + j < n; j++) { const t = (k + j) / SR, env = 0.105 * Math.min(ramp(t, T.go - 2.6, T.go - 1.4), 1 - ramp(t, T.noise - 1, T.noise + 0.5)) * (1 - 0.35 * ramp(t, T.back, T.back + 0.3) * (1 - ramp(t, T.again, T.again + 1))), q = was + ((norm - was) * j) / HOP; L[k + j] += (env * l[j]) / q; R[k + j] += (env * r[j]) / q; } } }
  const pluck = (at: number, f: number, amp: number, pan: number, len = 1.1) => { const s0 = Math.round(at * SR), m = Math.round(len * SR), gl = Math.cos(pan * 1.5708) * amp, gr = Math.sin(pan * 1.5708) * amp; for (let j = 0; j < m && s0 + j < n; j++) { const t = j / SR, e = Math.min(1, t / 0.004) * Math.exp(-t * 4.6), v = e * (Math.sin(6.283185 * f * t) + 0.35 * Math.sin(12.56637 * f * t) * Math.exp(-t * 6)); L[s0 + j] += v * gl; R[s0 + j] += v * gr; } };
  // Act 2: the picture is a music box. Columns are beats, rows are notes of a pentatonic scale.
  { const scale = [0, 2, 4, 7, 9], note2 = (r: number) => { const q = 15 - r; return 164.81 * 2 ** ((scale[q % 5] + 12 * Math.floor(q / 5)) / 12); };
    for (let k = 0; ; k++) { const at = T.noise + 0.8 + (k * LOOP) / 16; if (at >= T.explore - 0.4) break; const y = received(flip(at)), c = Math.floor((((at - T.noise) % LOOP) / LOOP) * 16 + 1e-6), on: number[] = []; for (let r = 0; r < 16; r++) if ((ramp(at, SWAP, SWAP + 0.9) >= 1 ? 1 - y[r * 16 + c] : y[r * 16 + c]) === 1) on.push(r); on.forEach((r) => pluck(at, note2(r), 0.085 / Math.sqrt(on.length + 1), 0.2 + (0.6 * c) / 15)); } }
  // Act 3: each pond is a note, as loud as its crowd. Left ear greedy, right ear Thompson. The best pond is the high clear one.
  { const F = [174.61, 233.08, 698.46, 207.65], ph = new Float64Array(8), lv = new Float64Array(8), a = Math.round((T.explore + 0.8) * SR), b = Math.round((T.end + 1.2) * SR); let tgt = new Array(8).fill(0);
    for (let k = a; k < b && k < n; k++) { const t = k / SR; if ((k - a) % 960 === 0) tgt = t < RUN3[0] ? new Array(8).fill(0.25) : Array.from({ length: 8 }, (_, i) => count(i >> 2, stepAt(t), i & 3) / M); const env = 0.11 * Math.min(ramp(t, T.explore + 0.8, T.explore + 2.5), 1 - ramp(t, T.end - 0.8, T.end + 1.2)); for (let i = 0; i < 8; i++) { lv[i] += (tgt[i] - lv[i]) * 0.0002; ph[i] += (6.283185307 * F[i & 3]) / SR; const v = env * lv[i] * (Math.sin(ph[i]) + 0.3 * Math.sin(2 * ph[i])); if (i < 4) { L[k] += v; R[k] += v * 0.25; } else { R[k] += v; L[k] += v * 0.25; } } } }
  // The closing chord is the museum's three rooms sounding together.
  [174.61, 261.63, 349.23, 523.25, 698.46].forEach((f, i) => pluck(T.end + 1 + i * 0.16, f, 0.07, 0.25 + i * 0.12, 4.5));
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = 0.8 / peak, buf = new Int16Array(n * 2); for (let i = 0; i < n; i++) { buf[2 * i] = L[i] * k * 32767; buf[2 * i + 1] = R[i] * k * 32767; }
  const u = new Uint8Array(buf.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
}

const film = { fps: FPS, frames: T.stop * FPS, times: T, caps: CAPS, results: { greedyEnd, clever }, frame: (i: number, q = 0.93) => { draw(i / FPS); return g.canvas.toDataURL('image/jpeg', q).slice(23); }, score, ready: Promise.all(['700 50px "Kaisei Tokumin"', '400 30px "Zen Kaku Gothic New"', '700 30px "Zen Kaku Gothic New"'].map((f) => document.fonts.load(f, 'あA1'))) };
declare global { interface Window { film: typeof film } }
window.film = film;
if (!navigator.webdriver) void film.ready.then(() => { const t0 = performance.now(); const loop = () => { draw(((performance.now() - t0) / 1000) % T.stop); requestAnimationFrame(loop); }; loop(); });
