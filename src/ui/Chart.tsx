import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Bi } from '../content/types';
import { L, T, useT } from './core';

export const C = { gold: '#C98F00', blue: '#4A7FE8', plum: '#B0509A', teal: '#1FB0A0', ink: '#EDF2F1', dim: '#A9BAC0' };

export interface Series { name: Bi; color: string; x: ArrayLike<number>; y: ArrayLike<number>; half?: ArrayLike<number>; dash?: string; dots?: boolean }
interface Props {
  title: Bi; series: Series[]; xLabel: Bi; yLabel: Bi; height?: number; logX?: boolean; logY?: boolean;
  xDomain?: [number, number]; yDomain?: [number, number]; refs?: { y?: number; x?: number; label: Bi }[]; table?: boolean; fmt?: (v: number) => string;
}

export const nice = (v: number) => {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a < 0.001 || a >= 1e6) {
    const [m, e] = v.toExponential(1).split('e'), p = [...String(Number(e))].map((c) => (c === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)])).join('');
    return Number(m) === 1 ? `10${p}` : `${Number(m)}×10${p}`;
  }
  return String(+v.toPrecision(a >= 100 ? 4 : 3));
};

function ticks(lo: number, hi: number, log: boolean, n: number): number[] {
  if (log) {
    const a = Math.ceil(Math.log10(lo) - 1e-9), b = Math.floor(Math.log10(hi) + 1e-9), s = Math.max(1, Math.ceil((b - a + 1) / n));
    return Array.from({ length: Math.max(0, Math.floor((b - a) / s) + 1) }, (_, i) => 10 ** (a + i * s));
  }
  const raw = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(raw)), k = [1, 2, 2.5, 5, 10].find((q) => q * m >= raw)! * m;
  const out: number[] = [];
  for (let v = Math.ceil(lo / k - 1e-9) * k; v <= hi + k * 1e-9; v += k) out.push(Math.abs(v) < k * 1e-9 ? 0 : v);
  return out;
}

