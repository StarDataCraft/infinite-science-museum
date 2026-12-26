import { useEffect, useMemo, useState } from 'react';
import { Rng } from '../engine/rng';
import { makeRecord, type ExperimentRecord } from '../engine/record';
import type { Bi } from '../content/types';
import * as I from '../models/information';
import { C as INK, LineChart } from '../ui/Chart';
import { canvasFont, Choices, L, RunButton, Slider, T, useApp, useCanvas, useFrame, useJob, useT, type Lang, type RoomProps } from '../ui/core';
import { RecordBar } from '../ui/panels';

const S = I.infoSpecs;
type Props = RoomProps<I.InfoConfig>;
const PHRASE: Record<Lang, string> = { en: I.infoSpecs.phrase.def, ja: 'つきはうみをひき、うみはつきをおぼえている', zh: '月亮牵引着大海，大海记得月亮' };
const f2 = (v: number) => v.toFixed(2), f3 = (v: number) => v.toFixed(3), pct = (v: number) => `${Math.round(v * 100)}%`;
const BENCHES: { v: I.InfoConfig['bench']; label: Bi }[] = [
  { v: 'channel', label: L('Noisy Channel', 'ざあざあ{通信|つうしん}', '噪声信道') }, { v: 'source', label: L('Surprise Machine', 'びっくりマシン', '惊讶机器') },
  { v: 'pair', label: L('Pair', 'ペア', '成对') }, { v: 'meaning', label: L('Meaning', '{意味|いみ}', '意义') },
];

export function InfoRoom(p: Props) {
  const { config: c, patch, mode } = p;
  const Bench = { source: Source, channel: Channel, pair: Pair, meaning: Meaning }[c.bench];
  return <>
    <div className="benchtabs" id="bench"><Choices hideLabel label={L('Bench', '{台|だい}', '实验台')} value={c.bench} onChange={(bench) => patch({ bench })} options={BENCHES} /></div>
    <Bench {...p} />
    {mode === 'research' && <>{c.bench === 'source' && <SamplingStudy {...p} />}{c.bench === 'pair' && <MiStudy {...p} />}{c.bench === 'meaning' && <JunkStudy {...p} />}</>}
  </>;
}

const SHAPES = ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M4 4h16v16H4z', 'M12 3l10 18H2z', 'M12 2l10 10-10 10L2 12z', 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', 'M12 2l3 7 7 .6-5.3 4.7L18.300 22 12 18l-6.300 4 1.600-7.700L2 9.600 9 9z', 'M3 9h18v6H3z', 'M12 21C2 13 3 4 8 4c2 0 3 1 4 3 1-2 2-3 4-3 5 0 6 9-4 17z'];
const SHAPE_NAME = [L('circle', 'まる', '圆形'), L('square', 'しかく', '方形'), L('triangle', 'さんかく', '三角形'), L('diamond', 'ひしがた', '菱形'), L('cross', 'じゅうじ', '十字'), L('star', 'ほし', '星形'), L('bar', 'ぼう', '横条'), L('heart', 'ハート', '心形')];

