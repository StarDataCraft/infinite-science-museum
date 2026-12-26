import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { makeRecord, type ExperimentRecord } from '../engine/record';
import * as P from '../models/pendulum';
import { C as INK, LineChart, nice } from '../ui/Chart';
import { Choices, L, RunButton, Slider, T, useApp, useCanvas, useFrame, useJob, useT, type RoomProps } from '../ui/core';
import { RecordBar } from '../ui/panels';

const S = P.pendulumSpecs, R2D = 180 / Math.PI;
const MAX_T = 120, SAMPLE = 0.05, TRAIL = 700, SWARM = 40;
const SPEEDS = ['0.1', '0.25', '1', '2'] as const;

interface Sim {
  t: number; steps: number; carry: number;
  a: P.State; b: P.State; shadow: P.State; swarm: P.State[];
  trailA: number[]; trailB: number[];
  hist: { t: number[]; sep: number[]; num: number[]; drift: number[] };
  e0: number; scale: number; parted: number | null; horizon: number | null;
}
const start = (c: P.PendulumConfig, many: boolean): Sim => {
  const a = P.initialState(c), e = P.epsDeg(c), b = P.initialState(c, e);
  return {
    t: 0, steps: 0, carry: 0, a, b, shadow: P.initialState(c),
    swarm: many ? Array.from({ length: SWARM }, (_, i) => P.initialState(c, i * e)) : [],
    trailA: [], trailB: [], hist: { t: [0], sep: [P.poseDistance(a, b) * R2D], num: [NaN], drift: [0] },
    e0: P.energy(c, a), scale: P.energyScale(c, a), parted: null, horizon: null,
  };
};
const tipOf = (c: P.Phys, y: ArrayLike<number>) => {
  const x1 = c.l1 * Math.sin(y[0]), y1 = c.l1 * Math.cos(y[0]);
  return [x1, y1, x1 + c.l2 * Math.sin(y[1]), y1 + c.l2 * Math.cos(y[1])];
};

