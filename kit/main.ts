/** "The museum at home": printable experiments. Art, dice rolls and quoted odds are computed by the museum's models. */
import '../src/styles/fonts.css';
import { parseRuby } from '../src/content/ruby';
import { defaults } from '../src/engine/params';
import { Rng } from '../src/engine/rng';
import { runSync } from '../src/engine/run';
import * as B from '../src/models/bandit';
import * as I from '../src/models/information';
import * as P from '../src/models/pendulum';

const j = (s: string) => parseRuby(s).map((p) => (typeof p === 'string' ? p : `<ruby>${p.base}<rt>${p.kana}</rt></ruby>`)).join('');
const times = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const COL = { chaos: '#1b3a5b', info: '#17614c', explore: '#8a3350' };

/** 60 real pendulums, 0.002° apart, photographed as one long exposure. */
function art() {
  const c = defaults(P.pendulumSpecs), n = 60;
  let s = '';
  for (let i = 0; i < n; i++) {
    const y = P.initialState(c, i * 0.002); let d = '';
    for (let k = 0; k <= 1720; k++) { if (k >= 1440 && k % 4 === 0) { const x = Math.sin(y[0]) + Math.sin(y[1]), z = Math.cos(y[0]) + Math.cos(y[1]); d += `${d ? 'L' : 'M'}${(x * 100).toFixed(1)},${(z * 100).toFixed(1)}`; } P.rk4Step(c, y, 0.005); }
    s += `<path d="${d}" fill="none" stroke="hsl(${44 + (i / n) * 176} 78% 62%)" stroke-width=".9" stroke-opacity=".75"/>`;
  }
  return `<svg viewBox="-250 -215 500 430">${s}<circle r="3" fill="#edf2f1"/></svg>`;
}

const pt = (cx: number, cy: number, r: number, deg: number) => [cx + r * Math.sin((deg * Math.PI) / 180), cy + r * Math.cos((deg * Math.PI) / 180)];
const build = () => { const arm = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#d9a441" stroke-width="9" stroke-linecap="round"/><circle cx="${x1}" cy="${y1}" r="2.4" fill="#fff" stroke="#16211f"/><circle cx="${x2}" cy="${y2}" r="2.4" fill="#fff" stroke="#16211f"/>`;
  const one = (ox: number, a: number, b: number, label: string) => { const p = pt(ox, 52, 36, a), q = pt(p[0], p[1], 36, b); return `<circle cx="${ox}" cy="52" r="72" fill="none" stroke="#b9c3c2" stroke-dasharray="2 3" clip-path="inset(0)"/><line x1="${ox}" y1="52" x2="${ox}" y2="124" stroke="#b9c3c2"/>${arm(p[0], p[1], q[0], q[1])}${arm(ox, 52, p[0], p[1])}<text x="${ox}" y="143" text-anchor="middle" font-size="9" font-family="Zen Kaku Gothic New">${label}</text>`; };
  return `<svg viewBox="0 -24 330 174" style="width:100%;max-height:64mm">${one(85, 150, 180, 'たかい はじまり')}${one(245, 10, 10, 'ひくい はじまり')}</svg>`; };
/** Drawn in millimetres: print at 100%. */
const board = () => { const cx = 89, cy = 98, R = 84; let s = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#16211f" stroke-width=".4"/>`;
  for (let a = 0; a < 360; a += 10) { const big = a % 30 === 0, d = a > 180 ? a - 360 : a, p = pt(cx, cy, R, a), q = pt(cx, cy, R - (big ? 6 : 3), a), t = pt(cx, cy, R - 11, a); s += `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="#16211f" stroke-width="${big ? 0.5 : 0.25}"/>`; if (big) s += `<text x="${t[0]}" y="${t[1] + 1.4}" text-anchor="middle" font-size="4" font-family="Zen Kaku Gothic New">${Math.abs(d)}°</text>`; }
  for (const [a, c] of [[150, COL.chaos], [10, COL.info]] as const) { const p = pt(cx, cy, R - 15, a); s += `<line x1="${cx}" y1="${cy}" x2="${p[0]}" y2="${p[1]}" stroke="${c}" stroke-width="1.6" stroke-dasharray="4 2"/>`; }
  s += `<circle cx="${cx}" cy="${cy}" r="3" fill="#fff" stroke="#16211f" stroke-width=".6"/><line x1="${cx - 6}" x2="${cx + 6}" y1="${cy}" y2="${cy}" stroke="#16211f" stroke-width=".25"/><line y1="${cy - 6}" y2="${cy + 6}" x1="${cx}" x2="${cx}" stroke="#16211f" stroke-width=".25"/><line x1="39" x2="139" y1="196" y2="196" stroke="#16211f" stroke-width=".5"/><line x1="39" x2="39" y1="194" y2="198" stroke="#16211f" stroke-width=".5"/><line x1="139" x2="139" y1="194" y2="198" stroke="#16211f" stroke-width=".5"/><text x="89" y="193" text-anchor="middle" font-size="4" font-family="Zen Kaku Gothic New">10 cm</text>`;
  return `<svg viewBox="0 0 178 200" style="width:178mm;height:200mm">${s}</svg>`; };