function Source({ config: c, patch, mode, onSave }: Props) {
  const t = useT(), p = useMemo(() => I.normalize(c.weights), [c.weights]), h = I.entropy(p), k = p.length;
  const key = JSON.stringify([c.weights, c.seed]);
  const [st, setSt] = useState<{ key: string; xs: number[]; rng: Rng }>(() => ({ key, xs: [], rng: new Rng(c.seed) })), [run, setRun] = useState(false);
  const xs = st.key === key ? st.xs : [];
  useEffect(() => { if (st.key !== key) setSt({ key, xs: [], rng: new Rng(c.seed) }); }, [key, st.key, c.seed]);
  const draw = (n: number) => setSt((s) => { const b = s.key === key ? s : { key, xs: [], rng: new Rng(c.seed) }; return { ...b, xs: [...b.xs, ...Array.from({ length: n }, () => b.rng.categorical(p))].slice(0, 20000) }; });
  const [acc, setAcc] = useState(0);
  useFrame(run, (dt) => { const a = acc + dt; if (a > 0.12) { draw(1); setAcc(0); } else setAcc(a); });
  const counts = I.countSymbols(xs, k), avg = xs.length ? xs.reduce((s, x) => s + I.surprisal(p[x]), 0) / xs.length : NaN, top = Math.max(4, ...p.filter((x) => x > 0).map(I.surprisal));
  const { ref, paint } = useCanvas((g, w, hh) => {
    const bw = 30, n = Math.floor((w - 20) / bw), tail = xs.slice(-n), Y = (v: number) => hh - 26 - (v / top) * (hh - 82);
    g.font = canvasFont(13);
    tail.forEach((x, i) => {
      const v = I.surprisal(p[x]), px = 10 + i * bw, y = Y(v), last = i === tail.length - 1;
      g.fillStyle = last ? '#F0B429' : 'rgba(201,143,0,.55)';
      g.fillRect(px + 2, y, bw - 4, Math.max(2, hh - 26 - y));
      g.save(); g.translate(px + bw / 2 - 9, y - 23); g.scale(0.75, 0.75); g.fillStyle = INK.ink; g.fill(new Path2D(SHAPES[x])); g.restore();
    });
    g.strokeStyle = 'rgba(237,242,241,.3)'; g.beginPath(); g.moveTo(10, hh - 26); g.lineTo(w - 10, hh - 26); g.stroke();
    g.setLineDash([7, 5]); g.strokeStyle = INK.teal; g.lineWidth = 2; g.beginPath(); g.moveTo(10, Y(h)); g.lineTo(w - 10, Y(h)); g.stroke(); g.setLineDash([]);
    const lab = `${t(L('entropy = average surprise', 'エントロピー ＝ おどろきの{平均|へいきん}', '熵 = 平均的惊讶'))}: ${f2(h)}`, tw = g.measureText(lab).width;
    g.setLineDash([7, 5]); g.beginPath(); g.moveTo(w - tw - 52, 16); g.lineTo(w - tw - 22, 16); g.stroke(); g.setLineDash([]); g.fillStyle = INK.ink; g.fillText(lab, w - tw - 14, 20);
    if (!xs.length) { g.fillStyle = INK.dim; g.font = canvasFont(16); g.fillText(t(L('Press “Draw one”', '「1{回|かい}ひく」をおしてね', '按“抽一次”')), 18, 60); }
  });
  useEffect(() => { paint(); });
  const set = (i: number, v: number) => patch({ weights: c.weights.map((w, j) => (j === i ? v : w)) });
  const rec = (): ExperimentRecord => makeRecord({ exhibit: 'information', experiment: 'source-sample', kind: 'stochastic', method: 'Independent draws by inverse CDF; plug-in and Miller–Madow entropy', seeds: [c.seed], config: c, settings: { draws: xs.length }, summary: { entropy_bits: h, average_surprise_bits: Number.isFinite(avg) ? avg : null, plugin_entropy_bits: xs.length ? I.plugin(counts) : null, miller_madow_bits: xs.length ? I.millerMadow(counts) : null }, columns: ['symbol', 'probability', 'surprise_bits', 'count'], rows: p.map((x, i) => [SHAPE_NAME[i].en, x, x > 0 ? I.surprisal(x) : null, counts[i]]) });
  return <section className="bench">
    <div className="stage"><canvas ref={ref} className="wide" role="img" aria-label={t(L(`Tower of surprise for each draw. Entropy ${f2(h)} bits.`, `ひくたびに{出|で}る「おどろきの{塔|とう}」。エントロピー ${f2(h)} ビット。`, `每次抽取的惊讶之塔。熵为 ${f2(h)} 比特。`))} />
      <div className="transport"><button type="button" className="primary" onClick={() => draw(1)}><T v={L('Draw one', '1{回|かい}ひく', '抽一次')} /></button><button type="button" onClick={() => setRun(!run)}><T v={run ? L('Stop', 'とめる', '停止') : L('Keep drawing', 'どんどんひく', '连续抽')} /></button><button type="button" className="quiet" onClick={() => draw(1000)}>+1000</button>
        <button type="button" className="quiet" onClick={() => patch({ seed: (c.seed + 1) % 1000000 })}><T v={L('New luck', '{別|べつ}の{運|うん}', '换个运气')} /></button></div></div>
    <div className="rail">
      <div className="readouts"><div><span><T v={L('Average surprise so far', 'ここまでのおどろきの{平均|へいきん}', '目前的平均惊讶')} /></span><b>{Number.isFinite(avg) ? f2(avg) : '…'}</b></div><div><span><T v={L('Entropy (theory)', 'エントロピー（{理論|りろん}）', '熵（理论值）')} /></span><b>{f2(h)}</b></div><div><span><T v={L('Draws', 'ひいた{数|かず}', '抽取次数')} /></span><b>{xs.length}</b></div></div>
      <div className="symbols">{p.map((x, i) => <div key={i} className="symbol"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={SHAPES[i]} fill="currentColor" /></svg>
        <input type="range" min={0} max={100} step={1} value={c.weights[i]} aria-label={t(L(`Chance of ${SHAPE_NAME[i].en}`, `${SHAPE_NAME[i].ja}の{出|で}やすさ`, `${SHAPE_NAME[i].zh}出现的机会`))} aria-valuetext={pct(x)} style={{ '--fill': `${c.weights[i]}%` } as React.CSSProperties} onChange={(e) => set(i, Number(e.target.value))} />
        <b>{(x * 100).toFixed(mode === 'research' ? 1 : 0)}%</b><small>{x > 0 ? f2(I.surprisal(x)) : '–'}</small></div>)}
        <p className="fine"><T v={L('Right-hand number: surprise in bits when that shape appears.', '{右|みぎ}の{数字|すうじ}：その{形|かたち}が{出|で}たときのおどろき（ビット）', '右边的数字：出现该形状时的惊讶（比特）。')} /></p></div>
      <div className="bar"><button type="button" className="quiet" disabled={k >= 8} onClick={() => patch({ weights: [...c.weights, 20] })}><T v={L('Add a shape', '{形|かたち}をふやす', '增加形状')} /></button><button type="button" className="quiet" disabled={k <= 2} onClick={() => patch({ weights: c.weights.slice(0, -1) })}><T v={L('Remove a shape', '{形|かたち}をへらす', '减少形状')} /></button></div>
      <div className="bar"><button type="button" onClick={() => patch({ weights: c.weights.map(() => 50) })}><T v={L('All equal', 'ぜんぶ{同|おな}じ', '全都一样多')} /></button><button type="button" onClick={() => patch({ weights: c.weights.map((_, i) => (i ? 1 : 100)) })}><T v={L('Almost always the same', 'ほとんど{同|おな}じ{形|かたち}', '几乎总是同一种')} /></button></div>
      {xs.length > 0 && mode !== 'play' && <Lazy make={rec} onSave={onSave} k={`${key}${xs.length}`} />}
    </div>
  </section>;
}