export function ChaosRoom({ mode, config: c, patch, setConfig, onSave }: RoomProps<P.PendulumConfig>) {
  const { still } = useApp(), t = useT();
  const [many, setMany] = useState(false), [playing, setPlaying] = useState(!still), [speed, setSpeed] = useState<(typeof SPEEDS)[number]>('1');
  const [, setTick] = useState(0), sim = useRef<Sim>(start(c, false)), drag = useRef<0 | 1 | 2>(0), since = useRef(0), wasPlaying = useRef(false);

  const reset = useCallback(() => { sim.current = start(c, many); setTick((n) => n + 1); }, [c, many]);

  const { ref, paint } = useCanvas((g, w, h) => {
    const s = sim.current, k = (Math.min(w, h) / 2 - 22) / (c.l1 + c.l2), ox = w / 2, oy = h / 2;
    const X = (v: number) => ox + v * k, Y = (v: number) => oy + v * k;
    g.lineCap = g.lineJoin = 'round';
    // Everything the lower ball can reach.
    g.strokeStyle = 'rgba(237,242,241,.10)'; g.lineWidth = 1;
    g.beginPath(); g.arc(ox, oy, (c.l1 + c.l2) * k, 0, 7); g.stroke();
    const trail = (p: number[], color: string) => {
      const n = p.length / 2;
      for (let i = 1; i < n; i++) {
        g.globalAlpha = 0.75 * (i / n) ** 1.6; g.strokeStyle = color; g.lineWidth = 1 + 1.4 * (i / n);
        g.beginPath(); g.moveTo(X(p[2 * i - 2]), Y(p[2 * i - 1])); g.lineTo(X(p[2 * i]), Y(p[2 * i + 1])); g.stroke();
      }
      g.globalAlpha = 1;
    };
    const arm = (y: ArrayLike<number>, color: string, alpha: number, ball: boolean) => {
      const [x1, y1, x2, y2] = tipOf(c, y);
      g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = ball ? 4 : 1.6;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); g.stroke();
      g.fillStyle = color;
      const r = (m: number) => (ball ? Math.min(24, 9 + 4 * Math.cbrt(m)) : 3);
      g.beginPath(); g.arc(X(x1), Y(y1), r(c.m1), 0, 7); g.fill();
      g.beginPath(); g.arc(X(x2), Y(y2), r(c.m2), 0, 7); g.fill();
      g.globalAlpha = 1;
    };
    trail(s.trailB, INK.blue); trail(s.trailA, '#F0B429');
    if (s.swarm.length) s.swarm.forEach((y, i) => arm(y, `hsl(${44 + (i / SWARM) * 176} 72% ${62 - (i / SWARM) * 4}%)`, 0.75, false));
    else { arm(s.b, INK.blue, 1, true); arm(s.a, '#F0B429', 1, true); }
    g.fillStyle = INK.ink; g.beginPath(); g.arc(ox, oy, 5, 0, 7); g.fill();
  });

  useEffect(() => { reset(); }, [reset]);
  useEffect(() => { paint(); });

  const advance = useCallback((dt: number) => {
    const s = sim.current;
    s.carry += dt;
    while (s.carry >= c.dt && s.t < MAX_T) {
      P.step(c, s.a, c.dt, c.method); P.step(c, s.b, c.dt, c.method);
      P.step(c, s.shadow, c.dt / 2, c.method); P.step(c, s.shadow, c.dt / 2, c.method);
      for (const y of s.swarm) P.step(c, y, c.dt, c.method);
      s.carry -= c.dt; s.steps++; s.t = s.steps * c.dt;
      if (![s.a, s.b, s.shadow].every((y) => Number.isFinite(y[0]) && Math.abs(y[2]) < 1e5)) { s.t = MAX_T; break; } // the integrator blew up
      const d = P.poseDistance(s.a, s.b), n = P.poseDistance(s.a, s.shadow);
      if (s.parted === null && d > P.PARTED) s.parted = s.t;
      if (s.horizon === null && n > 0.1) s.horizon = s.t;
      const H = s.hist;
      if (s.t - H.t[H.t.length - 1] >= SAMPLE - 1e-9) { H.t.push(s.t); H.sep.push(d * R2D); H.num.push(n * R2D); H.drift.push((P.energy(c, s.a) - s.e0) / s.scale); }
    }
    const push = (p: number[], y: P.State) => { const q = tipOf(c, y); p.push(q[2], q[3]); if (p.length > TRAIL) p.splice(0, 2); };
    push(s.trailA, s.a);
    if (!s.swarm.length) push(s.trailB, s.b);
  }, [c]);

  useFrame(playing, (dt) => {
    if (drag.current) return;
    advance(dt * Number(speed));
    paint();
    if (sim.current.t >= MAX_T) setPlaying(false);
    since.current += dt;
    if (since.current > 0.15) { since.current = 0; setTick((n) => n + 1); }
  });

  const local = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect(), k = (Math.min(r.width, r.height) / 2 - 22) / (c.l1 + c.l2);
    return [(e.clientX - r.left - r.width / 2) / k, (e.clientY - r.top - r.height / 2) / k, k];
  };
  const pull = (e: React.PointerEvent) => {
    const [x, y] = local(e), r1 = (v: number) => Math.round(v * R2D * 10) / 10;
    if (drag.current === 1) patch({ th1: r1(Math.atan2(x, y)) });
    else { const a = c.th1 / R2D; patch({ th2: r1(Math.atan2(x - c.l1 * Math.sin(a), y - c.l1 * Math.cos(a))) }); }
  };
  const down = (e: React.PointerEvent) => {
    const [x, y, k] = local(e), q = tipOf(c, sim.current.a), d1 = Math.hypot(x - q[0], y - q[1]), d2 = Math.hypot(x - q[2], y - q[3]);
    if (Math.min(d1, d2) * k > 46) return;
    e.preventDefault();
    ref.current!.setPointerCapture(e.pointerId);
    wasPlaying.current = true;
    // Freeze the pose under the finger, so the ball does not jump.
    const s = sim.current.a, w = (v: number) => Math.round((v - 2 * Math.PI * Math.round(v / (2 * Math.PI))) * R2D * 10) / 10;
    drag.current = d1 < d2 ? 1 : 2;
    patch({ th1: w(s[0]), th2: w(s[1]) });
  };
  const up = () => { if (drag.current) { drag.current = 0; sim.current = start(c, many); setPlaying(wasPlaying.current); } };

  const s = sim.current, sep = s.hist.sep[s.hist.sep.length - 1], drift = Math.max(...s.hist.drift.map(Math.abs));
  const thin = useMemo(() => {
    const H = s.hist, k = Math.max(1, Math.ceil(H.t.length / 400)), pick = (a: number[]) => a.filter((_, i) => i % k === 0);
    return { t: pick(H.t), sep: pick(H.sep), num: pick(H.num) };
    // eslint-disable-next-line
  }, [s.hist.t.length, s]);
  const liveRecord = (): ExperimentRecord => makeRecord({
    exhibit: 'chaos', experiment: 'twin-run', kind: 'deterministic', method: `${P.METHOD_NAME[c.method]}, fixed output step dt = ${c.dt} s`, seeds: null, config: c,
    settings: { twin_offset_deg: P.epsDeg(c), parted_threshold_rad: P.PARTED },
    summary: { duration_s: s.t, parted_at_s: s.parted, arithmetic_horizon_s: s.horizon, max_energy_drift_rel: drift },
    columns: ['t_s', 'separation_deg', 'arithmetic_error_deg', 'energy_drift_rel'], rows: s.hist.t.map((x, i) => [x, s.hist.sep[i], Number.isFinite(s.hist.num[i]) ? s.hist.num[i] : null, s.hist.drift[i]]),
  });

  const ex = mode === 'research', deg = (v: number) => `${v.toFixed(1)}°`;
  const kg = (v: number) => `${v.toFixed(1)} kg`, met = (v: number) => `${v.toFixed(2)} m`;
  return <>
    <section className="bench" id="bench">
      <div className="stage">
        <canvas ref={ref} className="square" style={{ touchAction: 'pan-y' }} role="img" aria-label={t(L('Double pendulum. Drag a ball, or use the angle sliders.', 'ふりこ。{玉|たま}をドラッグするか、スライダーで{動|うご}かす。', '双摆。拖动小球，或使用角度滑块。'))}
          onPointerDown={down} onPointerMove={(e) => drag.current && pull(e)} onPointerUp={up} onPointerCancel={up} />
        <div className="transport">
          <button type="button" className="primary" onClick={() => { if (s.t >= MAX_T) reset(); setPlaying(!playing); }}><T v={playing ? L('Pause', '{止|と}める', '暂停') : L('Let go', '{放|はな}す', '松手')} /></button>
          <button type="button" onClick={() => { reset(); setPlaying(true); }}><T v={L('Start over', 'はじめから', '重新开始')} /></button>
          {!playing && <button type="button" className="quiet" onClick={() => { advance(0.02); setTick((n) => n + 1); }}><T v={L('One step', '1コマ', '走一步')} /></button>}
          <Choices<(typeof SPEEDS)[number]> hideLabel label={L('Speed', '{速|はや}さ', '速度')} value={speed} onChange={setSpeed} options={SPEEDS.map((v) => ({ v, label: L(`${v}×`, `${v}×`, `${v}×`) }))} />
        </div>
      </div>
      <div className="rail">
        <div className="readouts">
          <div><span><T v={L('Time', '{時間|じかん}', '时间')} /></span><b>{s.t.toFixed(1)} s</b></div>
          <div><span><T v={L('Gap between twins', 'ふたごの{差|さ}', '双胞胎的差距')} /></span><b>{sep < 1e-5 ? nice(sep) : sep < 0.01 ? sep.toFixed(5) : sep.toFixed(sep < 1 ? 2 : 0)}°</b></div>
          <div data-hot={s.parted !== null}><span><T v={L('They parted at', '{別|わか}れた{時刻|じこく}', '分开的时刻')} /></span><b>{s.parted === null ? '…' : `${s.parted.toFixed(1)} s`}</b></div>
        </div>
        <Choices label={L('Pendulums', 'ふりこの{数|かず}', '双摆数量')} value={many ? 'many' : 'two'} onChange={(v) => setMany(v === 'many')} options={[{ v: 'two', label: L('Twins', 'ふたご', '双胞胎') }, { v: 'many', label: L('Forty at once', '40こ{同時|どうじ}', '四十个一起') }]} />
        <Slider exact={ex} label={L('Upper arm angle', '{上|うえ}の{棒|ぼう}の{角度|かくど}', '上臂角度')} spec={S.th1} value={c.th1} format={deg} onChange={(th1) => patch({ th1 })} />
        <Slider exact={ex} label={L('Lower arm angle', '{下|した}の{棒|ぼう}の{角度|かくど}', '下臂角度')} spec={S.th2} value={c.th2} format={deg} onChange={(th2) => patch({ th2 })} />
        <Slider exact={ex} label={ex ? L('Starting gap, log₁₀ of degrees', 'はじめの{差|さ}（{度|ど}の log₁₀）', '起点差距（度的 log₁₀）') : L('Starting gap', 'はじめの{差|さ}', '起点差距')} spec={S.logEps} value={c.logEps} format={() => { const e = P.epsDeg(c); return `${e < 0.001 ? nice(e) : +e.toPrecision(2)}°`; }} onChange={(logEps) => patch({ logEps })} />
        <Choices label={L('Gravity', '{重力|じゅうりょく}', '重力')} value={String(c.g)} onChange={(g) => patch({ g: Number(g) })} options={[{ v: '1.62', label: L('Moon', '{月|つき}', '月球') }, { v: '9.81', label: L('Earth', '{地球|ちきゅう}', '地球') }, { v: '24.79', label: L('Jupiter', '{木星|もくせい}', '木星') }]} />
        {mode !== 'play' && <>
          {ex && <Slider exact label={L('Gravity g (m/s²)', '{重力|じゅうりょく} g (m/s²)', '重力 g (m/s²)')} spec={S.g} value={c.g} onChange={(g) => patch({ g })} />}
          <Slider exact={ex} label={L('Upper mass', '{上|うえ}の{重|おも}さ', '上球质量')} spec={S.m1} value={c.m1} format={kg} onChange={(m1) => patch({ m1 })} />
          <Slider exact={ex} label={L('Lower mass', '{下|した}の{重|おも}さ', '下球质量')} spec={S.m2} value={c.m2} format={kg} onChange={(m2) => patch({ m2 })} />
          <Slider exact={ex} label={L('Upper length', '{上|うえ}の{長|なが}さ', '上臂长度')} spec={S.l1} value={c.l1} format={met} onChange={(l1) => patch({ l1 })} />
          <Slider exact={ex} label={L('Lower length', '{下|した}の{長|なが}さ', '下臂长度')} spec={S.l2} value={c.l2} format={met} onChange={(l2) => patch({ l2 })} />
        </>}
        {ex && <>
          <Choices label={L('Integrator', '{計算|けいさん}{方法|ほうほう}', '积分方法')} value={c.method} onChange={(method) => patch({ method })} options={P.METHODS.map((v) => ({ v, label: L({ euler: 'Euler', rk2: 'RK2', rk4: 'RK4', midpoint: 'Symplectic', dp5: 'Adaptive DP5' }[v], { euler: 'Euler', rk2: 'RK2', rk4: 'RK4', midpoint: 'シンプレクティック', dp5: '{適応|てきおう} DP5' }[v], { euler: '欧拉', rk2: 'RK2', rk4: 'RK4', midpoint: '辛方法', dp5: '自适应 DP5' }[v]) }))} />
          <Slider exact label={L('Time step dt (s)', '{時間|じかん}の{刻|きざ}み dt（{秒|びょう}）', '时间步长 dt（秒）')} spec={S.dt} value={c.dt} onChange={(dt) => patch({ dt })} />
        </>}
      </div>
    </section>

    <section className="block">
      <LineChart title={L('How far apart are they?', 'どれだけはなれた？', '它们相差多远？')} xLabel={L('Time (s)', '{時間|じかん}（{秒|びょう}）', '时间（秒）')} yLabel={L('Angle between the two poses, degrees', 'ふたつの{姿勢|しせい}の{差|さ}（{度|ど}）', '两个姿态之间的角度差（度）')} logY table={mode !== 'play'}
        xDomain={[0, Math.max(10, s.t)]} yDomain={[Math.min(1e-6, P.epsDeg(c) / 10), 400]} refs={PARTED_REF}
        series={[{ name: L('Twins: a tiny difference at the start', 'ふたご：はじめの{小|ちい}さな{差|さ}', '双胞胎：起点有微小差别'), color: INK.blue, x: thin.t, y: thin.sep }, ...(mode === 'play' ? [] : [{ name: L('Computer’s own error: same start, half the time step', '{計算|けいさん}の{誤差|ごさ}：{同|おな}じ{始|はじ}め{方|かた}、{刻|きざ}みだけ{半分|はんぶん}', '电脑自身的误差：起点相同，步长减半'), color: INK.plum, dash: '6 5', x: thin.t, y: thin.num }])]} />
      {mode !== 'play' && <p className="note"><T v={L(`Energy is off by at most ${nice(drift)} of its full range. `, `エネルギーの{誤差|ごさ}は{最大|さいだい} ${nice(drift)}（{全体|ぜんたい}の{幅|はば}に{対|たい}して）。`, `能量误差最大为其变化范围的 ${nice(drift)}。`)} />{s.horizon !== null && <T v={L(`After ${s.horizon.toFixed(1)} s the arithmetic error exceeds 0.1 rad, so the exact path can no longer be trusted.`, `${s.horizon.toFixed(1)}{秒|びょう}から{後|あと}は{計算|けいさん}の{誤差|ごさ}が{大|おお}きく、{正確|せいかく}な{道|みち}すじとしては{信頼|しんらい}できない。`, `${s.horizon.toFixed(1)} 秒之后，计算误差超过 0.1 弧度，具体路径不再可信。`)} />}</p>}
      <div className="bar"><RecordBarLazy make={liveRecord} onSave={onSave} observation={s.parted === null ? `${t(L('Not parted within', 'まだ{別|わか}れていない', '尚未分开，已过'))} ${s.t.toFixed(1)} s` : `${t(L('Parted at', '{別|わか}れた{時刻|じこく}', '分开的时刻'))} ${s.parted.toFixed(1)} s`} /></div>
    </section>
    {ex && <Research config={c} patch={patch} setConfig={setConfig} onSave={onSave} mode={mode} />}
  </>;
}
const PARTED_REF = [{ y: P.PARTED * R2D, label: L('counts as parted (29°)', '「{別|わか}れた」とみなす（29°）', '视为分开（29°）') }];

