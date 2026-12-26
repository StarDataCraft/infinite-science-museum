import { useEffect, useRef, useState } from 'react';
import { outcome, type Bi, type Challenge, type ExhibitContent, type Guess, type Inquiry, type InquiryResult, type Measured, type Outcome } from '../content/types';
import { download, makeRecord, toCSV, toJSON, type ExperimentRecord } from '../engine/record';
import type { Prediction } from '../notebook/store';
import { CLOSE, GAP, L, OPEN, RunButton, STOP, Speak, T, Tex, useJob, useT } from './core';

export const GUESS_LABEL: Record<Guess, Bi> = {
  increase: L('Goes up', 'ふえる', '增加'), decrease: L('Goes down', 'へる', '减少'), same: L('Stays about the same', 'ほとんど{同|おな}じ', '基本不变'), unsure: L('Not sure', 'わからない', '不确定'),
};
export const OUTCOME_LABEL: Record<Outcome, Bi> = { increase: L('went up', 'ふえた', '增加了'), decrease: L('went down', 'へった', '减少了'), same: L('stayed about the same', 'ほとんど{同|おな}じだった', '基本没变') };

const show = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d) : '> 60');

type Save = (x: { record?: ExperimentRecord | null; prediction?: Prediction | null; observation?: string }) => void;

/** Save / CSV / JSON for one finished experiment. */
export function RecordBar({ record, onSave, observation }: { record: ExperimentRecord; onSave: Save; observation?: string }) {
  const name = `${record.exhibit}-${record.experiment}-${record.createdAt.slice(0, 19).replace(/[:T]/g, '-')}`;
  return (
    <div className="bar">
      <button type="button" onClick={() => onSave({ record, observation })}><T v={L('Save to notebook', 'ノートに{残|のこ}す', '保存到笔记本')} /></button>
      <button type="button" className="quiet" onClick={() => download(`${name}.csv`, toCSV(record), 'text/csv')}>CSV</button>
      <button type="button" className="quiet" onClick={() => download(`${name}.json`, toJSON(record), 'application/json')}>JSON</button>
      <span className="note">{record.kind === 'stochastic' ? <T v={L(`${record.seeds!.length} seeds recorded`, `シード ${record.seeds!.length} {個|こ}を{記録|きろく}`, `已记录 ${record.seeds!.length} 个随机种子`)} /> : <T v={L('Deterministic: no seeds needed', '{決定論|けっていろん}{的|てき}：シードなし', '确定性实验：不需要随机种子')} />}</span>
    </div>
  );
}

