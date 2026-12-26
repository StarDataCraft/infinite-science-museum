import { useCallback, useEffect, useMemo, useState } from 'react';
import { ALGO_NAME } from '../content/exploration';
import type { Bi } from '../content/types';
import { Rng } from '../engine/rng';
import { makeRecord, type ExperimentRecord } from '../engine/record';
import { betaPdf, normalPdf } from '../engine/special';
import { summarize } from '../engine/stats';
import * as B from '../models/bandit';
import { C as INK, LineChart } from '../ui/Chart';
import { canvasFont, Choices, L, RunButton, Slider, T, useApp, useCanvas, useFrame, useJob, useT, type RoomProps } from '../ui/core';
import { RecordBar } from '../ui/panels';

const S = B.banditSpecs;
type Props = RoomProps<B.BanditConfig>;
export const ALGO_COLOR: Record<B.Algo, string> = { greedy: INK.plum, egreedy: INK.blue, ucb: INK.teal, thompson: INK.gold };
const DASH: Record<B.Algo, string | undefined> = { greedy: '2 4', egreedy: '7 4', ucb: '12 4 2 4', thompson: undefined };

export function ExploreRoom(p: Props) {
  return p.mode === 'play' ? <Ponds {...p} /> : <><Lab {...p} /><Compare {...p} />{p.mode === 'research' && <Sweep {...p} />}</>;
}

/* ---------- Play: fishing ---------- */
const CASTS = 30;
/** The visitor and the robots share one seeded lake: same ponds, same luck at every cast. */
const lake = (c: B.BanditConfig, seed: number): B.BanditConfig => ({ ...c, means: new Rng(seed, 3).shuffle(c.means), reward: 'bernoulli', horizon: CASTS });