/** Builds the record only when a button is pressed, not on every frame. */
function RecordBarLazy({ make, onSave, observation }: { make(): ExperimentRecord; onSave: RoomProps<P.PendulumConfig>['onSave']; observation: string }) {
  const [rec, setRec] = useState<ExperimentRecord | null>(null);
  return rec
    ? <><RecordBar record={rec} onSave={onSave} observation={observation} /><button type="button" className="quiet" onClick={() => setRec(null)}><T v={L('Discard', 'すてる', '丢弃')} /></button></>
    : <button type="button" onClick={() => setRec(make())}><T v={L('Keep this run', 'この{動|うご}きを{記録|きろく}する', '保留这次运行')} /></button>;
}

const VERDICT = {
  chaotic: L('Looks chaotic over this window', 'この{時間内|じかんない}ではカオスらしい', '在这段时间内看似混沌'),
  regular: L('Looks regular over this window', 'この{時間内|じかんない}では{規則的|きそくてき}らしい', '在这段时间内看似规则'),
  unclear: L('Undecided: run longer', '{判定|はんてい}できない：もっと{長|なが}く', '无法判断：请延长时间'),
};

function Research({ config: c, patch, onSave }: RoomProps<P.PendulumConfig>) {
  return <>
    <Rate c={c} onSave={onSave} /><AtlasBench c={c} patch={patch} onSave={onSave} /><Audit c={c} onSave={onSave} />
  </>;
}