const grid = () => `<table class="grid">${times(6, () => `<tr>${times(6, () => '<td></td>')}</tr>`)}</table>`;
const rolls = (seed: number) => { const r = new Rng(seed); return times(6, () => `${times(6, () => String(1 + r.int(6)))}　`); };
const casts = (label: string) => `<div><h3>${j(label)}</h3><table class="casts"><tr><th class="rowh"></th>${times(30, (i) => `<th>${i + 1}</th>`)}</tr>${['A', 'B', 'C'].map((b) => `<tr><th class="rowh">${j(`ふくろ ${b}`)}</th>${times(30, () => '<td></td>')}</tr>`).join('')}</table></div>`;

// Odds quoted to adults, from the same engine: three bags with 3, 5 and 7 yellow out of 10.
const game = { ...defaults(B.banditSpecs), means: [0.3, 0.5, 0.7], horizon: 30, epsilon: 1 / 6, runs: 1000 };
const many = runSync(B.trialsJob(game, ['greedy', 'egreedy'])), avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const long = runSync(B.trialsJob({ ...game, horizon: 300 }, ['greedy', 'egreedy']));
const lost = Array.from({ length: 1000 }, (_, i) => B.playEpisode(game, 'greedy', B.makeWorld(game, i + 1), i + 1).action[29] !== 2).filter(Boolean).length / 10;
const odds = { greedy30: avg(many.final.greedy.reward), eps30: avg(many.final.egreedy.reward), greedy300: avg(long.final.greedy.reward), eps300: avg(long.final.egreedy.reward), lost };
Object.assign(window, { odds });
const bits = I.bscCapacity(1 / 6).toFixed(2), f0 = (x: number) => x.toFixed(0), f1 = (x: number) => x.toFixed(1);