function Ponds({ config: c, patch, onSave }: Props) {
  const t = useT(), cfg = useMemo(() => lake(c, c.seed), [c]), w = useMemo(() => B.makeWorld(cfg, c.seed), [cfg, c.seed]), K = cfg.means.length;
  const [pulls, setPulls] = useState<number[]>([]), done = pulls.length >= CASTS;
  useEffect(() => setPulls([]), [w]);
  const got = pulls.map((k, i) => w.reward[i * K + k]), total = got.reduce((a, b) => a + b, 0);
  const cast = (k: number) => setPulls((x) => (x.length < CASTS ? [...x, k] : x));
  const robots = useMemo(() => (done ? B.ALGOS.map((a) => ({ a, e: B.playEpisode(cfg, a, w, c.seed) })) : []), [done, cfg, w, c.seed]);
  const bestK = cfg.means.indexOf(Math.max(...cfg.means)), oracle = Array.from({ length: CASTS }, (_, i) => w.reward[i * K + bestK]).reduce((a, b) => a + b, 0);
  const bars: [Bi, number, string][] = done ? [[L('You', 'きみ', '你'), total, INK.ink], ...robots.map((r) => [ALGO_NAME[r.a], r.e.cumReward[CASTS - 1], ALGO_COLOR[r.a]] as [Bi, number, string]), [L('Always the best pond', 'ずっといちばんの{池|いけ}', '一直守着最好的池塘'), oracle, INK.dim]] : [];
  const rec = (): ExperimentRecord => makeRecord({ exhibit: 'exploration', experiment: 'thirty-casts', kind: 'stochastic', method: 'One visitor and four strategies on a shared pre-drawn reward table', seeds: [c.seed], config: cfg, settings: { casts: CASTS }, summary: Object.fromEntries([['visitor', total], ...robots.map((r) => [r.a, r.e.cumReward[CASTS - 1]]), ['best_pond', oracle]]), columns: ['cast', 'visitor_pond', 'visitor_fish', ...B.ALGOS.map((a) => `${a}_pond`)], rows: pulls.map((k, i) => [i + 1, k + 1, got[i], ...robots.map((r) => r.e.action[i] + 1)]) });
  const last = pulls.length - 1;
  return <section className="bench ponds-bench" id="bench"><div className="stage pad">
    <div className="ponds" style={{ '--k': Math.min(4, K) } as React.CSSProperties}>{cfg.means.map((m, k) => { const mine = pulls.flatMap((p, i) => (p === k ? [got[i]] : [])), fish = mine.reduce((a, b) => a + b, 0), hot = last >= 0 && pulls[last] === k; return (
      <button key={k} type="button" className="pond" data-hot={hot} data-hit={hot && got[last] === 1} disabled={done} onClick={() => cast(k)}>
        <svg key={hot ? last : 'rest'} viewBox="0 0 160 84" aria-hidden="true"><ellipse cx="80" cy="50" rx="76" ry="31" fill="#1C5A73" /><ellipse cx="80" cy="47" rx="70" ry="26" fill="#2A7B96" />
          {hot && <ellipse className="ripple" cx="80" cy="47" rx="26" ry="10" fill="none" stroke="#D9F0F2" strokeWidth="2.500" />}
          {hot && got[last] === 1 && <g className="leap"><path d="M52 34c10-15 34-16 46-3l13-9-3 14 4 12-14-7c-13 11-37 8-46-7z" fill="#F0B429" /><circle cx="64" cy="31" r="2.600" fill="#32141F" /></g>}</svg>
        <span className="name"><T v={L('Pond', '{池|いけ}', '池塘')} /> {k + 1}</span>
        <span className="catch" aria-hidden="true">{mine.map((r, i) => <i key={i} data-hit={r === 1} />)}</span>
        <span className="sr">{t(L(`${fish} fish in ${mine.length} casts`, `${mine.length}{回|かい}で${fish}ひき`, `${mine.length} 竿钓到 ${fish} 条`))}</span><span className="tally" aria-hidden="true">{mine.length ? `${fish} / ${mine.length}` : '–'}</span>
        {done && <span className="truth"><T v={L('really', '{本当|ほんとう}は', '实际')} /> {Math.round(m * 100)}%</span>}
      </button>); })}</div>
    <div className="transport">{done
      ? <button type="button" className="primary" onClick={() => patch({ seed: (c.seed + 1) % 1000000 })}><T v={L('A new lake', 'べつの{湖|みずうみ}へ', '换一片湖')} /></button>
      : <><button type="button" className="quiet" disabled={!pulls.length} onClick={() => setPulls([])}><T v={L('Start over', 'はじめから', '重新开始')} /></button><button type="button" className="quiet" onClick={() => patch({ seed: (c.seed + 1) % 1000000 })}><T v={L('A new lake', 'べつの{湖|みずうみ}へ', '换一片湖')} /></button></>}</div></div>
    <div className="rail"><div className="readouts"><div><span><T v={L('Fish', '{魚|さかな}', '鱼')} /></span><b>{total}</b></div><div><span><T v={L('Casts left', 'のこり', '剩余竿数')} /></span><b>{CASTS - pulls.length}</b></div></div>
      {!done && <p className="lead"><T v={L('A gold dot is a fish, a hollow dot is an empty hook. The robots are waiting for you to finish.', '{金色|きんいろ}の{丸|まる}は{魚|さかな}、{白|しろ}い{輪|わ}はからっぽ。おわったら、ロボットの{番|ばん}だよ。', '金点是钓到鱼，空心圈是空竿。机器人在等你钓完。')} /></p>}
      {done && <div aria-live="polite"><h2><T v={L('Same lake, same luck', '{同|おな}じ{湖|みずうみ}、{同|おな}じ{運|うん}', '同一片湖，同样的运气')} /></h2>
        {bars.map(([l, v, col]) => <div className="ba on-dark" key={l.en}><span><T v={l} /></span><div className="track"><i style={{ width: `${(v / CASTS) * 100}%`, background: col }} /></div><b>{v}</b></div>)}
        <p className="note"><T v={L('One lake is mostly luck. Try a few, or open Understand to run hundreds at once.', '1{回|かい}だけだと、ほとんど{運|うん}。{何回|なんかい}か{試|ため}すか、「わかる」で{何百回|なんびゃっかい}もやってみよう。', '只钓一片湖，多半看运气。多试几片，或者打开“理解”，一次跑几百局。')} /></p>
        <div className="bar"><button type="button" onClick={() => onSave({ record: rec(), observation: `${t(L('Fish', '{魚|さかな}', '鱼'))}: ${total} / ${CASTS}`, config: { ...c } })}><T v={L('Save to notebook', 'ノートに{残|のこ}す', '保存到笔记本')} /></button></div></div>}
    </div></section>;
}