interface RateRow { th1: number; th2: number; T: number; ftle: number; fit: number | null; part: number | null; v: keyof typeof VERDICT }
function Rate({ c, onSave }: { c: P.PendulumConfig; onSave: RoomProps<P.PendulumConfig>['onSave'] }) {
  const job = useJob(), [T0, setT0] = useState('60'), [cur, setCur] = useState<{ g: P.Growth; rec: ExperimentRecord } | null>(null), [log, setLog] = useState<RateRow[]>([]);
  const go = () => {
    const T = Number(T0);
    void job.run((function* () {
      const g = yield* P.ftleJob(c, P.initialState(c), T);
      const a = P.initialState(c), b = P.initialState(c, P.epsDeg(c)), ts: number[] = [], sep: number[] = [];
      let part: number | null = null;
      for (let i = 1; i * 0.005 <= T; i++) { P.rk4Step(c, a, 0.005); P.rk4Step(c, b, 0.005); const d = P.poseDistance(a, b); if (part === null && d > P.PARTED) part = i * 0.005; if (i % 10 === 0) { ts.push(i * 0.005); sep.push(d); } }
      return { g, part, fit: P.fitGrowth(ts, sep)?.slope ?? null };
    })(), ({ g, part, fit }) => {
      const v = P.verdict(g.ftle, c);
      setCur({ g, rec: makeRecord({ exhibit: 'chaos', experiment: 'divergence-rate', kind: 'deterministic', method: 'Benettin finite-time Lyapunov exponent, RK4, dt = 0.005 s, d0 = 1e-8, tau = 0.25 s', seeds: null, config: c, settings: { duration_s: T }, summary: { ftle_per_s: g.ftle, twin_fit_per_s: fit, parted_at_s: part, assessment: v }, columns: ['t_s', 'running_ftle_per_s', 'local_rate_per_s'], rows: g.t.map((x, i) => [x, g.lambda[i], g.perTau[i]]) }) });
      setLog((l) => [{ th1: c.th1, th2: c.th2, T, ftle: g.ftle, fit, part, v }, ...l].slice(0, 12));
    });
  };
  return <section className="block"><h2><T v={L('Measure the divergence rate', 'はなれる{速|はや}さをはかる', '测量发散率')} /></h2>
    <p className="lead"><T v={L('Runs the current settings and follows a neighbour 10⁻⁸ away. Try several starts and compare them in the table.', 'いまの{設定|せってい}で、10⁻⁸だけずれた{隣|となり}の{軌道|きどう}を{追|お}う。いろいろな{始|はじ}め{方|かた}を{比|くら}べよう。', '用当前设置运行，跟踪一条相距 10⁻⁸ 的邻近轨道。多试几个起点，在表中比较。')} /></p>
    <div className="bar"><Choices hideLabel label={L('Duration', '{長|なが}さ', '时长')} value={T0} onChange={setT0} options={['20', '60', '200', '600'].map((v) => ({ v, label: L(`${v} s`, `${v}{秒|びょう}`, `${v} 秒`) }))} /><RunButton job={job} onClick={go}><T v={L('Measure', 'はかる', '测量')} /></RunButton></div>
    {cur && <><LineChart title={L('Does the estimate settle?', '{推定値|すいていち}は{落|お}ち{着|つ}く？', '估计值稳定下来了吗？')} xLabel={L('Time averaged over (s)', '{平均|へいきん}した{時間|じかん}（{秒|びょう}）', '用于平均的时长（秒）')} yLabel={L('Running divergence rate (1/s)', '{発散率|はっさんりつ}（1/{秒|びょう}）', '累计发散率（1/秒）')} refs={[{ y: 0, label: L('no divergence', '{発散|はっさん}なし', '不发散') }]} series={[{ name: L('Finite-time exponent', '{有限|ゆうげん}{時間|じかん}{指数|しすう}', '有限时间指数'), color: INK.gold, x: cur.g.t, y: cur.g.lambda }]} />
      <RecordBar record={cur.rec} onSave={onSave} observation={`λ = ${cur.g.ftle.toFixed(3)} 1/s`} /></>}
    {log.length > 0 && <div className="scroll" tabIndex={0}><table><thead><tr><th>θ₁</th><th>θ₂</th><th><T v={L('Duration', '{長|なが}さ', '时长')} /></th><th>λ (1/s)</th><th><T v={L('Slope of twin gap', 'ふたごの{差|さ}の{傾|かたむ}き', '双胞胎差距的斜率')} /></th><th><T v={L('Parted at', '{別|わか}れた{時刻|じこく}', '分开的时刻')} /></th><th><T v={L('Assessment', '{判定|はんてい}', '判断')} /></th></tr></thead>
      <tbody>{log.map((r, i) => <tr key={i}><td>{r.th1}°</td><td>{r.th2}°</td><td>{r.T} s</td><td>{r.ftle.toFixed(3)}</td><td>{r.fit === null ? '–' : r.fit.toFixed(3)}</td><td>{r.part === null ? '–' : `${r.part.toFixed(1)} s`}</td><td><T v={VERDICT[r.v]} /></td></tr>)}</tbody></table></div>}
  </section>;
}

