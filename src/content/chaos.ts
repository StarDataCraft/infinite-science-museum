import { defaults } from '../engine/params';
import * as P from '../models/pendulum';
import type { ExhibitContent, InquiryResult, Measured } from './types';
import type { Job } from '../engine/run';

const base = defaults(P.pendulumSpecs);
type C = P.PendulumConfig;
const WINDOW = 60;

function* parting(before: C, after: C): Job<InquiryResult> {
  yield 0.1;
  const b = P.partingTime(before, WINDOW) ?? Infinity;
  yield 0.5;
  return { before: b, after: P.partingTime(after, WINDOW) ?? Infinity };
}
function* rate(before: C, after: C): Job<InquiryResult> {
  const f = function* (c: C, o: number) {
    const j = P.ftleJob(c, P.initialState(c), WINDOW);
    let s = j.next();
    while (!s.done) { yield o + s.value / 2; s = j.next(); }
    return s.value.ftle;
  };
  const b = yield* f(before, 0);
  return { before: b, after: yield* f(after, 0.5) };
}

/** Largest gap over the first T seconds. */
export function maxGap(c: C, T: number) {
  const a = P.initialState(c), b = P.initialState(c, P.epsDeg(c)), n = Math.round(T / c.dt);
  let m = 0;
  for (let i = 0; i < n; i++) { P.step(c, a, c.dt, c.method); P.step(c, b, c.dt, c.method); m = Math.max(m, P.poseDistance(a, b)); }
  return m;
}
const deg = (r: number) => `${((r * 180) / Math.PI).toFixed(r < 0.02 ? 3 : 1)}°`;
const S = { en: 's', ja: '{秒|びょう}' };