/* ---------- One run, step by step ---------- */
export function Beliefs({ c, algo, seed, step, height = 0 }: { c: B.BanditConfig; algo: B.Algo; seed: number; step: number; height?: number }) {
  const t = useT(), K = c.means.length, w = useMemo(() => B.makeWorld(c, seed), [c, seed]), e = useMemo(() => B.playEpisode(c, algo, w, seed), [c, algo, w, seed]);
  const agent = useMemo(() => { const a = new B.Agent(c, algo, seed); for (let i = 0; i < step; i++) a.update(e.action[i], e.reward[i]); return a; }, [c, algo, seed, step, e]);
  const { ref, paint } = useCanvas((g, W, H) => {
    const L0 = 34, R0 = 12, top = 6, row = (H - 30) / K, X = (v: number) => L0 + ((v + 0.05) / 1.25) * (W - L0 - R0);
    g.font = canvasFont(13);
    for (const v of [0, 0.25, 0.5, 0.75, 1]) { g.strokeStyle = 'rgba(237,242,241,.12)'; g.beginPath(); g.moveTo(X(v), top); g.lineTo(X(v), H - 24); g.stroke(); g.fillStyle = INK.dim; g.textAlign = 'center'; g.fillText(String(v), X(v), H - 8); }
    g.textAlign = 'left';
    const now = Math.min(w.T - 1, Math.max(0, step - 1)), chosen = step > 0 ? e.action[step - 1] : -1;
    for (let k = 0; k < K; k++) {
      const y0 = top + row * (k + 1) - 6;
      g.fillStyle = k === chosen ? INK.ink : INK.dim; g.fillText(String(k + 1), 10, y0 - 4);
      g.strokeStyle = 'rgba(237,242,241,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L0, y0); g.lineTo(W - R0, y0); g.stroke();
      if (algo === 'thompson') {
        const [a, b] = agent.posterior(k), f = (x: number) => (c.reward === 'bernoulli' ? (x > 0 && x < 1 ? betaPdf(x, a, b) : 0) : normalPdf(x, a, b));
        let m = 0; const ys: number[] = [];
        for (let i = 0; i <= 240; i++) { const v = f(-0.05 + (1.25 * i) / 240); ys.push(v); m = Math.max(m, v); }
        g.beginPath(); g.moveTo(X(-0.05), y0); ys.forEach((v, i) => g.lineTo(X(-0.05 + (1.25 * i) / 240), y0 - (v / Math.max(m, 4)) * (row - 14))); g.lineTo(X(1.2), y0); g.closePath();
        g.fillStyle = 'rgba(201,143,0,.45)'; g.fill(); g.strokeStyle = '#E9B53A'; g.lineWidth = 1.5; g.stroke();
      } else {
        const v = agent.value(k), y = y0 - row * 0.32;
        if (Number.isFinite(v)) {
          if (algo === 'ucb') { const u = Math.min(1.2, v + agent.bonus(k)); g.strokeStyle = INK.teal; g.lineWidth = 7; g.globalAlpha = 0.45; g.beginPath(); g.moveTo(X(v), y); g.lineTo(X(u), y); g.stroke(); g.globalAlpha = 1; g.lineWidth = 2; g.beginPath(); g.moveTo(X(u), y - 8); g.lineTo(X(u), y + 8); g.stroke(); }
          g.fillStyle = ALGO_COLOR[algo]; g.beginPath(); g.arc(X(v), y, 6.5, 0, 7); g.fill();
        } else { g.fillStyle = INK.dim; g.fillText('?', X(0.5), y + 5); }
      }
      const m = w.mean[now * K + k]; g.fillStyle = INK.ink; g.beginPath(); g.moveTo(X(m), y0 + 1); g.lineTo(X(m) - 5, y0 + 9 - 2); g.lineTo(X(m) + 5, y0 + 9 - 2); g.closePath(); g.fill();
    }
  });
  useEffect(() => { paint(); });
  const raster = useCanvas((g, W, H) => {
    const row = H / K, dx = W / w.T;
    for (let i = 0; i < step; i++) { const r = c.reward === 'bernoulli' ? e.reward[i] : Math.min(1, Math.max(0, e.reward[i])); g.fillStyle = `rgba(233,181,58,${0.28 + 0.72 * r})`; g.fillRect(i * dx, e.action[i] * row + 2, Math.max(1, dx), row - 4); }
    if (c.world === 'flip') { g.strokeStyle = INK.ink; g.setLineDash([4, 4]); g.beginPath(); const x = Math.round(w.T * c.flipAt) * dx; g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.setLineDash([]); }
  });
  useEffect(() => { raster.paint(); });
  return <><canvas ref={ref} style={{ height: height || Math.max(200, K * 62 + 30) }} role="img" aria-label={t(L(`Beliefs about ${K} arms after ${step} choices. Triangles mark the true averages.`, `${step}{回|かい}{選|えら}んだあとの{考|かんが}え。{三角|さんかく}は{本当|ほんとう}の{平均|へいきん}。`, `选择 ${step} 次之后，对 ${K} 个选项的看法。三角形标出真实平均值。`))} />
    {!height && <><p className="fine"><T v={algo === 'thompson' ? L('Hills: how plausible each average is. White triangles: the truth, hidden from the strategy.', '{山|やま}：それぞれの{平均|へいきん}がどれくらいありそうか。{白|しろ}い{三角|さんかく}：{本当|ほんとう}の{値|あたい}（ロボットには{見|み}えない）。', '小山：每个平均值有多可信。白色三角：真实值，策略看不到。') : algo === 'ucb' ? L('Dot: average so far. Bar: bonus for uncertainty. UCB picks the longest reach. White triangles: the truth, hidden from the strategy.', '{点|てん}：ここまでの{平均|へいきん}。{棒|ぼう}：よく{知|し}らないぶんのおまけ。{白|しろ}い{三角|さんかく}：{本当|ほんとう}の{値|あたい}（ロボットには{見|み}えない）。', '圆点：目前的平均。横条：不确定性加分。UCB 选伸得最远的。白色三角：真实值，策略看不到。') : L('Dot: average so far. White triangles: the truth, hidden from the strategy.', '{点|てん}：ここまでの{平均|へいきん}。{白|しろ}い{三角|さんかく}：{本当|ほんとう}の{値|あたい}（ロボットには{見|み}えない）。', '圆点：目前的平均。白色三角：真实值，策略看不到。')} /></p>
      <canvas ref={raster.ref} style={{ height: K * 18 }} role="img" aria-label={t(L('Which arm was chosen at each step; brighter means more reward.', 'いつ、どれを{選|えら}んだか。{明|あか}るいほど{当|あ}たり。', '每一步选了哪个选项，越亮表示奖励越多。'))} />
      <p className="fine"><T v={L('Each stripe is one choice, left to right. Bright stripes paid out.', 'ひとつの{線|せん}が1{回|かい}の{選択|せんたく}。{明|あか}るい{線|せん}は{当|あ}たり。', '每条竖线是一次选择，从左到右。亮的表示中奖。')} /></p></>}</>;
}

