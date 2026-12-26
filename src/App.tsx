import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { EXHIBITS, EXHIBIT_IDS, SPECS } from './content';
import type { Bi, ExhibitContent } from './content/types';
import { defaults, sanitize } from './engine/params';
import type { ExhibitId, ExperimentRecord } from './engine/record';
import { ChaosRoom } from './exhibits/ChaosRoom';
import { ExploreRoom } from './exhibits/ExploreRoom';
import { InfoRoom } from './exhibits/InfoRoom';
import { load, merge, MODES, newId, parseNotebook, save, type Entry, type Mode, type Prediction, type Store } from './notebook/store';
import { Ctx, L, LANGS, LOCALE, Speak, T, useT, type AppCtx, type Lang, type RoomProps } from './ui/core';
import { Lobby } from './ui/Lobby';
import { MODE_LABEL, NotebookPage } from './ui/NotebookPage';
import { Story } from './ui/Story';
import { Challenges, Ideas, Inquiries, MathNotes, SaveDialog } from './ui/panels';

type Cfg = Record<string, unknown>;
type Route = { page: 'lobby' } | { page: 'notebook' } | { page: 'room'; id: ExhibitId; mode: Mode };
const parse = (h: string): Route => {
  const [a, b] = h.replace(/^#\/?/, '').split('/');
  if (a === 'notebook') return { page: 'notebook' };
  if (EXHIBIT_IDS.includes(a as ExhibitId)) return { page: 'room', id: a as ExhibitId, mode: MODES.includes(b as Mode) ? (b as Mode) : 'play' };
  return { page: 'lobby' };
};
const storage = (): Store | null => { try { const s = window.localStorage; s.setItem('ism.probe', '1'); s.removeItem('ism.probe'); return s; } catch { return null; } };
const ROOMS = { chaos: ChaosRoom, information: InfoRoom, exploration: ExploreRoom } as unknown as Record<ExhibitId, (p: RoomProps<Cfg>) => ReactNode>;
const MODE_SUB: Record<Mode, Bi> = { play: L('Touch it', 'さわってみる', '先摸摸看'), understand: L('Predict and explain', '{予想|よそう}して{考|かんが}える', '先猜，再解释'), research: L('Measure and record', 'はかって{記録|きろく}する', '测量并记录') };

const LANG_NAME: Record<Lang, string> = { zh: '中文', en: 'English', ja: '日本語' };

/** A mark of nested doorways: rooms within rooms. */
const Logo = () => <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M2 38V3h36v35z" fill="#1B3A5B" /><path d="M9 38V10h24v28z" fill="#17614C" /><path d="M15 38V16h13v22z" fill="#8A3350" /><path d="M19 38V22h6v16z" fill="#F0B429" /></svg>;

class Guard extends Component<{ children: ReactNode; reset(): void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <div className="label-card oops" role="alert"><h2><T v={L('This room stopped working', 'この{部屋|へや}が{止|と}まってしまった', '这个展厅停住了')} /></h2><p><T v={L('Your notebook is safe. Reset the room to its starting settings and try again.', 'ノートは{無事|ぶじ}だよ。{最初|さいしょ}の{設定|せってい}にもどして、もう{一度|いちど}{試|ため}してね。', '你的笔记本没有受影响。把展厅恢复到初始设置，再试一次。')} /></p><button type="button" className="primary" onClick={() => { this.props.reset(); this.setState({ bad: false }); }}><T v={L('Reset the room', '{部屋|へや}をもどす', '重置展厅')} /></button></div> : this.props.children; }
}