function Lazy({ make, onSave, k }: { make(): ExperimentRecord; onSave: Props['onSave']; k: string }) {
  const [r, setR] = useState<{ k: string; rec: ExperimentRecord } | null>(null);
  return r && r.k === k ? <RecordBar record={r.rec} onSave={onSave} /> : <div className="bar"><button type="button" onClick={() => setR({ k, rec: make() })}><T v={L('Record this result', 'この{結果|けっか}を{記録|きろく}する', '记录这个结果')} /></button></div>;
}

function Picture({ bits, label, onPaint, marks, invert }: { bits: ArrayLike<number>; label: Bi; onPaint?(i: number, v: number): void; marks?: ArrayLike<number>; invert?: boolean }) {
  const t = useT(), N = I.PICTURE_N, [pen, setPen] = useState<number | null>(null), [cur, setCur] = useState<number | null>(null);
  const { ref, paint } = useCanvas((g, w, h) => {
    const s = w / N;
    for (let i = 0; i < N * N; i++) {
      const x = (i % N) * s, y = Math.floor(i / N) * s;
      g.fillStyle = (invert ? 1 - bits[i] : bits[i]) ? '#10201B' : '#EAF1EC'; g.fillRect(x, y, s + 0.5, s + 0.5);
      if (marks && marks[i] !== bits[i]) { g.fillStyle = INK.gold; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * 0.17, 0, 7); g.fill(); }
    }
    if (cur !== null) { g.strokeStyle = INK.gold; g.lineWidth = 3; g.strokeRect((cur % N) * s + 1.5, Math.floor(cur / N) * s + 1.5, s - 3, s - 3); }
    void h;
  });
  useEffect(() => { paint(); });
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(), f = (a: number, b: number) => Math.min(N - 1, Math.max(0, Math.floor((a / b) * N))); return f(e.clientY - r.top, r.height) * N + f(e.clientX - r.left, r.width); };
  return <figure className="picture"><canvas ref={ref} className="square" role={onPaint ? 'application' : 'img'} aria-label={t(label) + (onPaint ? `. ${t(L('Arrow keys move, Space paints.', '{矢印|やじるし}キーで{動|うご}き、スペースでぬる。', '方向键移动，空格键涂色。'))}` : '')} tabIndex={onPaint ? 0 : undefined} style={onPaint ? { touchAction: 'none', cursor: 'crosshair' } : undefined}
    onPointerDown={onPaint && ((e) => { e.currentTarget.setPointerCapture(e.pointerId); const i = at(e), v = 1 - bits[i]; setPen(v); setCur(null); onPaint(i, v); })}
    onPointerMove={onPaint && ((e) => { if (pen !== null) { const i = at(e); if (bits[i] !== pen) onPaint(i, pen); } })} onPointerUp={() => setPen(null)} onPointerCancel={() => setPen(null)} onBlur={() => setCur(null)}
    onKeyDown={onPaint && ((e) => {
      const d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N } as Record<string, number>)[e.key], i = cur ?? 0;
      if (d) { e.preventDefault(); const n = i + d; if (cur === null) setCur(0); else if (n >= 0 && n < N * N && (Math.abs(d) > 1 || Math.floor(n / N) === Math.floor(i / N))) setCur(n); }
      if (e.key === ' ') { e.preventDefault(); setCur(i); onPaint(i, 1 - bits[i]); }
    })} /><figcaption><T v={label} /></figcaption></figure>;
}