function Lab({ config: c, patch, mode }: Props) {
  const { still } = useApp(), ex = mode === 'research', [step, setStep] = useState(still ? c.horizon : 0), [play, setPlay] = useState(false), [frac, setFrac] = useState(0);
  const cur = Math.min(step, c.horizon), pc = (v: number) => `${Math.round(v * 100)}%`;
  const key = JSON.stringify(c); useEffect(() => { setStep((s) => Math.min(s, c.horizon)); }, [key, c.horizon]);
  useFrame(play, (dt) => { const f = frac + dt * Math.max(8, c.horizon / 14), n = Math.floor(f); setFrac(f - n); if (cur + n >= c.horizon) { setStep(c.horizon); setPlay(false); } else if (n) setStep(cur + n); });
  return <section className="bench" id="bench"><div className="stage pad">
    <h2><T v={L('Inside one run', '1{回|かい}ぶんの{頭|あたま}の{中|なか}', '看一局的内心活动')} /></h2>
    <Choices<B.Algo> hideLabel label={L('Strategy', '{方法|ほうほう}', '策略')} value={c.algo} onChange={(algo) => patch({ algo })} options={B.ALGOS.map((v) => ({ v, label: ALGO_NAME[v] }))} />
    <Beliefs c={c} algo={c.algo} seed={c.seed} step={cur} />
    <div className="transport"><button type="button" className="primary" onClick={() => { if (cur >= c.horizon) setStep(0); setPlay(!play); }}><T v={play ? L('Pause', '{止|と}める', '暂停') : L('Watch it choose', '{選|えら}ぶところを{見|み}る', '看它怎么选')} /></button><button type="button" onClick={() => { setPlay(false); setStep(Math.min(c.horizon, cur + 1)); }}><T v={L('One choice', '1{回|かい}だけ', '选一次')} /></button><button type="button" className="quiet" onClick={() => patch({ seed: (c.seed + 1) % 1000000 })}><T v={L('New luck', '{別|べつ}の{運|うん}', '换个运气')} /></button></div>
    <Slider label={L('Choices made', '{選|えら}んだ{回数|かいすう}', '已选次数')} spec={{ kind: 'num', min: 0, max: c.horizon, step: 1, def: 0, int: true }} value={cur} onChange={(v) => { setPlay(false); setStep(v); }} /></div>
    <div className="rail"><h2><T v={L('Design the world', '{世界|せかい}を{作|つく}る', '设计世界')} /></h2>
      {c.means.map((m, i) => <Slider key={i} exact={ex} label={L(`Arm ${i + 1}: average reward`, `${i + 1}{番|ばん}の{平均|へいきん}`, `选项 ${i + 1}：平均奖励`)} spec={{ kind: 'num', min: 0, max: 1, step: 0.01, def: 0.5 }} value={m} format={(v) => v.toFixed(2)} onChange={(v) => patch({ means: c.means.map((x, j) => (j === i ? v : x)) })} />)}
      <div className="bar"><button type="button" className="quiet" disabled={c.means.length >= 8} onClick={() => patch({ means: [...c.means, 0.5] })}><T v={L('Add an arm', 'ふやす', '增加选项')} /></button><button type="button" className="quiet" disabled={c.means.length <= 2} onClick={() => patch({ means: c.means.slice(0, -1) })}><T v={L('Remove an arm', 'へらす', '减少选项')} /></button></div>
      <Choices<B.World> label={L('The world', '{世界|せかい}は', '这个世界')} value={c.world} onChange={(world) => patch({ world })} options={[{ v: 'steady', label: L('Steady', '{変|か}わらない', '不变') }, { v: 'flip', label: L('Flips', 'ひっくり{返|かえ}る', '翻转') }, { v: 'drift', label: L('Drifts', 'ゆっくり{変|か}わる', '漂移') }]} />
      {c.world === 'flip' && <Slider exact={ex} label={L('When it flips', 'ひっくり{返|かえ}るとき', '何时翻转')} spec={S.flipAt} value={c.flipAt} format={pc} onChange={(flipAt) => patch({ flipAt })} />}
      {c.world === 'drift' && <Slider exact={ex} label={L('Drift per step', '1{回|かい}ごとの{変化|へんか}', '每步漂移量')} spec={S.driftSd} value={c.driftSd} onChange={(driftSd) => patch({ driftSd })} />}
      <Slider exact={ex} label={L('Length of a run', '{選|えら}ぶ{回数|かいすう}', '一局的步数')} spec={S.horizon} value={c.horizon} onChange={(horizon) => patch({ horizon })} />
      <h2><T v={L('Tune the strategies', '{方法|ほうほう}を{調節|ちょうせつ}する', '调整策略')} /></h2>
      <Slider exact={ex} label={L('Epsilon: share of random choices', '{気|き}まぐれの{割合|わりあい}（ε）', 'ε：随机选择的比例')} spec={S.epsilon} value={c.epsilon} format={pc} onChange={(epsilon) => patch({ epsilon })} />
      <Slider exact={ex} label={L('UCB curiosity c', 'UCBの{好奇心|こうきしん}（c）', 'UCB 好奇心 c')} spec={S.c} value={c.c} onChange={(v) => patch({ c: v })} />
      <Slider exact={ex} label={L('Optimism: imaginary early wins', '{楽天度|らくてんど}：{最初|さいしょ}の{思|おも}いこみ', '乐观：想象中的早期中奖次数')} spec={S.optimism} value={c.optimism} onChange={(optimism) => patch({ optimism })} />
      <Slider exact={ex} label={L('Memory: what old evidence keeps each step', '{記憶|きおく}：1{回|かい}ごとに{残|のこ}る{割合|わりあい}', '记忆：旧证据每步保留多少')} spec={S.memory} value={c.memory} format={(v) => (v === 1 ? '1' : v.toFixed(3))} onChange={(memory) => patch({ memory })} />
      {ex && <><Choices label={L('Reward type', '{報酬|ほうしゅう}の{種類|しゅるい}', '奖励类型')} value={c.reward} onChange={(reward) => patch({ reward })} options={[{ v: 'bernoulli', label: L('Win or nothing', '{当|あ}たり／はずれ', '中或不中') }, { v: 'gaussian', label: L('Bell curve', '{正規|せいき}{分布|ぶんぷ}', '钟形曲线') }]} />
        {c.reward === 'gaussian' && <Slider exact label={L('Reward spread σ', 'ばらつき σ', '奖励波动 σ')} spec={S.sigma} value={c.sigma} onChange={(sigma) => patch({ sigma })} />}
        <Slider exact label={L('Number of runs', 'くりかえす{数|かず}', '运行次数')} spec={S.runs} value={c.runs} onChange={(runs) => patch({ runs })} /><Slider exact label={L('First seed', '{最初|さいしょ}のシード', '首个随机种子')} spec={S.seed} value={c.seed} onChange={(seed) => patch({ seed })} /></>}
    </div></section>;
}