function Room({ id, mode, config, setConfig, saveEntry }: { id: ExhibitId; mode: Mode; config: Cfg; setConfig(c: Cfg): void; saveEntry: AppCtx['saveEntry'] }) {
  const x = EXHIBITS[id] as unknown as ExhibitContent<Cfg>, View = ROOMS[id], t = useT();
  const [draft, setDraft] = useState<{ record?: ExperimentRecord | null; prediction?: Prediction | null; observation?: string; config?: Cfg } | null>(null), [toast, setToast] = useState<Bi | null>(null);
  const latest = useRef(config); latest.current = config;
  const patch = useCallback((p: Cfg) => { latest.current = sanitize(SPECS[id], { ...latest.current, ...p }); setConfig(latest.current); }, [id, setConfig]);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 4000); return () => clearTimeout(h); }, [toast]);
  return <main className="room" id="main">
    <header className="room-h"><div><h1><T v={x.name} /></h1><p className="q"><T v={x.question} /></p></div>
      <nav className="modes" aria-label={t(L('Depth', '{深|ふか}さ', '深度'))}>{MODES.map((m) => <a key={m} href={`#/${id}/${m}`} aria-current={m === mode ? 'page' : undefined}><b><T v={MODE_LABEL[m]} /></b><span><T v={MODE_SUB[m]} /></span></a>)}</nav></header>
    {mode === 'play' && <div className="guide"><ol>{x.guide.map((g) => <li key={g.en}><T v={g} /></li>)}</ol><Speak lines={x.guide} /></div>}
    <Guard reset={() => setConfig(defaults(SPECS[id]))}>
      <View mode={mode} config={config} patch={patch} setConfig={setConfig} onSave={setDraft} />
      {mode === 'understand' && <><Inquiries x={x} onSave={setDraft} onOpen={(c) => patch(c)} /><Story id={id} /><Ideas x={x} /></>}
      {mode !== 'play' && <Challenges x={x} config={config} />}
      {mode === 'research' && <MathNotes x={x} />}
    </Guard>
    <footer className="room-f"><button type="button" className="quiet" onClick={() => setConfig(defaults(SPECS[id]))}><T v={L('Put everything back', 'ぜんぶ{元|もと}にもどす', '全部恢复原样')} /></button>{mode === 'play' && <a href={`#/${id}/understand`}><T v={L('Curious why? Go deeper', 'なぜだろう？ もっと{深|ふか}く', '想知道为什么？再深入一步')} /></a>}{EXHIBIT_IDS.filter((e) => e !== id).map((e) => <a key={e} href={`#/${e}/play`}><T v={EXHIBITS[e].name} /></a>)}</footer>
    <SaveDialog open={!!draft} observation={draft?.observation ?? ''} onClose={() => setDraft(null)} onSave={(n) => {
      const ok = saveEntry({ exhibit: id, mode, config: draft?.config ?? (draft?.record && draft.prediction !== undefined ? draft.record.config : config), prediction: draft?.prediction ?? null, record: draft?.record ?? null, ...n });
      setDraft(null); setToast(ok ? L('Saved to your notebook', 'ノートに{残|のこ}したよ', '已保存到笔记本') : L('Kept for now, but this browser will not store it. Export your notebook before you leave.', 'いまは{残|のこ}っているけれど、このブラウザには{保存|ほぞん}できない。ファイルに{書|か}き{出|だ}してね。', '暂时保留着，但这个浏览器不会存下来。离开前请先导出笔记本。'));
    }} />
    <div className="toast" role="status">{toast && <span><T v={toast} /></span>}</div>
  </main>;
}