function Channel({ config: c, patch, mode, onSave }: Props) {
  const bits = useMemo(() => I.pictureBits(c.picture), [c.picture]), rep = Number(c.repeat), [inv, setInv] = useState(false), [marks, setMarks] = useState(false);
  // Same seed while the slider moves, so each dot flips once and stays flipped: the noise visibly grows.
  const out = useMemo(() => I.transmit(bits, c.flip, rep, new Rng(c.seed)), [bits, c.flip, rep, c.seed]);
  const ink = bits.reduce((a, b) => a + b, 0) / bits.length, wrong = (y: Uint8Array) => bits.reduce((s, b, i) => s + (b ^ y[i]), 0) / bits.length;
  const theory = I.bscInfo(ink, c.flip), seen = I.pairedInfo(bits, out.raw).mi;
  const curve = useMemo(() => { const x = Array.from({ length: 101 }, (_, i) => i / 100); return { x, y: x.map(I.bscCapacity) }; }, []);
  const rec = (): ExperimentRecord => makeRecord({ exhibit: 'information', experiment: 'channel', kind: 'stochastic', method: `Binary symmetric channel, ${rep}× repetition with majority vote`, seeds: [c.seed], config: c, settings: {}, summary: { ink_fraction: ink, flip_probability: c.flip, wrong_on_arrival: wrong(out.raw), wrong_after_vote: wrong(out.decoded), theory_wrong_after_vote: I.majorityError(c.flip, rep), info_theory_bits_per_dot: theory, info_observed_bits_per_dot: seen, capacity_bits: I.bscCapacity(c.flip) }, columns: ['pixel', 'sent', 'received_first_copy', 'decoded'], rows: Array.from(bits, (b, i) => [i, b, out.raw[i], out.decoded[i]]) });
  return <><section className="bench channel"><div className="stage">
    <div className="pictures"><Picture bits={bits} label={L('Your picture: draw here', 'きみの{絵|え}：ここにかこう', '你的画：在这里画')} onPaint={(i, v) => { const s = Array.from(bits); s[i] = v; patch({ picture: s.join('') }); }} />
      <Picture bits={out.raw} marks={marks ? bits : undefined} invert={inv} label={L('What arrives', '{届|とど}いた{絵|え}', '收到的画')} />
      {rep > 1 && <Picture bits={out.decoded} marks={marks ? bits : undefined} invert={inv} label={L(`Repaired by a vote of ${rep}`, `${rep}{回|かい}の{多数決|たすうけつ}でなおした{絵|え}`, `用 ${rep} 次投票修复`)} />}</div>
    <div className="transport"><button type="button" className="primary" onClick={() => patch({ seed: (c.seed + 1) % 1000000 })}><T v={L('Send again', 'もう{一度|いちど}{送|おく}る', '再发一次')} /></button><button type="button" aria-pressed={inv} onClick={() => setInv(!inv)}><T v={L('Swap black and white on arrival', '{届|とど}いた{絵|え}の{白黒|しろくろ}を{逆|ぎゃく}に', '收到后黑白对调')} /></button><button type="button" className="quiet" aria-pressed={marks} onClick={() => setMarks(!marks)}><T v={L('Mark wrong dots', 'まちがいに{印|しるし}', '标出错误的点')} /></button></div></div>
    <div className="rail"><Slider exact={mode === 'research'} label={L('Noise: chance each dot flips', '{雑音|ざつおん}：{点|てん}がひっくり{返|かえ}る{確率|かくりつ}', '噪声：每个点翻转的概率')} spec={S.flip} value={c.flip} format={pct} onChange={(flip) => patch({ flip })} />
      <Choices label={L('Send every dot', 'それぞれの{点|てん}を{送|おく}る{回数|かいすう}', '每个点发送')} value={c.repeat} onChange={(repeat) => patch({ repeat })} options={S.repeat.options.map((v) => ({ v, label: v === '1' ? L('Once', '1{回|かい}', '一次') : L(`${v} times`, `${v}{回|かい}`, `${v} 次`) }))} />
      <div className="readouts"><div><span><T v={L('Wrong dots', 'まちがった{点|てん}', '错误的点')} /></span><b>{pct(wrong(out.raw))}</b></div>{rep > 1 && <div><span><T v={L('Wrong after the vote', '{多数決|たすうけつ}のあと', '投票后仍错')} /></span><b>{pct(wrong(out.decoded))}</b></div>}<div><span><T v={L('Can get through, per dot', '{届|とど}けられる{情報|じょうほう}（1{点|てん}）', '每个点能传过的信息')} /></span><b>{f2(I.bscCapacity(c.flip))} <small><T v={L('bits', 'ビット', '比特')} /></small></b></div></div>
      <div className="bar"><button type="button" className="quiet" onClick={() => patch({ picture: I.ROCKET })}><T v={L('Rocket', 'ロケット', '火箭')} /></button><button type="button" className="quiet" onClick={() => patch({ picture: I.CAT })}><T v={L('Cat', 'ねこ', '小猫')} /></button><button type="button" className="quiet" onClick={() => patch({ picture: '0'.repeat(256) })}><T v={L('Blank', 'まっしろ', '空白')} /></button></div>
      {mode !== 'play' && <><p className="note"><T v={L(`This picture is ${pct(ink)} black, so each dot can carry at most ${f2(I.h2(ink))} bits. Theory says ${f3(theory)} bits per dot survive; the ${bits.length} dots you see give an estimate of ${f3(seen)}, which runs slightly high on small samples.`, `この{絵|え}は${pct(ink)}が{黒|くろ}。1{点|てん}で{運|はこ}べるのは{最大|さいだい}${f2(I.h2(ink))}ビット。{理論|りろん}では${f3(theory)}ビットが{残|のこ}り、いま{見|み}えている${bits.length}{点|てん}からの{推定|すいてい}は${f3(seen)}ビット（{点|てん}が{少|すく}ないと{少|すこ}し{大|おお}きめに{出|で}る）。`, `这幅画有 ${pct(ink)} 是黑色，所以每个点最多携带 ${f2(I.h2(ink))} 比特。理论上每个点能留下 ${f3(theory)} 比特；根据你看到的 ${bits.length} 个点，估计值为 ${f3(seen)}，样本小时会略微偏高。`)} /></p><Lazy make={rec} onSave={onSave} k={JSON.stringify([c.picture, c.flip, c.repeat, c.seed])} /></>}</div></section>
    {mode !== 'play' && <section className="block"><LineChart title={L('The most a noisy channel can carry', '{雑音|ざつおん}のある{通信|つうしん}で{伝|つた}えられる{限界|げんかい}', '噪声信道最多能传多少')} xLabel={L('Chance of flipping a dot', '{点|てん}がひっくり{返|かえ}る{確率|かくりつ}', '一个点翻转的概率')} yLabel={L('Capacity, bits per dot sent', '{容量|ようりょう}（ビット／{点|てん}）', '容量（比特/点）')} xDomain={[0, 1]} yDomain={[0, 1.05]} refs={[{ x: c.flip, label: L('you are here', 'いまここ', '你在这里') }]} series={[{ name: L('Capacity', '{容量|ようりょう}', '容量'), color: INK.teal, ...curve }]} /></section>}
  </>;
}