/* ---------- Many runs ---------- */
function Compare({ config: c, mode, onSave }: Props) {
  const job = useJob(), t = useT(), [out, setOut] = useState<{ r: B.Trials; cfg: B.BanditConfig; rec: ExperimentRecord } | null>(null);
  const go = useCallback(() => { const cfg = c; void job.run(B.trialsJob(cfg), (r) => {
    const sum: Record<string, number> = {}; for (const a of B.ALGOS) { const g = summarize(r.final[a].regret), w = summarize(r.final[a].reward); sum[`${a}_regret_mean`] = g.mean; sum[`${a}_regret_ci95_low`] = g.ciLow; sum[`${a}_regret_ci95_high`] = g.ciHigh; sum[`${a}_reward_mean`] = w.mean; }
    setOut({ r, cfg, rec: makeRecord({ exhibit: 'exploration', experiment: 'strategy-comparison', kind: 'stochastic', method: `Common random numbers across strategies; ${cfg.world === 'steady' ? 'pseudo-regret' : 'dynamic pseudo-regret'}`, seeds: r.seeds, config: cfg, settings: { regret_definition: cfg.world === 'steady' ? 'sum of (best mean - chosen mean)' : 'sum of (best mean at step t - chosen mean at step t)' }, summary: sum, columns: ['seed', ...B.ALGOS.flatMap((a) => [`${a}_regret`, `${a}_reward`])], rows: r.seeds.map((s, i) => [s, ...B.ALGOS.flatMap((a) => [r.final[a].regret[i], r.final[a].reward[i]])]) }) });
  }); }, [c, job]);
  const r = out?.r, stale = out && JSON.stringify(out.cfg) !== JSON.stringify(c), steady = out?.cfg.world === 'steady';
  const best = r && B.ALGOS.reduce((a, b) => (summarize(r.final[b].regret).mean < summarize(r.final[a].regret).mean ? b : a));
  const LR = out && steady && out.cfg.reward === 'bernoulli' ? B.laiRobbins(out.cfg.means) : 0;
  return <section className="block"><h2><T v={L('One run is luck. Run many.', '1{回|かい}は{運|うん}。たくさんやってみよう。', '一局是运气，那就跑很多局。')} /></h2><p className="lead"><T v={L(`Plays your world ${c.runs} times with each strategy. In every run all four meet exactly the same luck.`, `きみの{世界|せかい}で、4つの{方法|ほうほう}を${c.runs}{回|かい}ずつ{試|ため}す。{毎回|まいかい}、4つとも{同|おな}じ{運|うん}で{勝負|しょうぶ}する。`, `让每种策略在你的世界里各玩 ${c.runs} 局。每一局，四种策略遇到的运气完全相同。`)} /></p>
    <div className="bar"><RunButton job={job} onClick={go}><T v={L('Run the comparison', '{比|くら}べてみる', '开始比较')} /></RunButton>{stale && <span className="hint"><T v={L('Settings have changed since this result.', 'この{結果|けっか}のあとで、{設定|せってい}が{変|か}わったよ。', '得到这个结果之后，设置已经改变。')} /></span>}</div>
    {r && best && <><div className="pair">
      <LineChart title={steady ? L('Regret: reward missed so far', '{後悔|こうかい}：ここまでのとりのがし', '遗憾：到目前为止错过的奖励') : L('Dynamic regret: against the best arm at each moment', '{動的|どうてき}{後悔|こうかい}：そのときのいちばんと{比|くら}べて', '动态遗憾：与每一刻最好的选项相比')} xLabel={L('Choices', '{選|えら}んだ{回数|かいすう}', '选择次数')} yLabel={L('Average total, with 95% interval of the mean', '{合計|ごうけい}の{平均|へいきん}（95%{区間|くかん}）', '平均累计值，带均值的 95% 区间')} series={[...B.ALGOS.map((a) => ({ name: ALGO_NAME[a], color: ALGO_COLOR[a], dash: DASH[a], x: r.steps, y: r.regret[a].mean, half: r.regret[a].half })), ...(mode === 'research' && LR > 0 ? [{ name: L('Lai–Robbins C·ln t (long-run limit)', 'Lai–Robbins C·ln t（{長期的|ちょうきてき}な{限界|げんかい}）', 'Lai–Robbins C·ln t（长期极限）'), color: INK.dim, dash: '1 5', x: r.steps, y: r.steps.map((s) => LR * Math.log(s)) }] : [])]} />
      <LineChart title={L('Reward collected so far', 'ここまでにもらった{合計|ごうけい}', '到目前为止得到的奖励')} xLabel={L('Choices', '{選|えら}んだ{回数|かいすう}', '选择次数')} yLabel={L('Average total, with 95% interval of the mean', '{合計|ごうけい}の{平均|へいきん}（95%{区間|くかん}）', '平均累计值，带均值的 95% 区间')} series={B.ALGOS.map((a) => ({ name: ALGO_NAME[a], color: ALGO_COLOR[a], dash: DASH[a], x: r.steps, y: r.reward[a].mean, half: r.reward[a].half }))} /></div>
      <div className="scroll" tabIndex={0}><table><thead><tr><th><T v={L('Strategy', '{方法|ほうほう}', '策略')} /></th><th><T v={L('Final regret', '{最後|さいご}の{後悔|こうかい}', '最终遗憾')} /></th><th><T v={L('95% interval', '95%{区間|くかん}', '95% 区间')} /></th><th><T v={L('Spread between runs (sd)', '1{回|かい}ごとのばらつき', '各局之间的波动（标准差）')} /></th><th><T v={L('Total reward', 'もらった{合計|ごうけい}', '总奖励')} /></th><th>{t(L('Regret minus lowest', '{一番|いちばん}{少|すく}ない{方法|ほうほう}との{差|さ}', '比最低遗憾多出'))}</th></tr></thead><tbody>{B.ALGOS.map((a) => { const s = summarize(r.final[a].regret), d = B.pairedDifference(r.final[a].regret, r.final[best].regret); return <tr key={a}><td><i className="dot" style={{ background: ALGO_COLOR[a] }} /><T v={ALGO_NAME[a]} /></td><td>{s.mean.toFixed(1)}</td><td>{s.ciLow.toFixed(1)} – {s.ciHigh.toFixed(1)}</td><td>{s.sd.toFixed(1)}</td><td>{summarize(r.final[a].reward).mean.toFixed(1)}</td><td>{a === best ? '–' : `+${d.mean.toFixed(1)} [${d.ciLow.toFixed(1)}, ${d.ciHigh.toFixed(1)}]`}</td></tr>; })}</tbody></table></div>
      <p className="note"><T v={L('This ranking belongs to this world and this run length only.', 'この{順位|じゅんい}は、この{世界|せかい}、この{回数|かいすう}だけのもの。', '这个排名只属于这个世界和这个步数。')} /></p><RecordBar record={out!.rec} onSave={onSave} observation={B.ALGOS.map((a) => `${t(ALGO_NAME[a])} ${summarize(r.final[a].regret).mean.toFixed(1)}`).join(' / ')} /></>}
  </section>;
}