/** Line chart drawn only from the arrays it is given. Values that cannot be shown on a log axis are skipped, not invented. */
export function LineChart({ title, series, xLabel, yLabel, height = 260, logX = false, logY = false, xDomain, yDomain, refs = [], table = true, fmt = nice }: Props) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(600), [hover, setHover] = useState<number | null>(null), t = useT(), clip = useId();
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(260, e.contentRect.width)));
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);
  const m = { l: 58, r: 14, t: 12, b: 44 }, iw = w - m.l - m.r, ih = height - m.t - m.b;

  const { sx, sy, x0, x1, y0, y1 } = useMemo(() => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const s of series) for (let i = 0; i < s.x.length; i++) {
      const x = s.x[i], y = s.y[i], h = s.half?.[i] || 0;
      if (!Number.isFinite(y) || (logY && y <= 0) || (logX && x <= 0)) continue;
      a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, logY ? y : y - h); d = Math.max(d, y + h);
    }
    if (!Number.isFinite(a)) { a = logX ? 1 : 0; b = logX ? 10 : 1; c = logY ? 0.1 : 0; d = 1; }
    if (!logY) { for (const r of refs) if (r.y !== undefined) { c = Math.min(c, r.y); d = Math.max(d, r.y); } const p = (d - c || Math.abs(d) || 1) * 0.06; c -= c === 0 ? 0 : p; d += p; }
    else if (d / c < 10) { c /= 3; d *= 3; }
    if (a === b) b = logX ? a * 10 : a + 1;
    [a, b] = xDomain ?? [a, b]; [c, d] = yDomain ?? [c, d];
    const f = (log: boolean, lo: number, hi: number, v: number) => (log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo));
    return { x0: a, x1: b, y0: c, y1: d, sx: (v: number) => m.l + f(logX, a, b, v) * iw, sy: (v: number) => m.t + (1 - f(logY, c, d, v)) * ih };
  }, [series, logX, logY, xDomain, yDomain, iw, ih, refs]);

  const path = (s: Series) => {
    let d = '', pen = false;
    for (let i = 0; i < s.x.length; i++) {
      const y = s.y[i];
      if (!Number.isFinite(y) || (logY && y <= 0)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${sx(s.x[i]).toFixed(1)},${sy(y).toFixed(1)}`; pen = true;
    }
    return d;
  };
  const band = (s: Series) => {
    const pts = Array.from(s.x, (x, i) => ({ x, u: s.y[i] + s.half![i], l: s.y[i] - s.half![i] })).filter((p) => Number.isFinite(p.u) && Number.isFinite(p.l));
    if (!pts.length) return '';
    const Y = (v: number) => sy(logY ? Math.max(v, y0) : v).toFixed(1);
    return `M${pts.map((p) => `${sx(p.x).toFixed(1)},${Y(p.u)}`).join('L')}L${pts.reverse().map((p) => `${sx(p.x).toFixed(1)},${Y(p.l)}`).join('L')}Z`;
  };

  const main = series.reduce((a, s) => (s.x.length > a.x.length ? s : a), series[0]);
  const at = (s: Series, x: number) => { let b = -1, d = Infinity; for (let i = 0; i < s.x.length; i++) { const e = Math.abs(sx(s.x[i]) - sx(x)); if (e < d) { d = e; b = i; } } return b; };
  const move = (cx: number) => {
    const r = box.current!.getBoundingClientRect(), px = cx - r.left;
    let b = 0, d = Infinity;
    for (let i = 0; i < (main?.x.length ?? 0); i++) { const e = Math.abs(sx(main.x[i]) - px); if (e < d) { d = e; b = i; } }
    setHover(main?.x.length ? b : null);
  };
  const hi = hover !== null && main && hover < main.x.length ? main.x[hover] : null;
  const rows = main ? Array.from(main.x).filter((_, i) => i % Math.max(1, Math.ceil(main.x.length / 25)) === 0 || i === main.x.length - 1) : [];

  return (
    <figure className="chart">
      <figcaption><T v={title} /></figcaption>
      {series.length > 1 && <ul className="legend">{series.map((s, i) => (
        <li key={i}><svg width="26" height="10" aria-hidden="true"><line x1="1" x2="25" y1="5" y2="5" stroke={s.color} strokeWidth="3" strokeDasharray={s.dash} /></svg><span><T v={s.name} /></span></li>
      ))}</ul>}
      <div ref={box} className="plot" onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setHover(null)}>
        <svg width={w} height={height} role="img" aria-label={`${t(title)}. ${t(yLabel)} / ${t(xLabel)}.`}>
          <clipPath id={clip}><rect x={m.l} y={m.t - 3} width={iw + 4} height={ih + 6} /></clipPath>
          {ticks(y0, y1, logY, 5).map((v) => <g key={v} className="tick"><line x1={m.l} x2={w - m.r} y1={sy(v)} y2={sy(v)} /><text x={m.l - 8} y={sy(v)} dy=".32em" textAnchor="end">{fmt(v)}</text></g>)}
          {ticks(x0, x1, logX, Math.max(3, Math.floor(iw / 90))).map((v) => <text key={v} className="tx" x={sx(v)} y={height - m.b + 18} textAnchor="middle">{nice(v)}</text>)}
          <text className="ax" x={m.l + iw / 2} y={height - 6} textAnchor="middle">{t(xLabel)}</text>
          <g clipPath={`url(#${clip})`}>
            {refs.map((r, i) => r.y !== undefined ? <line key={i} className="ref" x1={m.l} x2={w - m.r} y1={sy(r.y)} y2={sy(r.y)} /> : <line key={i} className="ref" y1={m.t} y2={m.t + ih} x1={sx(r.x!)} x2={sx(r.x!)} />)}
            {series.map((s, i) => s.half && <path key={`b${i}`} d={band(s)} fill={s.color} opacity=".22" />)}
            {series.map((s, i) => <path key={i} d={path(s)} fill="none" stroke={s.color} strokeWidth="2.2" strokeDasharray={s.dash} strokeLinejoin="round" />)}
            {series.map((s, i) => s.dots && Array.from(s.x, (x, j) => Number.isFinite(s.y[j]) && <circle key={`${i}-${j}`} cx={sx(x)} cy={sy(s.y[j])} r="4" fill={s.color} />))}
            {hi !== null && <line className="cross" x1={sx(hi)} x2={sx(hi)} y1={m.t} y2={m.t + ih} />}
          </g>
          {refs.map((r, i) => r.y !== undefined ? <text key={i} className="reft" x={w - m.r - 4} y={sy(r.y) - 6} textAnchor="end">{t(r.label)}</text> : <text key={i} className="reft" x={sx(r.x!) + 5} y={m.t + 11}>{t(r.label)}</text>)}
        </svg>
        {hi !== null && <div className="tip" style={sx(hi) > w / 2 ? { right: w - sx(hi) + 10 } : { left: sx(hi) + 10 }}>
          <b>{t(xLabel)}: {nice(hi)}</b>
          {series.map((s, i) => { const j = at(s, hi); return j >= 0 && <span key={i}><i style={{ background: s.color }} />{t(s.name)}: {Number.isFinite(s.y[j]) ? nice(s.y[j]) : '–'}{s.half && Number.isFinite(s.half[j]) ? ` ± ${nice(s.half[j])}` : ''}</span>; })}
        </div>}
      </div>
      <p className="ylab"><T v={L('Vertical axis: ', 'たてじく：', '纵轴：')} /><T v={yLabel} />{logY && <T v={L(' (each step up is 10 times more, or a fixed multiple)', '（ひとつ{上|うえ}へ{行|い}くと{何倍|なんばい}にもなる{目|め}もり）', '（每上一格都是 10 倍，或固定的倍数）')} />}</p>
      {table && rows.length > 0 && <details className="data"><summary><T v={L('Show as table', '{表|ひょう}で{見|み}る', '以表格显示')} /></summary>
        <div className="scroll" tabIndex={0}><table><thead><tr><th>{t(xLabel)}</th>{series.map((s, i) => <th key={i}>{t(s.name)}</th>)}</tr></thead>
          <tbody>{rows.map((x, i) => <tr key={i}><td>{nice(x)}</td>{series.map((s, k) => { const j = at(s, x); return <td key={k}>{j >= 0 && Number.isFinite(s.y[j]) ? nice(s.y[j]) : '–'}</td>; })}</tr>)}</tbody></table></div>
      </details>}
    </figure>
  );
}