export function App() {
  const store = useMemo(storage, []), first = useMemo(() => load(store), [store]);
  const [route, setRoute] = useState<Route>(() => parse(location.hash)), [entries, setEntries] = useState<Entry[]>(first.entries), entriesRef = useRef(entries), [saveOk, setSaveOk] = useState(true);
  const [lang, setLang] = useState<Lang>(() => { const asked = new URLSearchParams(location.search).get('lang'); if (LANGS.includes(asked as Lang)) return asked as Lang; try { const s = store?.getItem('ism.lang'); if (LANGS.includes(s as Lang)) return s as Lang; } catch { /* default below */ } return LANGS.find((l) => navigator.language.toLowerCase().startsWith(l)) ?? 'en'; });
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches), [configs, setConfigs] = useState(() => Object.fromEntries(EXHIBIT_IDS.map((i) => [i, defaults(SPECS[i])])) as Record<ExhibitId, Cfg>);
  useEffect(() => { const h = () => setRoute((old) => { const n = parse(location.hash); if (!(old.page === 'room' && n.page === 'room' && old.id === n.id)) window.scrollTo(0, 0); return n; }); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h); }, []);
  useEffect(() => { const m = matchMedia('(prefers-reduced-motion: reduce)'), h = () => setStill(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, []);
  useEffect(() => { document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang; try { store?.setItem('ism.lang', lang); } catch { /* preference only */ } }, [lang, store]);
  // Another tab may have written to the notebook: take in its entries instead of overwriting them later.
  useEffect(() => { const h = (e: StorageEvent) => { if (e.key?.endsWith('.notebook')) { entriesRef.current = load(store).entries; setEntries(entriesRef.current); } }; addEventListener('storage', h); return () => removeEventListener('storage', h); }, [store]);
  const commit = useCallback((next: Entry[]) => { const r = save(store, next); entriesRef.current = r.entries; setEntries(r.entries); setSaveOk(r.ok); return r.ok; }, [store]);
  const saveEntry = useCallback<AppCtx['saveEntry']>((e) => commit([{ ...e, id: newId(), createdAt: new Date().toISOString() }, ...entriesRef.current]), [commit]);
  const setters = useMemo(() => Object.fromEntries(EXHIBIT_IDS.map((i) => [i, (c: Cfg) => setConfigs((all) => ({ ...all, [i]: c }))])) as Record<ExhibitId, (c: Cfg) => void>, []);
  const ctx = useMemo(() => ({ lang, still, saveEntry }), [lang, still, saveEntry]);
  const title = route.page === 'room' ? EXHIBITS[route.id].name.en : route.page === 'notebook' ? 'Notebook' : null;
  useEffect(() => { document.title = title ? `${title} | The Infinite Science Museum` : 'The Infinite Science Museum'; }, [title]);
  const problem = !saveOk || first.status === 'unavailable' ? L('This browser is not storing the notebook. Export it before you leave.', 'このブラウザにはノートを{保存|ほぞん}できない。{帰|かえ}る{前|まえ}に{書|か}き{出|だ}してね。', '这个浏览器无法保存笔记本。离开前请先导出。') : first.status === 'damaged' ? L('Some saved entries could not be read. The original data was kept aside in this browser.', '{読|よ}めない{記録|きろく}があった。{元|もと}のデータは、このブラウザに{残|のこ}してあるよ。', '有些记录读不出来。原始数据已另外保留在这个浏览器里。') : null;
  return <Ctx.Provider value={ctx}><div className="museum" data-room={route.page === 'room' ? route.id : undefined}>
    <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); const m = document.getElementById('main'); if (m) { m.tabIndex = -1; m.focus(); } }}><T v={L('Skip to content', '{本文|ほんぶん}へ', '跳到正文')} /></a>
    <header className="top"><a href="#/" className="brand"><Logo /><span><T v={L('The Infinite Science Museum', 'むげん{科学館|かがくかん}', '无限科学博物馆')} /></span></a>
      <nav><a href="#/notebook" aria-current={route.page === 'notebook' ? 'page' : undefined}><T v={L('Notebook', 'ノート', '笔记本')} />{entries.length > 0 && <span className="count">{entries.length}</span>}</a>
        <div className="lang" role="group" aria-label="语言 / Language / ことば">{LANGS.map((l) => <button key={l} type="button" lang={LOCALE[l]} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_NAME[l]}</button>)}</div></nav></header>
    {route.page === 'lobby' && <Lobby />}
    {route.page === 'notebook' && <NotebookPage entries={entries} problem={problem} onChange={(e) => commit(entriesRef.current.map((x) => (x.id === e.id ? e : x)))} onDelete={(id) => commit(entriesRef.current.filter((x) => x.id !== id))}
      onOpen={(e) => { setters[e.exhibit](sanitize(SPECS[e.exhibit], e.config)); location.hash = `#/${e.exhibit}/${e.mode}`; }}
      onImport={(s) => { try { const p = parseNotebook(s), m = merge(entriesRef.current, p.entries); commit(m.entries); return L(`Added ${m.added}. Already here: ${p.entries.length - m.added}. Unreadable: ${p.skipped}.`, `${m.added}{件|けん}{追加|ついか}。すでにある：${p.entries.length - m.added}{件|けん}。{読|よ}めない：${p.skipped}{件|けん}。`, `新增 ${m.added} 条。已存在 ${p.entries.length - m.added} 条。无法读取 ${p.skipped} 条。`); } catch (x) { return (x as Error).message === 'not-json' ? L('That file is not readable JSON. Choose a file made with “Export notebook”.', 'このファイルは{読|よ}めないよ。「{書|か}き{出|だ}す」で{作|つく}ったファイルをえらんでね。', '这个文件不是有效的 JSON。请选择用“导出笔记本”生成的文件。') : L('That is a JSON file, but not a notebook from this museum.', 'この{科学館|かがくかん}のノートではないみたい。', '这是 JSON 文件，但不是本馆的笔记本。'); } }} />}
    {route.page === 'room' && <Room key={route.id} id={route.id} mode={route.mode} config={configs[route.id]} setConfig={setters[route.id]} saveEntry={saveEntry} />}
  </div></Ctx.Provider>;
}