export const chaos: ExhibitContent<C> = {
  id: 'chaos',
  name: { en: 'The Edge of Chaos', ja: 'カオスのふち' },
  question: { en: 'Why can a deterministic system become practically unpredictable?', ja: 'きまりどおりに{動|うご}くのに、なぜ{先|さき}が{読|よ}めないの？' },
  teaser: { en: 'Two pendulums start a hair apart. Wait.', ja: 'ほんの{少|すこ}しだけちがう、ふたつのふりこ。{待|ま}ってみよう。' },
  guide: [
    { en: 'Grab a ball. Pull it anywhere. Let go.', ja: '{玉|たま}をつかんで、すきな{所|ところ}で{放|はな}してみよう。' },
    { en: 'There are really two pendulums here, almost exactly on top of each other. When do they part?', ja: 'じつは、ふりこはふたつ。ほとんど{重|かさ}なっているよ。いつ{別|わか}れるかな？' },
    { en: 'Now try a very small swing. Do they still part?', ja: 'つぎは、とても{小|ちい}さくゆらしてみよう。それでも{別|わか}れる？' },
  ],
  inquiries: [
    {
      id: 'chaos-eps',
      question: { en: 'The twins start 0.001° apart. If they start 1000 times closer, what happens to the time before they part?', ja: 'ふたごのふりこの{差|さ}は 0.001°。{差|さ}を1000{分|ぶん}の1にすると、{別|わか}れるまでの{時間|じかん}は？' },
      metric: { en: 'Time until the twins are 29° apart', ja: '29°はなれるまでの{時間|じかん}' },
      beforeLabel: { en: '0.001° apart', ja: '{差|さ} 0.001°' }, afterLabel: { en: '0.000001° apart', ja: '{差|さ} 0.000001°' },
      unit: S, digits: 1, tolerance: 0.05, before: base, after: { ...base, logEps: -6 }, run: parting,
      method: 'RK4, dt = 0.002 s, both arms released from rest at 120°',
      explain: { en: 'Longer, but nowhere near 1000 times longer. The gap multiplies by a similar factor every second, so making it 1000 times smaller buys only a few extra seconds. That is why better measurements help so little.', ja: '{長|なが}くなるけれど、1000{倍|ばい}にはぜんぜんならない。{差|さ}は{毎秒|まいびょう}「{何倍|なんばい}か」にふえるから、1000{分|ぶん}の1にしても{数秒|すうびょう}のびるだけなんだ。' },
      wonder: { en: 'How small would the gap have to be to win one whole minute?', ja: '1{分間|ぷんかん}もたせるには、{差|さ}をどこまで{小|ちい}さくすればいい？' },
    },
    {
      id: 'chaos-mass',
      question: { en: 'Make both balls 5 times heavier. What happens to the time before the twins part?', ja: '{玉|たま}をふたつとも5{倍|ばい}{重|おも}くすると、{別|わか}れるまでの{時間|じかん}は？' },
      metric: { en: 'Time until the twins are 29° apart', ja: '29°はなれるまでの{時間|じかん}' },
      beforeLabel: { en: '1 kg each', ja: '1 kgずつ' }, afterLabel: { en: '5 kg each', ja: '5 kgずつ' },
      unit: S, digits: 1, tolerance: 0.05, before: base, after: { ...base, m1: 5, m2: 5 }, run: parting,
      method: 'RK4, dt = 0.002 s, both arms released from rest at 120°',
      explain: { en: 'Nothing changes at all. Heavier balls are pulled harder and are also harder to move, by exactly the same factor. Only the ratio of the two masses matters.', ja: 'まったく{変|か}わらない！ {重|おも}い{玉|たま}は{強|つよ}く{引|ひ}かれるけれど、そのぶん{動|うご}かしにくい。ちょうど{打|う}ち{消|け}しあうんだ。{大事|だいじ}なのは、ふたつの{重|おも}さの{比|ひ}だけ。' },
      wonder: { en: 'What if you change only one of the balls?', ja: '{片方|かたほう}の{玉|たま}だけ{重|おも}くしたら？' },
    },
    {
      id: 'chaos-moon',
      question: { en: 'Take the pendulums to the Moon, where gravity is 6 times weaker. The time before they part will…', ja: '{重力|じゅうりょく}が6{分|ぶん}の1の{月|つき}へ{持|も}っていくと、{別|わか}れるまでの{時間|じかん}は？' },
      metric: { en: 'Time until the twins are 29° apart', ja: '29°はなれるまでの{時間|じかん}' },
      beforeLabel: { en: 'Earth', ja: '{地球|ちきゅう}' }, afterLabel: { en: 'Moon', ja: '{月|つき}' },
      unit: S, digits: 1, tolerance: 0.05, before: base, after: { ...base, g: 1.62 }, run: parting,
      method: 'RK4, dt = 0.002 s, both arms released from rest at 120°',
      explain: { en: 'Longer, by √(9.81/1.62) ≈ 2.46. The motion on the Moon is the same film played in slow motion: same shapes, same parting, stretched in time.', ja: '{約|やく}2.46{倍|ばい}{長|なが}くなる。{月|つき}での{動|うご}きは、{地球|ちきゅう}の{動|うご}きのスローモーション。{形|かたち}はまったく{同|おな}じなんだ。' },
      wonder: { en: 'Would longer arms do the same thing as weaker gravity?', ja: '{棒|ぼう}を{長|なが}くするのは、{重力|じゅうりょく}を{弱|よわ}くするのと{同|おな}じ？' },
    },
    {
      id: 'chaos-gentle',
      question: { en: 'A counterexample hunt: release from 10° instead of 120°. How fast does the gap grow now?', ja: '120°ではなく10°から{放|はな}すと、{差|さ}のふえる{速|はや}さは？' },
      metric: { en: 'Average divergence rate over 60 s', ja: '60{秒間|びょうかん}の{平均|へいきん}の「はなれる{速|はや}さ」' },
      beforeLabel: { en: 'From 120°', ja: '120°から' }, afterLabel: { en: 'From 10°', ja: '10°から' },
      unit: { en: 'per s', ja: '/{秒|びょう}' }, digits: 2, tolerance: 0.05, before: base, after: { ...base, th1: 10, th2: 10 }, run: rate,
      method: 'Finite-time Lyapunov exponent (Benettin), RK4, dt = 0.005 s, 60 s',
      explain: { en: 'It drops almost to zero. The same machine with the same equations swings calmly and predictably when it has little energy. Chaos belongs to some motions of a system, not to the machine itself.', ja: 'ほとんど0になる。{同|おな}じ{機械|きかい}、{同|おな}じきまりでも、{小|ちい}さくゆれるときはおだやかで{予想|よそう}できる。カオスは「{機械|きかい}」ではなく「{動|うご}き{方|かた}」の{性質|せいしつ}なんだ。' },
      wonder: { en: 'Where is the border between calm and wild? Is it a clean line?', ja: 'おだやかとカオスの{境目|さかいめ}はどこ？ まっすぐな{線|せん}かな？' },
    },
  ],
  ideas: [
    { title: { en: 'Fixed rules, limited foresight', ja: 'きまりはあるのに、{先|さき}は{見|み}えない' }, body: { en: 'Nothing here is random. The same start always gives the same motion. But a real start is never known perfectly, and in chaotic motion the unknown part grows roughly exponentially until it covers everything.', ja: 'ここに{偶然|ぐうぜん}はない。{同|おな}じ{始|はじ}め{方|かた}なら、{必|かなら}ず{同|おな}じ{動|うご}きになる。でも{本物|ほんもの}の{始|はじ}め{方|かた}を{完全|かんぜん}に{知|し}ることはできない。その{小|ちい}さな「わからない」が、どんどん{大|おお}きくなるんだ。' } },
    { title: { en: 'Two different kinds of wrong', ja: '「ずれ」には{二種類|にしゅるい}ある' }, body: { en: 'The blue line shows a physical effect: two different starts. The dashed line shows the computer’s own error: one start, calculated twice with different step sizes. Chaos amplifies both. Once the dashed line is high, this picture is a possible motion, not a forecast of the exact one.', ja: '{青|あお}い{線|せん}は{物理|ぶつり}のずれ（{始|はじ}め{方|かた}がちがう）。{点線|てんせん}はコンピューターの{計算|けいさん}のずれ（{始|はじ}め{方|かた}は{同|おな}じ）。カオスはどちらも{大|おお}きくする。{点線|てんせん}が{高|たか}くなったら、この{絵|え}は「ありえる{動|うご}き」で、「{正|ただ}しい{予報|よほう}」ではない。' } },
  ],
  challenges: [
    {
      id: 'long-companions',
      title: { en: 'Long companions', ja: 'なかよしふたご' },
      goal: { en: 'Lift both arms to 90° or more. Keep the twins within 5° of each other for 30 seconds, starting at least 0.001° apart.', ja: '{両方|りょうほう}の{棒|ぼう}を90°{以上|いじょう}に{上|あ}げて{始|はじ}めよう。0.001°{以上|いじょう}ずれたふたごを、30{秒間|びょうかん}5°{以内|いない}に{保|たも}てる？' },
      hint: { en: 'The atlas in Research mode has dark patches inside the bright sea, where motion stays calm for a while. Look for one near the corner.', ja: '「けんきゅう」の{地図|ちず}には、{明|あか}るい{海|うみ}の{中|なか}に、しばらくおだやかな{暗|くら}い{所|ところ}がある。{角|かど}の{近|ちか}くをさがそう。' },
      *check(c): Job<Measured[]> {
        yield 0.1;
        const gap = maxGap(c, 30), low = Math.min(Math.abs(c.th1), Math.abs(c.th2));
        return [
          { label: { en: 'Lowest starting arm', ja: '{低|ひく}いほうの{棒|ぼう}' }, value: `${low.toFixed(1)}°`, ok: low >= 90 },
          { label: { en: 'Starting gap', ja: 'はじめの{差|さ}' }, value: `${P.epsDeg(c).toPrecision(2)}°`, ok: c.logEps >= -3 },
          { label: { en: 'Largest gap in 30 s', ja: '30{秒間|びょうかん}の{最大|さいだい}の{差|さ}' }, value: deg(gap), ok: gap < (5 * Math.PI) / 180 },
        ];
      },
    },
    {
      id: 'low-chaos',
      title: { en: 'Trouble from a low start', ja: '{低|ひく}くてもカオス' },
      goal: { en: 'Keep both arms at 75° or lower. Make twins that start no more than 0.001° apart part within 60 seconds.', ja: '{両方|りょうほう}の{棒|ぼう}を75°{以下|いか}にして、0.001°{以下|いか}しかずれていないふたごを60{秒|びょう}{以内|いない}に{別|わか}れさせよう。' },
      hint: { en: 'Same height is not same motion. Try pulling the two arms to opposite sides.', ja: '{同|おな}じ{高|たか}さでも{動|うご}きはちがう。ふたつの{棒|ぼう}を{反対|はんたい}{側|がわ}に{引|ひ}いてみよう。' },
      *check(c): Job<Measured[]> {
        yield 0.1;
        const t = P.partingTime(c, 60), hi = Math.max(Math.abs(c.th1), Math.abs(c.th2));
        return [
          { label: { en: 'Highest starting arm', ja: '{高|たか}いほうの{棒|ぼう}' }, value: `${hi.toFixed(1)}°`, ok: hi <= 75 },
          { label: { en: 'Starting gap', ja: 'はじめの{差|さ}' }, value: `${P.epsDeg(c).toPrecision(2)}°`, ok: c.logEps <= -3 },
          { label: { en: 'Twins part after', ja: '{別|わか}れるまで' }, value: t === null ? '> 60 s' : `${t.toFixed(1)} s`, ok: t !== null },
        ];
      },
    },
    {
      id: 'energy-lies',
      title: { en: 'The meter that lies', ja: 'うそをつくメーター' },
      goal: { en: 'Find a start where the RK4 energy meter stays better than one part in a million for 12 s, yet the computed pose at 12 s is wrong by more than 0.5 rad.', ja: 'エネルギーの{誤差|ごさ}は12{秒間|びょうかん}100{万|まん}{分|ぶん}の1{未満|みまん}なのに、12{秒後|びょうご}の{姿勢|しせい}は0.5ラジアン{以上|いじょう}まちがっている、そんな{始|はじ}め{方|かた}をさがそう。' },
      hint: { en: 'Conserving energy only keeps you on the right surface, not at the right place on it. Look for starts with the fastest divergence.', ja: 'エネルギーが{合|あ}っていても、{場所|ばしょ}が{合|あ}っているとはかぎらない。{差|さ}がいちばん{速|はや}くふえる{始|はじ}め{方|かた}をさがそう。' },
      *check(c): Job<Measured[]> {
        const [r] = yield* P.auditJob({ ...c, method: 'rk4' }, 12, [c.dt], ['rk4']);
        return [
          { label: { en: 'Worst energy drift', ja: 'エネルギー{誤差|ごさ}の{最大|さいだい}' }, value: r.maxDrift.toExponential(1), ok: r.maxDrift < 1e-6 },
          { label: { en: 'Pose error at 12 s', ja: '12{秒後|びょうご}の{姿勢|しせい}の{誤差|ごさ}' }, value: `${r.poseError.toPrecision(2)} rad`, ok: r.poseError > 0.5 },
        ];
      },
    },
  ],
  math: [
    {
      title: { en: 'Equations of motion', ja: '運動方程式' },
      body: { en: 'Two point masses on rigid massless rods, no friction. Write the Lagrangian L = T − V with angles measured from the downward vertical, and let Δ = θ₁ − θ₂. The Euler–Lagrange equations give two coupled equations, which the code solves for the two angular accelerations.', ja: '質量のない剛体棒と2つの質点。摩擦はなし。角度は真下から測り、Δ = θ₁ − θ₂ とする。オイラー・ラグランジュ方程式から2つの連立した角加速度が得られる。' },
      tex: [
        String.raw`T=\tfrac12(m_1+m_2)\ell_1^2\dot\theta_1^2+\tfrac12 m_2\ell_2^2\dot\theta_2^2+m_2\ell_1\ell_2\dot\theta_1\dot\theta_2\cos\Delta`,
        String.raw`V=-(m_1+m_2)g\ell_1\cos\theta_1-m_2g\ell_2\cos\theta_2`,
        String.raw`(m_1+m_2)\ell_1\ddot\theta_1+m_2\ell_2\ddot\theta_2\cos\Delta+m_2\ell_2\dot\theta_2^2\sin\Delta+(m_1+m_2)g\sin\theta_1=0`,
        String.raw`\ell_2\ddot\theta_2+\ell_1\ddot\theta_1\cos\Delta-\ell_1\dot\theta_1^2\sin\Delta+g\sin\theta_2=0`,
      ],
    },
    {
      title: { en: 'Finite-time divergence rate', ja: '有限時間の発散率' },
      body: { en: 'Follow a neighbour at distance d₀ = 10⁻⁸. Every τ = 0.25 s, record its growth and pull it back to d₀. The average is the finite-time Lyapunov exponent. It approaches the true exponent only as T → ∞, so a finite run supports a judgement but never proves chaos. Regular motion gives values that decay roughly like (ln T)/T.', ja: '距離 d₀ = 10⁻⁸ の隣の軌道を追い、τ = 0.25 秒ごとに伸びを記録して d₀ に戻す。その平均が有限時間リアプノフ指数。真の値になるのは T → ∞ のときだけなので、有限の計算はカオスの証明にはならない。' },
      tex: [String.raw`\lambda_T=\frac1{K\tau}\sum_{k=1}^{K}\ln\frac{d_k}{d_0}`, String.raw`t_{\text{part}}\approx\frac1\lambda\ln\frac{d_{\text{part}}}{\varepsilon}`],
    },
    {
      title: { en: 'Two symmetries worth knowing', ja: '知っておきたい2つの対称性' },
      body: { en: 'For a release from rest, multiplying both masses by any factor changes nothing, and changing g only rescales time by √(g′/g). Both facts are used as tests of the simulation.', ja: '静止状態から放す場合、両方の質量を同じ倍率で変えても運動は変わらない。g を変えると時間の尺度だけが √(g′/g) 倍変わる。どちらもシミュレーションの検証に使っている。' },
      tex: [String.raw`\theta(t;\,g')=\theta\!\left(t\sqrt{g'/g};\,g\right)`],
    },
  ],
  open: [
    { en: 'How does the total area of the calm-looking regions in the atlas change with the mass ratio m₂/m₁? Is it monotonic?', ja: '静かな領域の面積は、質量比 m₂/m₁ とともにどう変わる？ 単調だろうか？' },
    { en: 'The atlas depends on T. Which dark patches survive when T doubles, and which were only slow to reveal themselves?', ja: '地図は T に依存する。T を2倍にしても残る島はどれだろう？' },
    { en: 'Is the parting time better predicted by the divergence rate of the first few seconds or by the long-run rate?', ja: '別れる時間をよく予測するのは、最初の数秒の発散率か、長時間の平均か？' },
  ],
  cautions: [
    { en: 'Not every release is chaotic. Low-energy motion is close to regular. The reverse trap exists too: released from 110° and 90°, this pendulum looks regular for 60 s but clearly chaotic over 600 s.', ja: 'すべての始め方がカオスになるわけではない。低いエネルギーではほぼ規則的。逆の落とし穴もある。110°と90°から放すと、60秒間は規則的に見えるのに、600秒では明らかにカオスになる。' },
    { en: 'Beyond the arithmetic horizon the plotted path is not the exact solution for that start. Statistical features of the motion are more trustworthy than the detailed path.', ja: '計算の限界時刻を過ぎると、描かれた軌道はその初期値の厳密解ではない。細かい道筋より、統計的な性質のほうが信頼できる。' },
    { en: 'A finite-time rate for one chaotic start is itself uncertain. At 120° over 60 s, a last-digit change in the arithmetic moved the estimate from 1.1 to 1.4 per second. Compare several nearby starts and longer runs.', ja: '有限時間の発散率そのものにも不確かさがある。120°・60秒の例では、計算の最後の桁が変わるだけで 1.1 から 1.4 まで動いた。近い初期値や長い時間で比べよう。' },
    { en: 'Real pendulums have friction, flexible joints and heavy rods. This model has none of these.', ja: '本物の振り子には摩擦、関節のゆるみ、棒の重さがある。このモデルにはない。' },
  ],
  references: [
    'Shinbrot, T., Grebogi, C., Wisdom, J. & Yorke, J. A. (1992). Chaos in a double pendulum. American Journal of Physics 60, 491–499.',
    'Benettin, G., Galgani, L., Giorgilli, A. & Strelcyn, J.-M. (1980). Lyapunov characteristic exponents for smooth dynamical systems. Meccanica 15, 9–30.',
    'Dormand, J. R. & Prince, P. J. (1980). A family of embedded Runge–Kutta formulae. Journal of Computational and Applied Mathematics 6, 19–26.',
  ],
};