function Bars({ s }: { s: I.JointStats }) {
  const u = 100 / Math.max(s.hxy, 1e-9), seg = (l: number, w: number, color: string, label: Bi, v: number, y: number) => w * u > 0.3 && <div className="seg" style={{ left: `${l * u}%`, width: `${w * u}%`, background: color, top: y }}>{w * u > 16 && <span><T v={label} /> {f2(v)}</span>}</div>;
  return <div className="infobars" aria-hidden="true">{seg(0, s.hx, INK.blue, L('X', 'X', 'X'), s.hx, 0)}{seg(s.hx - s.mi, s.hy, INK.plum, L('Y', 'Y', 'Y'), s.hy, 38)}{seg(s.hx - s.mi, s.mi, INK.gold, L('shared', '{共有|きょうゆう}', '共享'), s.mi, 76)}</div>;
}

function Pair({ config: c, patch, mode, onSave }: Props) {
  const t = useT(), s = useMemo(() => I.jointStats(c.joint, 5, 5), [c.joint]), p = useMemo(() => I.normalize(c.joint), [c.joint]), [tool, setTool] = useState<'add' | 'erase'>('add'), top = Math.max(...p);
  const touch = (i: number) => patch({ joint: c.joint.map((w, j) => (j === i ? (tool === 'add' ? Math.min(100, w + 10) : 0) : w)) });
  const rec = (): ExperimentRecord => makeRecord({ exhibit: 'information', experiment: 'joint-distribution', kind: 'deterministic', method: 'Exact entropies of a 5 × 5 joint distribution', seeds: null, config: c, settings: {}, summary: { Hx: s.hx, Hy: s.hy, Hxy: s.hxy, Hx_given_y: s.hxGivenY, Hy_given_x: s.hyGivenX, mutual_information: s.mi, pearson_correlation: s.corr }, columns: ['x', 'y', 'probability'], rows: p.map((v, i) => [Math.floor(i / 5) + 1, (i % 5) + 1, v]) });
  return <section className="bench"><div className="stage">
    <div className="joint"><span className="jy">Y</span><div className="grid5">{Array.from({ length: 25 }, (_, q) => { const y = 4 - Math.floor(q / 5), x = q % 5, i = x * 5 + y, v = p[i]; return <button key={i} type="button" onClick={() => touch(i)} style={{ background: `color-mix(in oklab, #E9B53A ${top ? (v / top) * 100 : 0}%, #143C32)`, color: v / top > 0.5 ? '#10201B' : INK.ink }} aria-label={`X ${x + 1}, Y ${y + 1}: ${(v * 100).toFixed(1)}%`}>{(v * 100).toFixed(v < 0.0995 && v > 0 ? 1 : 0)}%</button>; })}</div><span className="jx">X</span></div>
    <div className="transport"><Choices<'add' | 'erase'> hideLabel label={L('Tool', 'どうぐ', '工具')} value={tool} onChange={setTool} options={[{ v: 'add', label: L('Add chance', 'ふやす', '增加概率') }, { v: 'erase', label: L('Erase', 'けす', '擦除') }]} />
      <button type="button" className="quiet" onClick={() => patch({ joint: Array(25).fill(0) })}><T v={L('Clear', 'ぜんぶけす', '清空')} /></button></div></div>
    <div className="rail"><p className="lead"><T v={L('Each square is a chance that X and Y happen together. Tap squares to shape a relationship.', 'ひとつのますは、XとYが{同時|どうじ}に{起|お}こる{確率|かくりつ}。ますをタップして、ふたりの{関係|かんけい}を{作|つく}ろう。', '每个方格是 X 与 Y 同时出现的概率。点击方格，塑造它们的关系。')} /></p>
      <div className="bar"><button type="button" onClick={() => patch({ joint: I.JOINT_PRESETS.independent })}><T v={L('Unrelated', '{無関係|むかんけい}', '毫无关系')} /></button><button type="button" onClick={() => patch({ joint: I.JOINT_PRESETS.noisyCopy })}><T v={L('Blurry copy', 'ぼんやりコピー', '模糊的复制')} /></button><button type="button" onClick={() => patch({ joint: I.JOINT_PRESETS.copy })}><T v={L('Perfect copy', '{完全|かんぜん}なコピー', '完美的复制')} /></button></div>
      <Bars s={s} />
      <dl className="stats"><div><dt><T v={L('Uncertainty about X', 'Xのわからなさ', 'X 的不确定性')} /> <i>H(X)</i></dt><dd>{f2(s.hx)}</dd></div><div><dt><T v={L('…once you know Y', '…Yを{知|し}ったあと', '……知道 Y 之后')} /> <i>H(X|Y)</i></dt><dd>{f2(s.hxGivenY)}</dd></div><div data-key><dt><T v={L('Shared: mutual information', '{共有|きょうゆう}：{相互|そうご}{情報|じょうほう}{量|りょう}', '共享：互信息')} /> <i>I(X;Y)</i></dt><dd>{f2(s.mi)}</dd></div><div><dt><T v={L('Correlation (straight lines only)', '{相関|そうかん}（まっすぐな{関係|かんけい}だけ）', '相关系数（只看直线关系）')} /> <i>ρ</i></dt><dd>{f2(s.corr + 0)}</dd></div></dl>
      <p className="sr">{t(L('Bars show the entropies to scale.', '{棒|ぼう}はエントロピーの{大|おお}きさ。', '横条按比例表示各个熵。'))}</p>
      {mode !== 'play' && <Lazy make={rec} onSave={onSave} k={JSON.stringify(c.joint)} />}</div></section>;
}