function InquiryCard<C extends Record<string, unknown>>({ q, exhibit, onSave, onOpen }: { q: Inquiry<C>; exhibit: ExhibitContent<C>['id']; onSave: Save; onOpen(c: C): void }) {
  const [guess, setGuess] = useState<Guess | null>(null), [res, setRes] = useState<InquiryResult | null>(null), job = useJob(), t = useT();
  const out = res && outcome(res, q.tolerance);
  const start = (g: Guess | null) => { setGuess(g); setRes(null); void job.run(q.run(q.before, q.after), setRes); };
  const max = res ? Math.max(...[res.before, res.after].filter(Number.isFinite), 1e-9) : 1;
  const row = (l: Bi, v: number) => (
    <div className="ba"><span><T v={l} /></span><div className="track"><i style={{ width: `${Number.isFinite(v) ? (Math.max(0, v) / max) * 100 : 100}%` }} /></div><b>{show(v, q.digits)} <T v={q.unit} /></b></div>
  );
  return (
    <article className="inquiry label-card">
      <h3><T v={q.question} /></h3>
      {!res && !job.busy && <>
        <div className="guesses" role="group" aria-label={t(L('Your prediction', '{予想|よそう}', '你的预测'))}>
          {(Object.keys(GUESS_LABEL) as Guess[]).map((g) => <button type="button" key={g} onClick={() => start(g)}><T v={GUESS_LABEL[g]} /></button>)}
        </div>
        <button type="button" className="link" onClick={() => start(null)}><T v={L('Skip the prediction and just run it', '{予想|よそう}しないで、すぐ{実験|じっけん}する', '跳过预测，直接运行')} /></button>
      </>}
      {job.busy && <p className="busy"><T v={L('Running the experiment', '{実験中|じっけんちゅう}', '实验进行中')} /> {Math.round((job.progress ?? 0) * 100)}%</p>}
      {res && out && <div className="reveal" aria-live="polite">
        <p className="metric"><T v={q.metric} /></p>
        {row(q.beforeLabel, res.before)}{row(q.afterLabel, res.after)}
        <p className="verdict">{guess && guess !== 'unsure' && <><T v={L('You predicted', '{予想|よそう}は', '你预测')} /><T v={OPEN} /><T v={GUESS_LABEL[guess]} /><T v={CLOSE} /><T v={STOP} /></>}<T v={L('It', '{結果|けっか}は', '结果')} /><T v={GAP} /><b><T v={OUTCOME_LABEL[out]} /></b><T v={STOP} />
          {guess && guess !== 'unsure' && (guess === out ? <T v={L('Your model of this world holds here.', '{予想|よそう}と{合|あ}っていたね。', '你对这个世界的理解，在这里是对的。')} /> : <T v={L('A surprise. Those are the useful ones.', 'びっくり！ そこに{発見|はっけん}があるよ。', '意外！有用的正是这些意外。')} />)}</p>
        <p><T v={q.explain} /></p>
        <p className="wonder"><T v={q.wonder} /></p>
        <div className="bar">
          <button type="button" onClick={() => { onOpen(q.after); document.getElementById('bench')?.scrollIntoView({ block: 'start' }); }}><T v={L('Open this setting in the room', 'この{設定|せってい}で{動|うご}かす', '在展厅里打开这个设置')} /></button>
          <button type="button" className="quiet" onClick={() => onSave({
            prediction: guess ? { inquiry: q.id, guess, outcome: out } : null,
            observation: `${t(q.metric)}: ${t(q.beforeLabel)} ${show(res.before, q.digits)} ${t(q.unit)}, ${t(q.afterLabel)} ${show(res.after, q.digits)} ${t(q.unit)}`,
            record: makeRecord({ exhibit, experiment: q.id, kind: res.seeds ? 'stochastic' : 'deterministic', method: q.method, seeds: res.seeds ?? null, config: q.after, settings: { before_config: JSON.stringify(q.before) }, summary: { before: Number.isFinite(res.before) ? res.before : null, after: Number.isFinite(res.after) ? res.after : null, outcome: out }, columns: ['condition', 'value'], rows: [[q.beforeLabel.en, Number.isFinite(res.before) ? res.before : null], [q.afterLabel.en, Number.isFinite(res.after) ? res.after : null]] }),
          })}><T v={L('Save to notebook', 'ノートに{残|のこ}す', '保存到笔记本')} /></button>
          <button type="button" className="quiet" onClick={() => { setRes(null); setGuess(null); }}><T v={L('Ask me again', 'もう{一度|いちど}', '再问我一次')} /></button>
        </div>
        <p className="fine">{q.method}</p>
      </div>}
    </article>
  );
}

export function Inquiries<C extends Record<string, unknown>>({ x, onSave, onOpen }: { x: ExhibitContent<C>; onSave: Save; onOpen(c: C): void }) {
  return (
    <section className="block" aria-labelledby="inq"><h2 id="inq"><T v={L('What do you think will happen?', 'どうなると{思|おも}う？', '你觉得会发生什么？')} /></h2>
      <p className="lead"><T v={L('Make a guess, then let the machine answer. There is no score.', '{予想|よそう}してから、{実験|じっけん}してみよう。{点数|てんすう}はつかないよ。', '先猜，再让机器来回答。不计分。')} /></p>
      <div className="cards">{x.inquiries.map((q) => <InquiryCard key={q.id} q={q} exhibit={x.id} onSave={onSave} onOpen={onOpen} />)}</div>
    </section>
  );
}

export function Ideas<C>({ x }: { x: ExhibitContent<C> }) {
  return <section className="block ideas">{x.ideas.map((i) => <article key={i.title.en} className="label-card"><h3><T v={i.title} /></h3><p><T v={i.body} /></p><Speak lines={[i.title, i.body]} /></article>)}</section>;
}