/** Dark blue → gold, monotone in lightness. */
export const heat = (x: number): [number, number, number] => {
  const u = Math.min(1, Math.max(0, x)), k = [[13, 30, 52], [28, 72, 110], [60, 130, 140], [214, 160, 40], [255, 236, 170]], i = Math.min(3, Math.floor(u * 4)), f = u * 4 - i;
  return [0, 1, 2].map((j) => Math.round(k[i][j] + (k[i + 1][j] - k[i][j]) * f)) as [number, number, number];
};

function AtlasBench({ c, patch, onSave }: { c: P.PendulumConfig; patch(p: Partial<P.PendulumConfig>): void; onSave: RoomProps<P.PendulumConfig>['onSave'] }) {
  const job = useJob(), t = useT(), [res, setRes] = useState('61'), [T0, setT0] = useState('20'), [out, setOut] = useState<{ a: P.Atlas; rec: ExperimentRecord; key: string } | null>(null), [tip, setTip] = useState('');
  const phys = JSON.stringify([c.m1, c.m2, c.l1, c.l2, c.g]);
  const top = useMemo(() => (out ? [...out.a.ftle].sort((a, b) => a - b)[Math.floor(out.a.ftle.length * 0.98)] : 1), [out]);
  const { ref, paint } = useCanvas((g, w, h) => {
    if (!out) return;
    const { n, ftle } = out.a, img = new ImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [r, gg, b] = heat(ftle[j * n + i] / top); img.data.set([r, gg, b, 255], ((n - 1 - j) * n + i) * 4); }
    const o = document.createElement('canvas'); o.width = o.height = n; o.getContext('2d')!.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false; g.drawImage(o, 0, 0, w, h);
    const x = ((c.th1 + 180) / 360) * w, y = (1 - (c.th2 + 180) / 360) * h;
    g.strokeStyle = '#000'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
  });
  useEffect(() => { paint(); });
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(), n = out!.a.n; const i = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))), j = Math.min(n - 1, Math.max(0, n - 1 - Math.floor(((e.clientY - r.top) / r.height) * n))); return { i, j, n }; };
  const go = () => { const n = Number(res), T = Number(T0); void job.run(P.atlasJob(c, n, T), (a) => setOut({ a, key: phys, rec: makeRecord({ exhibit: 'chaos', experiment: 'atlas', kind: 'deterministic', method: 'Finite-time Lyapunov exponent per release from rest, RK4, dt = 0.01 s, d0 = 1e-8, tau = 0.25 s; mirror symmetry used', seeds: null, config: c, settings: { grid: n, duration_s: T }, summary: { median_ftle_per_s: [...a.ftle].sort((p, q) => p - q)[Math.floor(a.ftle.length / 2)], share_regular_looking: a.ftle.filter((v) => P.verdict(v, c) === 'regular').length / a.ftle.length }, columns: ['theta1_deg', 'theta2_deg', 'ftle_per_s'], rows: Array.from(a.ftle, (v, k) => [P.cellAngle(k % n, n), P.cellAngle(Math.floor(k / n), n), v]) }) })); };
  return <section className="block"><h2><T v={L('Atlas of calm and chaos', 'おだやかとカオスの{地図|ちず}', '平静与混沌的地图')} /></h2>
    <p className="lead"><T v={L('Every pixel is a separate simulation, released from rest at that pair of angles. Bright means nearby starts separate fast. Click a point to load it.', '1{点|てん}ずつが{別々|べつべつ}のシミュレーション。{明|あか}るいほど、{差|さ}が{速|はや}くひろがる。{点|てん}をクリックすると、その{角度|かくど}で{始|はじ}められる。', '每个像素都是一次独立的模拟，从那一对角度静止释放。越亮，表示相近的起点分开得越快。点击任意一点即可载入。')} /></p>
    <div className="bar"><Choices hideLabel label={L('Grid', '{細|こま}かさ', '网格')} value={res} onChange={setRes} options={['31', '61', '121'].map((v) => ({ v, label: L(`${v} × ${v}`, `${v} × ${v}`, `${v} × ${v}`) }))} />
      <Choices hideLabel label={L('Duration', '{長|なが}さ', '时长')} value={T0} onChange={setT0} options={['10', '20', '60'].map((v) => ({ v, label: L(`${v} s each`, `{各|かく}${v}{秒|びょう}`, `每点 ${v} 秒`) }))} /><RunButton job={job} onClick={go}><T v={L('Draw the atlas', '{地図|ちず}をかく', '绘制地图')} /></RunButton></div>
    {out && <><div className="atlas"><div><canvas ref={ref} className="square map" role="img" aria-label={t(L('Map of divergence rate by starting angles. Use the angle sliders to move the marker.', '{角度|かくど}ごとの{発散率|はっさんりつ}の{地図|ちず}。', '按起始角度绘制的发散率地图。用角度滑块移动标记。'))}
      onPointerDown={(e) => { const { i, j, n } = at(e); patch({ th1: +P.cellAngle(i, n).toFixed(1), th2: +P.cellAngle(j, n).toFixed(1) }); }}
      onPointerMove={(e) => { const { i, j, n } = at(e); setTip(`θ₁ ${P.cellAngle(i, n).toFixed(0)}°, θ₂ ${P.cellAngle(j, n).toFixed(0)}°, λ ${out.a.ftle[j * n + i].toFixed(2)}/s`); }} onPointerLeave={() => setTip('')} />
      <div className="mapx"><span>−180°</span><span>θ₁ →</span><span>180°</span></div></div>
      <div className="scale"><p><T v={L('Vertical: θ₂ from −180° (bottom) to 180° (top)', 'たて：θ₂（{下|した} −180°、{上|うえ} 180°）', '纵向：θ₂，从 −180°（下）到 180°（上）')} /></p><div className="ramp" style={{ background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((v) => `rgb(${heat(v)})`).join(',')})` }} /><div className="mapx"><span>0</span><span>{nice(top)} /s</span></div><p className="readline">{tip || ' '}</p>
        {out.key !== phys && <p className="hint"><T v={L('Masses, lengths or gravity have changed since this atlas was drawn. Draw it again.', '{設定|せってい}が{変|か}わったので、{地図|ちず}をかき{直|なお}そう。', '绘制之后，质量、长度或重力已经改变。请重新绘制。')} /></p>}</div></div>
      <RecordBar record={out.rec} onSave={onSave} /></>}
  </section>;
}

function Audit({ c, onSave }: { c: P.PendulumConfig; onSave: RoomProps<P.PendulumConfig>['onSave'] }) {
  const job = useJob(), [T0, setT0] = useState('12'), [out, setOut] = useState<{ rows: P.AuditRow[]; rec: ExperimentRecord } | null>(null);
  const go = () => { const T = Number(T0); void job.run(P.auditJob(c, T, [0.02, 0.01, 0.005, 0.002, 0.001], ['euler', 'rk2', 'midpoint', 'rk4']), (rows) => setOut({ rows, rec: makeRecord({ exhibit: 'chaos', experiment: 'integrator-audit', kind: 'deterministic', method: 'Fixed-step integrators against Dormand–Prince 5(4) at tolerance 1e-13', seeds: null, config: c, settings: { duration_s: T }, summary: { best_pose_error_rad: Math.min(...rows.map((r) => r.poseError)) }, columns: ['method', 'dt_s', 'max_energy_drift_rel', 'pose_error_rad', 'trusted_until_s'], rows: rows.map((r) => [r.method, r.dt, Number.isFinite(r.maxDrift) ? r.maxDrift : null, r.poseError, r.horizon]) }) })); };
  const M = { euler: L('Euler', 'Euler', '欧拉'), rk2: L('RK2', 'RK2', 'RK2'), midpoint: L('Symplectic midpoint', 'シンプレクティック', '辛中点法'), rk4: L('RK4', 'RK4', 'RK4') }, col = { euler: INK.plum, rk2: INK.teal, midpoint: INK.blue, rk4: INK.gold }, dash = { euler: '2 4', rk2: '6 4', midpoint: '10 4', rk4: undefined };
  const ms = ['euler', 'rk2', 'midpoint', 'rk4'] as const;
  return <section className="block"><h2><T v={L('Audit the computer', 'コンピューターを{検査|けんさ}する', '检查电脑')} /></h2>
    <p className="lead"><T v={L('One start, many ways to calculate it. The reference is an adaptive method at a tolerance of 10⁻¹³. In chaotic motion even the reference is eventually wrong, so keep the duration short.', '{同|おな}じ{始|はじ}め{方|かた}を、いろいろな{方法|ほうほう}で{計算|けいさん}して{比|くら}べる。{基準|きじゅん}は{許容|きょよう}{誤差|ごさ}10⁻¹³の{適応法|てきおうほう}。カオスでは{基準|きじゅん}もいつかはずれるので、{短|みじか}い{時間|じかん}で{比|くら}べよう。', '同一个起点，用多种方法来算。参照是容差为 10⁻¹³ 的自适应方法。在混沌运动中，连参照最终也会出错，所以时长不要太长。')} /></p>
    <div className="bar"><Choices hideLabel label={L('Duration', '{長|なが}さ', '时长')} value={T0} onChange={setT0} options={['5', '12', '20'].map((v) => ({ v, label: L(`${v} s`, `${v}{秒|びょう}`, `${v} 秒`) }))} /><RunButton job={job} onClick={go}><T v={L('Run the audit', '{検査|けんさ}する', '开始检查')} /></RunButton></div>
    {out && <><div className="pair">
      {(['poseError', 'maxDrift'] as const).map((k) => <LineChart key={k} logX logY title={k === 'poseError' ? L('Is the pose right at the end?', '{最後|さいご}の{姿勢|しせい}は{正|ただ}しい？', '最后的姿态算对了吗？') : L('Is energy conserved?', 'エネルギーは{保|たも}たれた？', '能量守恒吗？')} xLabel={L('Time step (s)', '{刻|きざ}み（{秒|びょう}）', '时间步长（秒）')} yLabel={k === 'poseError' ? L('Pose error (rad)', '{姿勢|しせい}の{誤差|ごさ}（rad）', '姿态误差（弧度）') : L('Largest relative energy drift', 'エネルギー{誤差|ごさ}の{最大|さいだい}', '最大相对能量误差')} series={ms.map((m) => { const r = out.rows.filter((x) => x.method === m); return { name: M[m], color: col[m], dash: dash[m], dots: true, x: r.map((x) => x.dt), y: r.map((x) => x[k]) }; })} />)}</div>
      <RecordBar record={out.rec} onSave={onSave} /></>}
  </section>;
}
