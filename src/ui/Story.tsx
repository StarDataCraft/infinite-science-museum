import { useMemo, useRef, useState } from 'react';
import type { Bi } from '../content/types';
import { STORIES, type FigureId } from '../content/story';
import { BOXES, LIARS, boxAverage, boxQuestions, firstVisits, foldedMetres, mealsMissed, tenfoldTimes } from '../content/storyData';
import type { ExhibitId } from '../engine/record';
import { L, Speak, T, Tex, useT } from './core';

const Bar = ({ label, share, value }: { label: React.ReactNode; share: number; value: React.ReactNode }) => (
  <div className="ba"><span>{label}</span><div className="track"><i style={{ width: `${Math.max(0, share) * 100}%` }} /></div><b>{value}</b></div>
);
const metres = (m: number) => (m < 0.01 ? `${+(m * 1000).toPrecision(2)} mm` : m < 1 ? `${+(m * 100).toPrecision(2)} cm` : `${Math.round(m)} m`);
const count = (n: number): Bi => L(`${n} question${n === 1 ? '' : 's'}`, `${n}{回|かい}`, `${n} 个问题`);

function Figure({ id }: { id: FigureId }) {
  const tens = useMemo(() => (id === 'tenfold' ? tenfoldTimes() : []), [id]), t = useT();
  if (id === 'folds') return <div className="fig">{[0, 5, 10, 15, 20].map((n) => <Bar key={n} label={<T v={L(`${n} folds`, `${n}{回|かい}`, `折 ${n} 次`)} />} share={foldedMetres(n) / foldedMetres(20)} value={metres(foldedMetres(n))} />)}</div>;
  if (id === 'tenfold') return <div className="fig"><p className="fine"><T v={L('Time at which the gap first reached each size', '{差|さ}がその{大|おお}きさになった{時刻|じこく}', '差距第一次达到各个大小的时刻')} /></p>{tens.map((x) => <Bar key={x.gap} label={`${+x.gap.toPrecision(1)}°`} share={x.t / tens[tens.length - 1].t} value={<>{x.t.toFixed(1)} <T v={L('s', '{秒|びょう}', '秒')} /></>} />)}</div>;
  if (id === 'halving') return <div className="fig halving" role="img" aria-label={t(L('Eight boxes, then four, then two, then one', '8つ、4つ、2つ、1つと{箱|はこ}が{減|へ}る', '盒子从 8 个减到 4 个、2 个、1 个'))}>{[8, 4, 2, 1].map((n, r) => <div key={n}>{Array.from({ length: 8 }, (_, i) => <i key={i} data-on={i >= 4 && i < 4 + n ? true : n === 8} />)}<span><T v={r ? count(r) : L('start', 'はじめ', '开始')} /></span></div>)}</div>;
  if (id === 'boxes') return <div className="fig">{BOXES.map((p, i) => <Bar key={i} label={<T v={L(`Box ${i + 1}, chance ${p * 100}%`, `{箱|はこ}${i + 1}（${p * 100}%）`, `盒子 ${i + 1}（${p * 100}%）`)} />} share={boxQuestions[i] / 3} value={<T v={count(boxQuestions[i])} />} />)}<p className="sum"><T v={L(`Average: ${boxAverage} questions`, `{平均|へいきん}：${boxAverage}{回|かい}`, `平均：${boxAverage} 个问题`)} /></p></div>;
  if (id === 'liar') return <div className="fig"><p className="fine"><T v={L('What one answer is worth, in bits', '{答|こた}え1{回|かい}の{価値|かち}（ビット）', '一个回答值多少比特')} /></p>{LIARS.map((x, i) => <Bar key={i} label={<T v={[L('Never lies', 'うそをつかない', '从不说谎'), L('Lies half the time', '{半分|はんぶん}うそ', '一半时候说谎'), L('Always lies', 'いつもうそ', '永远说谎')][i]} />} share={x.bits} value={x.bits.toFixed(0)} />)}</div>;
  if (id === 'costs') { const m = mealsMissed(); return <div className="fig"><p className="fine"><T v={L('Good meals missed in every 100', '100{回|かい}のうち、のがしたおいしい{食事|しょくじ}', '每 100 顿里错过的满意的饭')} /></p><Bar label={<T v={L('Stuck at B', 'ずっとB', '困在 B')} />} share={m.stuck / 20} value={Math.round(m.stuck)} /><Bar label={<T v={L('At A, but random 1 time in 10', 'A、でも10{回|かい}に1{回|かい}{気|き}まぐれ', '常去 A，十次里随便挑一次')} />} share={m.curious / 20} value={Math.round(m.curious)} /></div>; }
  const v = firstVisits();
  return <div className="fig"><div className="hundred" role="img" aria-label={t(L(`${v.stuck} of 100 squares are marked`, `100ますのうち${v.stuck}ますに{色|いろ}`, `100 个方格中有 ${v.stuck} 个被标出`))}>{Array.from({ length: 100 }, (_, i) => <i key={i} data-on={i < v.stuck} />)}</div><p className="sum"><T v={L(`Marked: the ${v.stuck} who will never go back to A`, `{色|いろ}つき：もうAに{行|い}かない${v.stuck}{人|にん}`, `标出的 ${v.stuck} 位，再也不会去 A`)} /></p></div>;
}

/** One idea at a time. Nothing is locked: any step can be opened first. */
export function Story({ id }: { id: ExhibitId }) {
  const s = STORIES[id], [n, setN] = useState(0), step = s.steps[n], last = n === s.steps.length - 1, head = useRef<HTMLHeadingElement>(null), t = useT();
  const go = (k: number, focus = false) => { setN(k); if (focus) requestAnimationFrame(() => head.current?.focus()); };
  return <section className="block" aria-labelledby="story"><h2 id="story"><T v={s.title} /></h2>
    <p className="lead"><T v={L('From an everyday example to the formula, one step at a time.', '{身近|みぢか}なたとえから{式|しき}まで、{一歩|いっぽ}ずつ。', '从生活里的例子讲到公式，一次一小步。')} /></p>
    <nav className="steps" aria-label={t(L('Steps', 'ステップ', '步骤'))}>{s.steps.map((x, i) => <button key={i} type="button" aria-current={i === n ? 'step' : undefined} aria-label={`${i + 1}. ${t(x.title)}`} onClick={() => go(i)}>{i + 1}</button>)}</nav>
    <article className="label-card story" data-plain={!step.figure && !step.tex}>
      <div className="say"><h3 ref={head} tabIndex={-1}><T v={step.title} /></h3><p><T v={step.body} /></p>
        <div className="bar">{!last && <button type="button" className="primary" onClick={() => go(n + 1, true)}><T v={L('Next step', 'つぎへ', '下一步')} /></button>}{last && <button type="button" onClick={() => go(0, true)}><T v={L('From the beginning', 'はじめから', '从头再看')} /></button>}<Speak key={n} lines={[step.title, step.body]} /></div></div>
      {step.figure && <Figure id={step.figure} />}{step.tex && <div className="fig"><Tex src={step.tex} /></div>}
    </article></section>;
}