function Meaning({ config: c, patch, mode }: Props) {
  const { lang } = useApp();
  // Offer a sentence in the visitor's own language, but never replace one they wrote.
  useEffect(() => { if (c.phrase !== PHRASE[lang] && Object.values(PHRASE).includes(c.phrase)) patch({ phrase: PHRASE[lang] }); }, [lang, c.phrase, patch]);
  const [n, setN] = useState(0), rows = useMemo(() => { const r = new Rng(c.seed + n, 9); return [{ l: L('Your sentence', 'きみの{文|ぶん}', '你的句子'), s: c.phrase }, { l: L('Same letters, shuffled', '{同|おな}じ{文字|もじ}をまぜた', '同样的字，打乱顺序'), s: I.shuffleText(c.phrase, r) }, { l: L('Random letters from the same set', '{同|おな}じ{種類|しゅるい}の{文字|もじ}をでたらめに', '从同一批字里随机抽取'), s: I.randomText(c.phrase, r) }]; }, [c.phrase, c.seed, n]);
  const hx = I.reportEntropy(c.junk), u = I.reportUseful(c.reliability);
  return <section className="bench meaning"><div className="stage pad">
    <h2><T v={L('Same letters, same entropy. Same meaning?', '{文字|もじ}は{同|おな}じ、エントロピーも{同|おな}じ。{意味|いみ}は？', '字相同，熵相同。意义也相同吗？')} /></h2>
    <label className="phrase"><span><T v={L('Write a sentence', '{文|ぶん}を{書|か}いてみよう', '写一句话')} /></span><textarea rows={2} maxLength={400} value={c.phrase} onChange={(e) => patch({ phrase: e.target.value })} /></label>
    {rows.map((r) => <div className="textrow" key={r.l.en}><span><T v={r.l} /></span><q>{r.s || ' '}</q><b>{f2(I.letterEntropy(r.s))} <small><T v={L('bits per letter', 'ビット／{文字|もじ}', '比特/字符')} /></small></b></div>)}
    <div className="transport"><button type="button" className="primary" onClick={() => setN(n + 1)}><T v={L('Shuffle again', 'もう{一度|いちど}まぜる', '再打乱一次')} /></button></div></div>
    <div className="rail"><h2><T v={L('A longer report about rain', '{雨|あめ}のメモを{長|なが}くすると', '更长的下雨便条')} /></h2><p className="lead"><T v={L('A report holds one bit about tomorrow’s rain, plus coin flips that have nothing to do with it.', 'メモには「あした{雨|あめ}？」のヒントがひとつと、{関係|かんけい}ないコイン{投|な}げの{結果|けっか}が{書|か}いてある。', '便条里有一条关于明天会不会下雨的提示，外加一些与下雨毫无关系的抛硬币结果。')} /></p>
      <Slider exact={mode === 'research'} label={L('Useless coin flips in the report', '{関係|かんけい}ないコイン{投|な}げの{数|かず}', '便条里无用的抛硬币次数')} spec={S.junk} value={c.junk} onChange={(junk) => patch({ junk })} />
      <Slider exact={mode === 'research'} label={L('How often the rain hint is right', '{雨|あめ}のヒントが{当|あ}たる{確率|かくりつ}', '下雨提示正确的概率')} spec={S.reliability} value={c.reliability} format={pct} onChange={(reliability) => patch({ reliability })} />
      {([[L('Entropy of the report', 'メモのエントロピー', '便条的熵'), hx, INK.gold], [L('Information about rain', '{雨|あめ}についての{情報|じょうほう}', '关于下雨的信息'), u, INK.teal]] as const).map(([l, v, col]) => <div className="ba on-dark" key={l.en}><span><T v={l} /></span><div className="track"><i style={{ width: `${(v / 11) * 100}%`, background: col }} /></div><b>{f2(v)}</b></div>)}
      <p className="note"><T v={L(`The best possible forecaster using this report is right ${pct(c.reliability)} of the time, however long the report is.`, `メモがどんなに{長|なが}くても、いちばんかしこい{予報|よほう}が{当|あ}たるのは${pct(c.reliability)}。`, `无论便条多长，最好的预报员靠它也只能猜对 ${pct(c.reliability)}。`)} /></p></div></section>;
}

/* ---------- Research ---------- */
const SIZES = [5, 10, 20, 50, 100, 200, 500, 1000, 2000];
const REPS = ['50', '200', '1000'] as const;
const reps = (v: (typeof REPS)[number], set: (v: (typeof REPS)[number]) => void) => <Choices hideLabel label={L('Repeats', 'くりかえし', '重复')} value={v} onChange={set} options={REPS.map((r) => ({ v: r, label: L(`${r} repeats`, `${r}{回|かい}`, `重复 ${r} 次`) }))} />;
const SeedField = ({ config: c, patch }: Props) => <Slider exact label={L('First seed', '{最初|さいしょ}のシード', '首个随机种子')} spec={S.seed} value={c.seed} onChange={(seed) => patch({ seed })} />;
const seeds = (s: number, n: number) => Array.from({ length: n }, (_, i) => s + i);