function Sweep({ config: c, onSave }: Props) {
  const job = useJob(), [out, setOut] = useState<{ d: B.SweepRow[]; rec: ExperimentRecord } | null>(null), E = [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1];
  const go = () => void job.run(B.sweepJob(c, E), (d) => setOut({ d, rec: makeRecord({ exhibit: 'exploration', experiment: 'epsilon-sweep', kind: 'stochastic', method: 'Epsilon-greedy at ten exploration rates, same seeds at each', seeds: Array.from({ length: c.runs }, (_, i) => c.seed + i), config: c, settings: {}, summary: { best_epsilon_on_grid: d.reduce((a, b) => (b.regret.mean < a.regret.mean ? b : a)).epsilon }, columns: ['epsilon', 'regret_mean', 'regret_ci95_low', 'regret_ci95_high', 'regret_sd'], rows: d.map((x) => [x.epsilon, x.regret.mean, x.regret.ciLow, x.regret.ciHigh, x.regret.sd]) }) }));
  return <section className="block"><h2><T v={L('How much curiosity is right for this world?', 'この{世界|せかい}に、ちょうどいい{気|き}まぐれは？', '这个世界需要多少好奇心？')} /></h2><p className="lead"><T v={L('Runs epsilon-greedy at ten exploration rates. Then change the run length or the world and see the valley move.', '「ときどき{冒険|ぼうけん}」を10{通|とお}りの{割合|わりあい}で{試|ため}す。{回数|かいすう}や{世界|せかい}を{変|か}えると、{谷|たに}の{場所|ばしょ}が{動|うご}くよ。', '用十种探索比例运行 ε-贪心。然后改变步数或世界，看谷底如何移动。')} /></p><div className="bar"><RunButton job={job} onClick={go}><T v={L('Run the sweep', '{調|しら}べる', '开始扫描')} /></RunButton></div>
    {out && <><LineChart title={L('Final regret against epsilon', '{気|き}まぐれの{割合|わりあい}と{最後|さいご}の{後悔|こうかい}', '最终遗憾与 ε')} xLabel={L('Epsilon', 'ε', 'ε')} yLabel={L('Mean final regret, with 95% interval', '{最後|さいご}の{後悔|こうかい}の{平均|へいきん}（95%{区間|くかん}）', '平均最终遗憾，带 95% 区间')} series={[{ name: ALGO_NAME.egreedy, color: INK.blue, dots: true, x: out.d.map((x) => x.epsilon), y: out.d.map((x) => x.regret.mean), half: out.d.map((x) => x.regret.mean - x.regret.ciLow) }]} /><RecordBar record={out.rec} onSave={onSave} /></>}</section>;
}