const head = (c: string, ja: string, en: string) => `<div class="head" style="--c:${c}"><h1>${j(ja)}</h1><p class="en">${en}</p></div>`;
document.body.innerHTML = `
<section class="page cover"><div class="art">${art()}</div><div class="in"><h1>${j('うちでひらく {科学館|かがくかん}')}</h1><p class="en">The Infinite Science Museum at Home. Three experiments with paper, dice and bricks.</p>
 <div class="menu"><div style="--c:${COL.chaos}"><h2>${j('1　まねできない ふりこ')}</h2>${j('ブロックの{長|なが}い{棒|ぼう}2{本|ほん}、なめらかに{回|まわ}るピン2{本|ほん}、テープ')}</div><div style="--c:${COL.info}"><h2>${j('2　うそつきサイコロ')}</h2>${j('えんぴつ、サイコロ1こ、いっしょにやる{人|ひと}')}</div><div style="--c:${COL.explore}"><h2>${j('3　ふくろの{池|いけ}')}</h2>${j('{中|なか}の{見|み}えないふくろ3まい、{黄色|きいろ}と{青|あお}の{同|おな}じ{形|かたち}のブロック15こずつ')}</div></div>
 <p class="foot">${j('{上|うえ}の{絵|え}：0.002°ずつちがう60このふりこを{計算|けいさん}してかいた、{本物|ほんもの}の{道|みち}すじ。{答|こた}えはどこにも{書|か}いていないよ。まちがいも{点数|てんすう}もない。')}</p></div></section>

<section class="page" style="--c:${COL.chaos}">${head(COL.chaos, '1　まねできない ふりこ', 'The pendulum you cannot copy')}
 ${build()}
 <div class="two"><div><h3>${j('つくる')}</h3><ol><li>${j('{棒|ぼう}2{本|ほん}を、ピンでつなぐ。くるくる{回|まわ}るかな？')}</li><li>${j('{上|うえ}のはしを、{机|つくえ}や{箱|はこ}のふちに{出|だ}したピンにかける。')}</li><li>${j('{後|うし}ろに、つぎのページの{角度|かくど}ボードをはる。')}</li></ol></div>
 <div><h3>${j('ためす')}</h3><ol><li>${j('{上|うえ}の{棒|ぼう}を{青|あお}い{線|せん}（150°）にあわせる。{下|した}の{棒|ぼう}はまっすぐ{上|うえ}へ。そっと{放|はな}す。')}</li><li>${j('{下|した}の{棒|ぼう}は、{止|と}まるまでに{何回|なんかい}くるっと{回|まわ}った？ {数|かず}を{書|か}く。')}</li><li>${j('こんどは{棒|ぼう}を2{本|ほん}とも、{緑|みどり}の{線|せん}（10°）から{放|はな}す。')}</li></ol></div></div>
 <p class="ask">${j('{先|さき}に{予想|よそう}しよう。ぴったり{同|おな}じように{放|はな}せば、10{回|かい}とも{同|おな}じ{数|かず}になる？')}</p>
 <table class="drops"><tr><th class="rowh"></th>${times(10, (i) => `<th>${i + 1}</th>`)}</tr>${['たかい はじまり', 'ひくい はじまり'].map((l) => `<tr><th class="rowh">${l}</th>${times(10, () => '<td></td>')}</tr>`).join('')}</table>
 <p class="foot">${j('スマートフォンのスローモーションで2{回|かい}とって、ならべて{見|み}るともっとおもしろい。{人|ひと}やガラスの{近|ちか}くではやらないでね。')}</p></section>

<section class="page" style="--c:${COL.chaos}">${head(COL.chaos, '{角度|かくど}ボード', 'Angle board. Print at 100% (actual size).')}
 ${board()}
 <p class="foot">${j('まん{中|なか}の{丸|まる}に、{上|うえ}のピンをあわせる。0°はまっすぐ{下|した}。{大人|おとな}の{人|ひと}へ：10 cm の{線|せん}をはかって、{大|おお}きさをたしかめてください。')}</p></section>

<section class="page" style="--c:${COL.info}">${head(COL.info, '2　うそつきサイコロ', 'The lying die')}
 <ol><li>${j('きみは「きみの{絵|え}」に、ますをぬって{絵|え}をかく。あいてには{見|み}せない。')}</li><li>${j('ひとますずつ「{黒|くろ}」「{白|しろ}」と{言|い}う{前|まえ}に、サイコロをふる。{下|した}のきまりの{目|め}が{出|で}たら、{反対|はんたい}の{色|いろ}を{言|い}う。')}</li><li>${j('あいては、{聞|き}いたとおりにぬる。なんの{絵|え}か、わかる？')}</li></ol>
 <div class="two"><div><h3>${j('きみの{絵|え}')}</h3>${grid()}</div><div><h3>${j('{届|とど}いた{絵|え} ①　<b>1</b>のとき、うそ')}</h3>${grid()}</div>
 <div><h3>${j('{届|とど}いた{絵|え} ②　<b>1・2・3・4・5</b>のとき、うそ')}</h3>${grid()}</div><div><h3>${j('②の{白黒|しろくろ}を、ぜんぶ{逆|ぎゃく}にすると？')}</h3>${grid()}</div></div>
 <p class="ask">${j('{先|さき}に{予想|よそう}しよう。①と②、うそが{多|おお}いのは②。じゃあ、{絵|え}がわからなくなるのは？')}</p>
 <div class="foot">${j('サイコロがないとき（{左|ひだり}から{使|つか}う）')}<br /><span class="rolls">① ${rolls(1)}<br />② ${rolls(2)}</span></div></section>

<section class="page" style="--c:${COL.explore}">${head(COL.explore, '3　ふくろの{池|いけ}', 'Ponds in bags')}
 <div class="two"><div><h3>${j('じゅんび（{大人|おとな}の{人|ひと}）')}</h3><p>${j('ふくろ3まいに、ブロックを10こずつ{入|い}れる。{黄色|きいろ}は、3こ・5こ・7こ。{残|のこ}りは{青|あお}。よくまぜて、どれがどれかわからないように、A・B・C と{書|か}く。')}</p></div>
 <div><h3>${j('あそぶ')}</h3><p>${j('{見|み}ないで1こ{引|ひ}く。{黄色|きいろ}なら{魚|さかな}！ ●、{青|あお}なら ○ をかく。<b>かならず{元|もと}のふくろにもどす。</b>30{回|かい}で、{魚|さかな}をたくさんつろう。')}</p></div></div>
 ${casts('きみ　　　　{魚|さかな} ＿＿＿ ひき')}
 <p class="ask">${j('つぎは、ロボットのまねをしよう。きみより、つれると{思|おも}う？')}</p>
 <div class="two"><div class="box"><h3>${j('よくばりロボット')}</h3><p>${j('ぜんぶのふくろを1{回|かい}ずつ{引|ひ}く。そのあとは、いままでの ● の{割合|わりあい}が、いちばん{大|おお}きいふくろだけを{引|ひ}く。')}</p></div><div class="box"><h3>${j('ぼうけんロボット')}</h3><p>${j('よくばりロボットと{同|おな}じ。でも{毎回|まいかい}サイコロをふって、<b>6</b> が{出|で}たら、{目|め}をつぶってふくろをえらぶ。')}</p></div></div>
 ${casts('ロボット（よくばり・ぼうけん）　　　　{魚|さかな} ＿＿＿ ひき')}
 <p class="foot">${j('おわったら、ふくろをあけよう。いちばん{魚|さかな}の{多|おお}いふくろは、どれだった？')}</p></section>

<section class="page zh" lang="zh-CN" style="--c:#465552"><div class="head"><h1>给大人的一页</h1></div>
 <p>先别给孩子看这一页。每个实验都先让孩子猜，再动手，最后才聊为什么。猜错最有意思。</p>
 <h2>1　双摆</h2><p>两根梁要能自由转动：用乐高科技系列的无摩擦销（浅灰或米色），不要用带凸棱的黑色销。没有乐高时，可以用 2 × 12 cm 的硬纸板、两脚钉，末端贴一枚硬币。</p><p><b>看什么：</b>数下臂越过最高点翻了几圈。从 10° 释放，十次都是 0。从高处释放，圈数往往每次不同，因为手放开时总有看不见的差别。我们用带摩擦的模拟检验过：手的误差在 ±2° 以内时，结果就是这样。从 120° 放开反而常常一圈也翻不了，所以请按图把下臂竖直朝上。</p><p><b>可以追问：</b>是我们不够小心，还是再小心也没用？</p>
 <h2>2　会说谎的骰子</h2><p><b>看什么：</b>规则①平均错 6 格，规则②平均错 30 格，但②反转颜色后，平均也只错 6 格。两种规则传递的信息完全一样多：每格约 ${bits} 比特。真正毁掉画面的是一半对一半错。可以加一轮：掷出 1、2、3 就说谎。</p><p><b>可以追问：</b>一个永远说谎的人，和一个随便乱说的人，谁更有用？</p>
 <h2>3　口袋里的池塘</h2><p><b>看什么：</b>贪心机器人可能因为开头运气不好，再也不碰最好的口袋。电脑按同样规则各玩 1000 局：到第 30 次时，贪心有 ${f0(lost)}% 的局不在最好的口袋上。平均收获为贪心 ${f1(odds.greedy30)} 条、冒险 ${f1(odds.eps30)} 条，${Math.abs(odds.eps30 - odds.greedy30) < 0.5 ? '30 次里几乎分不出高下' : odds.eps30 > odds.greedy30 ? '30 次里冒险略占优' : '30 次里反而是贪心略占优'}。拉长到 300 次，则是 ${f0(odds.greedy300)} 条对 ${f0(odds.eps300)} 条。探索是一种投资，需要时间才能收回。</p><p>只玩一局，输赢主要看运气。这本身就值得聊。</p>
 <h2>接着玩</h2><p>短片《ほとんど おなじ》演示同样的三件事。想改参数、看数据，请打开博物馆网页。</p>
 <p class="foot">安全：小零件不适合 3 岁以下儿童。摆动时离开脸和玻璃。　这套材料还没有用真实积木试做过，如果哪一步不顺，请以手感为准调整。</p></section>`;
void document.fonts.ready.then(() => document.body.setAttribute('data-ready', '1'));
