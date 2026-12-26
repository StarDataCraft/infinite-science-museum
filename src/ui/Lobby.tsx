import { useEffect, useMemo, useRef, useState } from 'react';
import { EXHIBITS, EXHIBIT_IDS } from '../content';
import { defaults } from '../engine/params';
import type { ExhibitId } from '../engine/record';
import { Rng } from '../engine/rng';
import * as I from '../models/information';
import * as B from '../models/bandit';
import * as P from '../models/pendulum';
import { Beliefs } from '../exhibits/ExploreRoom';
import { L, T, useApp, useCanvas, useFrame } from './core';

/* Each doorway shows the room's real model running, not a video. */
function ChaosDoor() {
  const { still } = useApp(), c = useMemo(() => ({ ...defaults(P.pendulumSpecs), th1: 132, th2: 95 }), []), N = 24;
  const fresh = () => Array.from({ length: N }, (_, i) => P.initialState(c, i * 0.01));
  const st = useRef({ y: fresh(), t: 0, tr: Array.from({ length: N }, () => [] as number[]) });
  const adv = (dt: number) => { const s = st.current; const n = Math.round(dt / 0.004); for (const y of s.y) for (let i = 0; i < n; i++) P.rk4Step(c, y, 0.004); s.t += dt; s.y.forEach((y, i) => { const p = s.tr[i]; p.push(Math.sin(y[0]) + Math.sin(y[1]), Math.cos(y[0]) + Math.cos(y[1])); if (p.length > 90) p.splice(0, 2); }); if (s.t > 22) st.current = { y: fresh(), t: 0, tr: Array.from({ length: N }, () => []) }; };
  const { ref, paint } = useCanvas((g, w, h) => {
    const k = Math.min(w / 4.2, h / 4.3), ox = w / 2, oy = h * 0.48; g.lineCap = 'round';
    st.current.y.forEach((y, i) => { const col = `hsl(${44 + (i / N) * 176} 74% 62%)`, p = st.current.tr[i]; g.strokeStyle = col; g.globalAlpha = 0.35; g.lineWidth = 1.2; g.beginPath(); for (let j = 0; j < p.length; j += 2) g.lineTo(ox + p[j] * k, oy + p[j + 1] * k); g.stroke();
      g.globalAlpha = 0.85; g.lineWidth = 1.6; const x1 = ox + Math.sin(y[0]) * k, y1 = oy + Math.cos(y[0]) * k, x2 = x1 + Math.sin(y[1]) * k, y2 = y1 + Math.cos(y[1]) * k; g.beginPath(); g.moveTo(ox, oy); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.fillStyle = col; g.beginPath(); g.arc(x2, y2, 4, 0, 7); g.fill(); }); g.globalAlpha = 1;
  });
  useEffect(() => { for (let i = 0; i < (still ? 700 : 560); i++) adv(0.016); paint(); /* start mid-motion */ // eslint-disable-next-line
  }, []);
  useFrame(!still, (dt) => { adv(dt); paint(); });
  return <canvas ref={ref} aria-hidden="true" />;
}
function InfoDoor() {
  const { still } = useApp(), bits = useMemo(() => I.pictureBits(I.CAT), []), t = useRef(still ? 0.6 : 0.2);
  const { ref, paint } = useCanvas((g, w, h) => {
    const N = 16, s = Math.min(w / (N + 2), h / (N + 4)), ox = (w - s * N) / 2, oy = (h - s * N) / 2, f = 0.5 - 0.5 * Math.cos(t.current), out = I.transmit(bits, f, 1, new Rng(12)).raw;
    for (let i = 0; i < N * N; i++) { const x = ox + (i % N) * s, y = oy + Math.floor(i / N) * s; g.fillStyle = out[i] ? '#E9B53A' : '#1D5A4B'; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * (out[i] ? 0.45 : 0.3), 0, 7); g.fill(); }
  });
  useEffect(() => { paint(); });
  useFrame(!still, (dt) => { t.current += dt * 0.35; paint(); });
  return <canvas ref={ref} aria-hidden="true" />;
}
function ExploreDoor() {
  const { still } = useApp(), c = useMemo(() => ({ ...defaults(B.banditSpecs), means: [0.3, 0.62, 0.45, 0.75, 0.5], horizon: 400 }), []), [s, setS] = useState(still ? 200 : 6), f = useRef(6), [seed, setSeed] = useState(3);
  useFrame(!still, (dt) => { f.current += dt * 22; if (f.current >= 400) { f.current = 0; setSeed(seed + 1); } if (Math.floor(f.current) !== s) setS(Math.floor(f.current)); });
  return <div className="doorbeliefs" aria-hidden="true"><Beliefs c={c} algo="thompson" seed={seed} step={s} height={300} /></div>;
}
const DOORS: Record<ExhibitId, () => React.ReactNode> = { chaos: ChaosDoor, information: InfoDoor, exploration: ExploreDoor };

export function Lobby() {
  return <main className="lobby" id="main">
    <div className="intro"><h1><T v={L('The Infinite Science Museum', 'むげん{科学館|かがくかん}', '无限科学博物馆')} /></h1>
      <p><T v={L('Three rooms are open. Everything inside is running for real, and you may touch all of it.', '3つの{部屋|へや}があいているよ。{中|なか}のものは、ぜんぶ{本当|ほんとう}に{動|うご}いている。どれでも、さわっていいよ。', '三个展厅已经开放。里面的一切都在真实运行，每一样都可以动手摸。')} /></p></div>
    <div className="doors">{EXHIBIT_IDS.map((id) => { const x = EXHIBITS[id], D = DOORS[id]; return <a key={id} className="door" data-room={id} href={`#/${id}/play`}><span className="opening"><D /></span><span className="plate"><strong><T v={x.name} /></strong><span><T v={x.teaser} /></span></span></a>; })}</div>
  </main>;
}