function ChallengeCard<C>({ c, config }: { c: Challenge<C>; config: C }) {
  const [res, setRes] = useState<Measured[] | null>(null), [hint, setHint] = useState(false), job = useJob();
  useEffect(() => setRes(null), [config]);
  const ok = res?.every((m) => m.ok);
  return (
    <article className="challenge">
      <h3><T v={c.title} /></h3><p><T v={c.goal} /></p>
      <div className="bar"><RunButton job={job} onClick={() => void job.run(c.check(config), setRes)}><T v={L('Test my current settings', 'いまの{設定|せってい}でたしかめる', '检验当前设置')} /></RunButton>
        <button type="button" className="link" aria-expanded={hint} onClick={() => setHint(!hint)}><T v={hint ? L('Hide hint', 'ヒントをかくす', '收起提示') : L('Hint', 'ヒント', '提示')} /></button></div>
      {hint && <p className="hint"><T v={c.hint} /></p>}
      <div aria-live="polite">{res && <><ul className="checks">{res.map((m, i) => <li key={i} data-ok={m.ok}><span className="mark" aria-hidden="true">{m.ok ? '✓' : '○'}</span><T v={m.label} />: <b>{m.value}</b><span className="sr"> <T v={m.ok ? L('met', '{達成|たっせい}', '已满足') : L('not yet', 'まだ', '尚未满足')} /></span></li>)}</ul>
        <p className="verdict"><T v={ok ? L('You did it, and the numbers prove it. Can you find a second, different solution?', 'できた！ {数字|すうじ}が{証明|しょうめい}しているよ。{別|べつ}の{答|こた}えも{見|み}つかるかな？', '你做到了，数字可以证明。还能找到另一种解法吗？') : L('Not yet. Change something and test again.', 'もうすこし。どこかを{変|か}えて、もう{一度|いちど}。', '还没有。改动一点，再试一次。')} /></p></>}</div>
    </article>
  );
}
export function Challenges<C>({ x, config }: { x: ExhibitContent<C>; config: C }) {
  return <section className="block" aria-labelledby="chal"><h2 id="chal"><T v={L('Challenges', 'ちょうせん', '挑战')} /></h2>
    <p className="lead"><T v={L('Each has more than one solution. The museum tests your settings by running them.', '{答|こた}えはひとつじゃない。{設定|せってい}を{本当|ほんとう}に{動|うご}かしてたしかめるよ。', '每个挑战都不止一个答案。博物馆会真正运行你的设置来检验。')} /></p>
    <div className="challenges">{x.challenges.map((c) => <ChallengeCard key={c.id} c={c} config={config} />)}</div></section>;
}

export function MathNotes<C>({ x }: { x: ExhibitContent<C> }) {
  return <section className="block label-card notes" aria-labelledby="math">
    <h2 id="math"><T v={L('The mathematics', '{数学|すうがく}ノート', '数学')} /></h2>
    {x.math.map((m) => <article key={m.title.en}><h3><T v={m.title} /></h3><p><T v={m.body} /></p>{m.tex.map((s) => <Tex key={s} src={s} />)}</article>)}
    <h3><T v={L('What these results do not show', 'この{結果|けっか}からは{言|い}えないこと', '这些结果不能说明什么')} /></h3><ul>{x.cautions.map((c) => <li key={c.en}><T v={c} /></li>)}</ul>
    <h3><T v={L('Open questions to investigate here', 'ここで{調|しら}べられる{問|と}い', '可以在这里研究的开放问题')} /></h3><ul>{x.open.map((c) => <li key={c.en}><T v={c} /></li>)}</ul>
    <h3><T v={L('References', '{参考|さんこう}{文献|ぶんけん}', '参考文献')} /></h3><ul className="refs">{x.references.map((r) => <li key={r} lang="en">{r}</li>)}</ul>
  </section>;
}

export interface Draft { observation: string; interpretation: string; questions: string }
/** The notebook card. Everything is optional, so saving never becomes homework. */
export function SaveDialog({ open, observation, onClose, onSave }: { open: boolean; observation: string; onClose(): void; onSave(d: Draft): void }) {
  const ref = useRef<HTMLDialogElement>(null), [d, setD] = useState<Draft>({ observation: '', interpretation: '', questions: '' });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) { setD({ observation, interpretation: '', questions: '' }); el.showModal(); }
    if (!open && el.open) el.close();
  }, [open, observation]);
  const area = (k: keyof Draft, l: Bi) => <label><span><T v={l} /></span><textarea rows={3} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>;
  return (
    <dialog ref={ref} className="label-card save" onClose={onClose} aria-labelledby="save-h">
      <form onSubmit={(e) => { e.preventDefault(); onSave(d); }}>
        <h2 id="save-h"><T v={L('Add to your notebook', 'ノートに{残|のこ}す', '添加到笔记本')} /></h2>
        <p className="fine"><T v={L('Settings and data are saved for you. Notes are optional.', '{設定|せってい}とデータは{自動|じどう}で{残|のこ}るよ。メモは{書|か}かなくてもいい。', '设置和数据会自动保存，笔记写不写都行。')} /></p>
        {area('observation', L('What I saw', '{見|み}たこと', '我看到了什么'))}{area('interpretation', L('What I think it means', '{考|かんが}えたこと', '我认为这说明什么'))}{area('questions', L('What I still wonder', 'まだふしぎなこと', '我还想知道什么'))}
        <div className="bar"><button type="submit" className="primary"><T v={L('Save', '{残|のこ}す', '保存')} /></button><button type="button" className="quiet" onClick={onClose}><T v={L('Cancel', 'やめる', '取消')} /></button></div>
      </form>
    </dialog>
  );
}