function SamplingStudy(p: Props) {
  const { config: c, onSave } = p, job = useJob(), [r, setR] = useState<(typeof REPS)[number]>('200'), [out, setOut] = useState<{ d: { truth: number; rows: I.SamplingRow[] }; rec: ExperimentRecord } | null>(null);
  const go = () => { const n = Number(r), P = I.normalize(c.weights); void job.run(I.samplingJob(P, SIZES, n, c.seed), (d) => setOut({ d, rec: makeRecord({ exhibit: 'information', experiment: 'entropy-estimators', kind: 'stochastic', method: 'Plug-in, Miller–Madow and jackknife estimates on fresh samples; ± is one standard deviation across repeats', seeds: seeds(c.seed, n), config: c, settings: { repeats: n }, summary: { true_entropy_bits: d.truth, bias_at_smallest_n: d.rows[0].plugin - d.truth }, columns: ['n', 'plugin_mean', 'plugin_sd', 'miller_madow_mean', 'miller_madow_sd', 'jackknife_mean', 'jackknife_sd', 'first_order_prediction'], rows: d.rows.map((x) => [x.n, x.plugin, x.pluginSd, x.millerMadow, x.mmSd, x.jackknife, x.jackSd, x.predicted]) }) })); };
  const x = out?.d.rows.map((q) => q.n) ?? [];
  return <section className="block"><h2><T v={L('How many samples until you can trust an entropy?', '{何回|なんかい}しらべれば、エントロピーを{信|しん}じられる？', '要多少样本，才能相信一个熵值？')} /></h2><p className="lead"><T v={L('Repeats the measurement of your current source at nine sample sizes and compares three estimators with the true value.', 'いまのマシンを9{通|とお}りの{回数|かいすう}でしらべ、3つの{推定法|すいていほう}を{本当|ほんとう}の{値|あたい}と{比|くら}べる。', '用九种样本量反复测量当前的信源，把三种估计方法与真实值比较。')} /></p>
    <div className="bar">{reps(r, setR)}<SeedField {...p} /><RunButton job={job} onClick={go}><T v={L('Run the study', '{調|しら}べる', '开始研究')} /></RunButton></div>
    {out && <><LineChart logX title={L('Average estimate against sample size', '{標本|ひょうほん}{数|すう}と{平均|へいきん}の{推定値|すいていち}', '平均估计值与样本量')} xLabel={L('Samples per estimate', '1{回|かい}の{推定|すいてい}に{使|つか}う{数|かず}', '每次估计的样本量')} yLabel={L('Entropy estimate (bits); band = one standard deviation of plug-in', 'エントロピーの{推定値|すいていち}（ビット）、{帯|おび}は1{標準|ひょうじゅん}{偏差|へんさ}', '熵的估计值（比特）；色带为直接估计的一个标准差')} refs={[{ y: out.d.truth, label: L('true entropy', '{本当|ほんとう}の{値|あたい}', '真实的熵') }]} series={[
      { name: L('Plug-in', 'そのまま{計算|けいさん}', '直接估计'), color: INK.gold, x, y: out.d.rows.map((q) => q.plugin), half: out.d.rows.map((q) => q.pluginSd), dots: true }, { name: L('Miller–Madow', 'Miller–Madow', 'Miller–Madow'), color: INK.blue, x, y: out.d.rows.map((q) => q.millerMadow), dash: '7 4' }, { name: L('Jackknife', 'ジャックナイフ', '刀切法'), color: INK.plum, x, y: out.d.rows.map((q) => q.jackknife), dash: '2 4' }, { name: L('First-order theory for plug-in', '「そのまま」の{理論|りろん}{予測|よそく}', '直接估计的一阶理论'), color: INK.teal, x, y: out.d.rows.map((q) => q.predicted), dash: '10 3 2 3' }]} /><RecordBar record={out.rec} onSave={onSave} /></>}</section>;
}
function MiStudy(p: Props) {
  const { config: c, onSave } = p, job = useJob(), [r, setR] = useState<(typeof REPS)[number]>('200'), [out, setOut] = useState<{ d: { truth: number; rows: I.MiRow[] }; rec: ExperimentRecord } | null>(null);
  const go = () => { const n = Number(r); void job.run(I.miSamplingJob(c.joint, 5, 5, SIZES.slice(2), n, c.seed), (d) => setOut({ d, rec: makeRecord({ exhibit: 'information', experiment: 'mutual-information-bias', kind: 'stochastic', method: 'Plug-in mutual information on fresh samples; ± is one standard deviation across repeats', seeds: seeds(c.seed, n), config: c, settings: { repeats: n }, summary: { true_mi_bits: d.truth, bias_at_smallest_n: d.rows[0].estimate - d.truth }, columns: ['n', 'estimate_mean', 'estimate_sd', 'first_order_prediction'], rows: d.rows.map((x) => [x.n, x.estimate, x.sd, x.predicted]) }) })); };
  const x = out?.d.rows.map((q) => q.n) ?? [];
  return <section className="block"><h2><T v={L('Relationships that are not there', 'ないはずの{関係|かんけい}', '并不存在的关系')} /></h2><p className="lead"><T v={L('Choose “Unrelated” above, then run this. Small samples make independent variables look connected.', '「{無関係|むかんけい}」を{選|えら}んでから{実行|じっこう}しよう。{標本|ひょうほん}が{少|すく}ないと、{関係|かんけい}があるように{見|み}えてしまう。', '先选上面的“毫无关系”，再运行。样本少时，独立的变量看起来也有联系。')} /></p>
    <div className="bar">{reps(r, setR)}<SeedField {...p} /><RunButton job={job} onClick={go}><T v={L('Run the study', '{調|しら}べる', '开始研究')} /></RunButton></div>
    {out && <><LineChart logX title={L('Estimated mutual information', '{推定|すいてい}した{相互|そうご}{情報|じょうほう}{量|りょう}', '互信息的估计值')} xLabel={L('Samples per estimate', '1{回|かい}の{推定|すいてい}に{使|つか}う{数|かず}', '每次估计的样本量')} yLabel={L('Bits; band = one standard deviation', 'ビット、{帯|おび}は1{標準|ひょうじゅん}{偏差|へんさ}', '比特；色带为一个标准差')} refs={[{ y: out.d.truth, label: L('true value', '{本当|ほんとう}の{値|あたい}', '真实值') }]} series={[{ name: L('Plug-in estimate', '{推定値|すいていち}', '直接估计'), color: INK.gold, x, y: out.d.rows.map((q) => q.estimate), half: out.d.rows.map((q) => q.sd), dots: true }, { name: L('First-order theory', '{理論|りろん}{予測|よそく}', '一阶理论'), color: INK.teal, dash: '7 4', x, y: out.d.rows.map((q) => q.predicted) }]} /><RecordBar record={out.rec} onSave={onSave} /></>}</section>;
}
function JunkStudy(p: Props) {
  const { config: c, onSave } = p, job = useJob(), [n, setN] = useState('200'), [out, setOut] = useState<{ d: I.JunkRow[]; rec: ExperimentRecord } | null>(null);
  const go = () => { const N = Number(n); void job.run(I.junkJob(c.reliability, N, 60, c.seed), (d) => setOut({ d, rec: makeRecord({ exhibit: 'information', experiment: 'junk-bits-and-learning', kind: 'stochastic', method: 'Lookup-table learner with majority vote per report, 500 test cases, 60 repeats', seeds: seeds(c.seed, 60), config: c, settings: { training_examples: N }, summary: { useful_bits: d[0].useful, accuracy_no_junk: d[0].learner, accuracy_max_junk: d.at(-1)!.learner }, columns: ['junk_bits', 'report_entropy_bits', 'useful_bits', 'best_possible_accuracy', 'learner_accuracy_mean', 'learner_accuracy_sd'], rows: d.map((x) => [x.junk, x.entropy, x.useful, x.best, x.learner, x.learnerSd]) }) })); };
  const x = out?.d.map((q) => q.junk) ?? [];
  return <section className="block"><h2><T v={L('Can useless information make you worse?', '{役|やく}に{立|た}たない{情報|じょうほう}は、じゃまになる？', '无用的信息会让你变差吗？')} /></h2><p className="lead"><T v={L('A learner memorises past reports and what happened. The useful information never changes. Only the number of junk bits does.', '{過去|かこ}のメモと{結果|けっか}を{丸暗記|まるあんき}する{学習者|がくしゅうしゃ}。{役|やく}に{立|た}つ{情報|じょうほう}は{同|おな}じで、{変|か}わるのは{関係|かんけい}ないビットの{数|かず}だけ。', '一个学习者死记过去的便条和结果。有用的信息始终不变，变的只是无用信息的数量。')} /></p>
    <div className="bar"><Choices hideLabel label={L('Training examples', '{練習|れんしゅう}の{数|かず}', '训练样本')} value={n} onChange={setN} options={['50', '200', '1000', '5000'].map((v) => ({ v, label: L(`${v} examples`, `${v}{例|れい}`, `${v} 个样本`) }))} /><SeedField {...p} /><RunButton job={job} onClick={go}><T v={L('Run the study', '{調|しら}べる', '开始研究')} /></RunButton></div>
    {out && <><LineChart title={L('Forecast accuracy as junk is added', '{関係|かんけい}ないビットをふやしたときの{正解率|せいかいりつ}', '加入无用信息后的预报准确率')} xLabel={L('Junk bits in the report', '{関係|かんけい}ないビットの{数|かず}', '便条中的无用比特数')} yLabel={L('Share of correct forecasts; band = one standard deviation', '{正解率|せいかいりつ}、{帯|おび}は1{標準|ひょうじゅん}{偏差|へんさ}', '预报正确的比例；色带为一个标准差')} yDomain={[0.45, 1]} refs={[{ y: 0.5, label: L('coin flip', 'あてずっぽう', '抛硬币') }]} series={[{ name: L('Memorising learner', '{丸暗記|まるあんき}', '死记硬背的学习者'), color: INK.gold, x, y: out.d.map((q) => q.learner), half: out.d.map((q) => q.learnerSd), dots: true }, { name: L('Best possible', '{理論上|りろんじょう}の{最高|さいこう}', '可能的最好成绩'), color: INK.teal, dash: '7 4', x, y: out.d.map((q) => q.best) }]} /><RecordBar record={out.rec} onSave={onSave} /></>}</section>;
}
