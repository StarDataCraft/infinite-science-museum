import { defaults } from '../engine/params';
import type { Job } from '../engine/run';
import { mean } from '../engine/stats';
import * as B from '../models/bandit';
import type { Bi, ExhibitContent, InquiryResult, Measured } from './types';

const base = defaults(B.banditSpecs);
type C = B.BanditConfig;

export const ALGO_NAME: Record<B.Algo, Bi> = {
  greedy: { en: 'Greedy', ja: 'よくばり' },
  egreedy: { en: 'Epsilon-greedy', ja: 'ときどき{冒険|ぼうけん}' },
  ucb: { en: 'Upper Confidence Bound', ja: '{期待|きたい}で{選|えら}ぶ（UCB）' },
  thompson: { en: 'Thompson Sampling', ja: '{想像|そうぞう}して{選|えら}ぶ（トンプソン）' },
};

/** Mean final regret of config.algo under both configurations, on the same seeds. */
function* regret(before: C, after: C): Job<InquiryResult> {
  const one = function* (c: C, o: number) {
    const j = B.trialsJob(c, [c.algo]);
    let s = j.next();
    while (!s.done) { yield o + s.value / 2; s = j.next(); }
    return s.value;
  };
  const a = yield* one(before, 0), b = yield* one(after, 0.5);
  return { before: mean(a.final[before.algo].regret), after: mean(b.final[after.algo].regret), seeds: a.seeds };
}
const METHOD = '200 seeded runs of 500 steps each, same seeds on both sides, mean final pseudo-regret';
const METRIC: Bi = { en: 'Average reward missed after 500 choices', ja: '500{回|かい}{選|えら}んだあとの「とりのがし」の{平均|へいきん}' };
const PT: Bi = { en: 'points', ja: '{点|てん}' };

function* versus(c: C, a: B.Algo, b: B.Algo): Job<{ share: number; diff: ReturnType<typeof B.pairedDifference> }> {
  const t = yield* B.trialsJob({ ...c, runs: Math.max(200, c.runs) }, [a, b]);
  const A = t.final[a].regret, D = t.final[b].regret;
  return { share: A.filter((x, i) => x > D[i]).length / A.length, diff: B.pairedDifference(A, D) };
}
const ci = (d: { mean: number; ciLow: number; ciHigh: number }) => `${d.mean.toFixed(1)}  [${d.ciLow.toFixed(1)}, ${d.ciHigh.toFixed(1)}]`;
const DIFF = (en: string, ja: string): Bi => ({ en: `Extra regret, ${en}, mean [95% interval]`, ja: `${ja}の{余分|よぶん}な{後悔|こうかい}（95%{区間|くかん}）` });

export const exploration: ExhibitContent<C> = {
  id: 'exploration',
  name: { en: 'The Evolution of Exploration', ja: '{冒険|ぼうけん}の{知恵|ちえ}' },
  question: { en: 'Why can exploring apparently inferior options produce better long-term outcomes?', ja: '{良|よ}くなさそうなほうも{試|ため}すと、あとで{得|とく}をするのはなぜ？' },
  teaser: { en: 'Four ponds. Thirty casts. Which one is best?', ja: '{池|いけ}は4つ、さおは30{回|かい}。いちばんつれる{池|いけ}はどれ？' },
  guide: [
    { en: 'One pond has more fish than the others. You have 30 casts. Tap a pond.', ja: 'いちばん{魚|さかな}が{多|おお}い{池|いけ}がひとつある。30{回|かい}つれるよ。{池|いけ}をタップ！' },
    { en: 'Stay at a good pond, or try the others? Nobody knows until they try.', ja: 'つれる{池|いけ}にずっといる？ ほかの{池|いけ}も{試|ため}す？ やってみないとわからない。' },
    { en: 'Afterwards, four robots fish in the same lake with the same luck.', ja: 'おわったら、4{体|たい}のロボットが、{同|おな}じ{池|いけ}で{同|おな}じ{運|うん}でつりをするよ。' },
  ],
  inquiries: [
    {
      id: 'explore-eps',
      question: { en: 'Greedy always picks what has looked best so far. Let it try a random arm 10% of the time. What happens to the reward it misses?', ja: '「よくばり」は、{今|いま}までいちばん{良|よ}かったものだけを{選|えら}ぶ。10%だけ{気|き}まぐれに{選|えら}ばせると、とりのがしは？' },
      metric: METRIC, beforeLabel: { en: 'Greedy', ja: 'よくばり' }, afterLabel: { en: '10% random', ja: '10% {気|き}まぐれ' },
      unit: PT, digits: 1, tolerance: 0.05, before: { ...base, algo: 'greedy' }, after: { ...base, algo: 'egreedy', epsilon: 0.1 }, run: regret, method: METHOD,
      explain: { en: 'It misses less. Greedy can be unlucky once with the best arm and never return. A few wasted tries are the price of finding out.', ja: '{減|へ}る。「よくばり」は、いちばん{良|よ}いものが{最初|さいしょ}に{一度|いちど}はずれただけで、もう{二度|にど}と{選|えら}ばないことがある。{少|すこ}しのむだは、たしかめるための{代金|だいきん}なんだ。' },
      wonder: { en: 'If 10% is good, is 60% better?', ja: '10%がいいなら、60%はもっといい？' },
    },
    {
      id: 'explore-too-much',
      question: { en: 'Turn curiosity up from 10% to 60%. The missed reward will…', ja: '{気|き}まぐれを10%から60%に{上|あ}げると、とりのがしは？' },
      metric: METRIC, beforeLabel: { en: '10% random', ja: '10% {気|き}まぐれ' }, afterLabel: { en: '60% random', ja: '60% {気|き}まぐれ' },
      unit: PT, digits: 1, tolerance: 0.05, before: { ...base, algo: 'egreedy', epsilon: 0.1 }, after: { ...base, algo: 'egreedy', epsilon: 0.6 }, run: regret, method: METHOD,
      explain: { en: 'It misses more. This strategy finds the best arm quickly, but then keeps ignoring what it knows. Exploration is only worth it if you use what you find.', ja: 'ふえる。いちばん{良|よ}いものはすぐ{見|み}つかるのに、{知|し}っていることを{使|つか}わないからだ。{冒険|ぼうけん}は、{見|み}つけたものを{使|つか}ってこそ{役|やく}に{立|た}つ。' },
      wonder: { en: 'Should curiosity stay constant, or fade as you learn?', ja: '{気|き}まぐれは、ずっと{同|おな}じがいい？ だんだん{減|へ}らすのがいい？' },
    },
    {
      id: 'explore-optimism',
      question: { en: 'Greedy gets a rosy imagination: before starting, it believes every arm has already paid out 5 times. The missed reward will…', ja: '「よくばり」に、「どれも{最初|さいしょ}に5{回|かい}{当|あ}たった」と{思|おも}いこませると、とりのがしは？' },
      metric: METRIC, beforeLabel: { en: 'Plain greedy', ja: 'ふつうのよくばり' }, afterLabel: { en: 'Optimistic greedy', ja: '{楽天的|らくてんてき}なよくばり' },
      unit: PT, digits: 1, tolerance: 0.05, before: { ...base, algo: 'greedy' }, after: { ...base, algo: 'greedy', optimism: 5 }, run: regret, method: METHOD,
      explain: { en: 'It misses less, without any randomness added. Every arm disappoints a little, so greedy keeps moving to the ones it has not yet been disappointed by. Optimism turns into exploration.', ja: '{減|へ}る。どれも{思|おも}ったほどではないので、まだがっかりしていないほうへ{次々|つぎつぎ}に{移|うつ}る。「{楽天的|らくてんてき}」が「{冒険|ぼうけん}」に{変|か}わるんだ。' },
      wonder: { en: 'When does optimism hurt? Try a very short game.', ja: '{楽天的|らくてんてき}だと{損|そん}をするのは、どんなとき？ とても{短|みじか}いゲームで{試|ため}してみよう。' },
    },
    {
      id: 'explore-forget',
      question: { en: 'In a world that never changes, let Thompson Sampling slowly forget old evidence. The missed reward will…', ja: 'ずっと{変|か}わらない{世界|せかい}で、トンプソンに{昔|むかし}のことを{少|すこ}しずつ{忘|わす}れさせると、とりのがしは？' },
      metric: METRIC, beforeLabel: { en: 'Remembers all', ja: 'ぜんぶ{覚|おぼ}えている' }, afterLabel: { en: 'Forgets 3% per step', ja: '{毎回|まいかい}3%{忘|わす}れる' },
      unit: PT, digits: 1, tolerance: 0.05, before: { ...base, algo: 'thompson' }, after: { ...base, algo: 'thompson', memory: 0.97 }, run: regret, method: METHOD,
      explain: { en: 'It misses more here, because it keeps re-checking things that have not changed. In a world that flips halfway, the same forgetting helps. Neither is “the best algorithm”: it depends on the world.', ja: 'ここではふえる。{変|か}わっていないことを、{何度|なんど}もたしかめ{直|なお}すからだ。でも、{途中|とちゅう}でひっくり{返|かえ}る{世界|せかい}では、{忘|わす}れるほうが{役|やく}に{立|た}つ。いちばん{良|よ}い{方法|ほうほう}は、{世界|せかい}しだい。' },
      wonder: { en: 'Set the world to “Flips” and test it. How much memory is right?', ja: '{世界|せかい}を「ひっくり{返|かえ}る」にして{試|ため}そう。ちょうどいい{記憶|きおく}の{長|なが}さは？' },
    },
  ],
  ideas: [
    { title: { en: 'The value of a disappointing choice', ja: 'がっかりにも{価値|かち}がある' }, body: { en: 'Every choice earns something and teaches something. An option that looks worse may only look worse because you have barely tried it. Greedy collects reward but stops learning; pure exploration learns but never cashes in.', ja: '{選|えら}ぶたびに、{何|なに}かをもらって、{何|なに}かを{学|まな}ぶ。{良|よ}くなさそうに{見|み}えるのは、まだあまり{試|ため}していないだけかもしれない。' } },
    { title: { en: 'Three ways to be curious', ja: '{冒険|ぼうけん}のしかた、3つ' }, body: { en: 'Epsilon-greedy explores blindly. UCB explores where it knows least, by adding a bonus for uncertainty. Thompson Sampling imagines a plausible world from its beliefs and acts as if it were true, so uncertain arms get tried in proportion to their chance of being best.', ja: '「ときどき{冒険|ぼうけん}」は、でたらめに{試|ため}す。「UCB」は、よく{知|し}らないものにおまけの{点|てん}をつける。「トンプソン」は、ありそうな{世界|せかい}を{想像|そうぞう}して、それを{信|しん}じて{選|えら}ぶ。' } },
  ],
  challenges: [
    {
      id: 'greedy-trap',
      title: { en: 'Build a trap for Greedy', ja: '「よくばり」のわな' },
      goal: { en: 'Design a steady world where Greedy misses more than Thompson Sampling in at least 60% of 200 paired runs.', ja: '{変|か}わらない{世界|せかい}で、200{回|かい}のうち60%{以上|いじょう}「よくばり」がトンプソンに{負|ま}ける{世界|せかい}を{作|つく}ろう。' },
      hint: { en: 'Greedy settles on the first arm that ever pays. What if payouts are rare, and there are many arms?', ja: '「よくばり」は{最初|さいしょ}に{当|あ}たったものに{決|き}めてしまう。{当|あ}たりがめずらしくて、{数|かず}が{多|おお}かったら？' },
      *check(c): Job<Measured[]> {
        const v = yield* versus(c, 'greedy', 'thompson');
        return [
          { label: { en: 'World is steady, memory is perfect', ja: '{世界|せかい}は{変|か}わらず、{記憶|きおく}は{完全|かんぜん}' }, value: `${c.world}, ${c.memory}`, ok: c.world === 'steady' && c.memory === 1 && c.optimism === 0 },
          { label: { en: 'Runs where Greedy did worse', ja: '「よくばり」が{負|ま}けた{割合|わりあい}' }, value: `${(v.share * 100).toFixed(0)}%`, ok: v.share >= 0.6 },
          { label: DIFF('Greedy', '「よくばり」'), value: ci(v.diff), ok: v.diff.ciLow > 0 },
        ];
      },
    },
    {
      id: 'greedy-wins',
      title: { en: 'In defence of Greedy', ja: '「よくばり」が{勝|か}つ{世界|せかい}' },
      goal: { en: 'Now design a world where Greedy beats UCB on average, with c at 1 or more, and the 95% interval excludes zero.', ja: '{今度|こんど}は、「よくばり」が{平均|へいきん}でUCB（cは1{以上|いじょう}）に{勝|か}つ{世界|せかい}を{作|つく}ろう。95%{区間|くかん}が0をふくまないこと。' },
      hint: { en: 'Exploration is an investment. When is there no time to earn it back, or nothing left to learn?', ja: '{冒険|ぼうけん}は{投資|とうし}。{元|もと}をとる{時間|じかん}がないのは、どんなとき？' },
      *check(c): Job<Measured[]> {
        const v = yield* versus(c, 'ucb', 'greedy');
        return [
          { label: { en: 'Curiosity c', ja: 'UCBの c' }, value: c.c.toFixed(2), ok: c.c >= 1 },
          { label: DIFF('UCB', 'UCB'), value: ci(v.diff), ok: v.diff.ciLow > 0 },
        ];
      },
    },
    {
      id: 'thompson-fooled',
      title: { en: 'Fool the clever one', ja: 'かしこいロボットをだます' },
      goal: { en: 'Find a world, and a memory below 1, where a forgetful Thompson misses less than a Thompson that remembers everything. The 95% interval must exclude zero.', ja: '{昔|むかし}のことを{少|すこ}しずつ{忘|わす}れるトンプソン（{記憶|きおく}が1より{小|ちい}さい）が、ぜんぶ{覚|おぼ}えているトンプソンに{勝|か}つ{世界|せかい}をさがそう。95%{区間|くかん}が0をふくまないこと。' },
      hint: { en: 'With perfect memory, Thompson becomes certain. When is certainty dangerous?', ja: 'ぜんぶ{覚|おぼ}えていると、だんだん{自信|じしん}を{持|も}つ。{自信|じしん}があぶないのは、どんなとき？' },
      *check(c): Job<Measured[]> {
        const runs = Math.max(200, c.runs), m = c.memory < 1 ? c.memory : 0.99;
        const all = yield* B.trialsJob({ ...c, runs, memory: 1 }, ['thompson']);
        const fade = yield* B.trialsJob({ ...c, runs, memory: m }, ['thompson']);
        const d = B.pairedDifference(all.final.thompson.regret, fade.final.thompson.regret);
        return [
          { label: { en: 'Memory', ja: '{記憶|きおく}' }, value: `${c.memory}`, ok: c.memory < 1 },
          { label: DIFF('perfect memory', 'ぜんぶ{覚|おぼ}えている{側|がわ}'), value: ci(d), ok: d.ciLow > 0 },
        ];
      },
    },
  ],
  math: [
    {
      title: { en: 'Which regret?', ja: 'どの「後悔」か' },
      body: { en: 'The charts show pseudo-regret: the gap between true means, not between lucky draws. In a steady world μ* is constant. In a changing world the comparison is with the best arm at each moment. That dynamic regret is a harder yardstick, and the two must not be compared directly.', ja: 'グラフは擬似リグレット。運ではなく、真の平均の差で測る。変化する世界では各時刻の最良の腕と比べる「動的リグレット」になり、より厳しい基準なので、定常の場合と直接比べてはいけない。' },
      tex: [String.raw`R_T=\sum_{t=1}^{T}\left(\mu^*-\mu_{a_t}\right)`, String.raw`R_T^{\text{dyn}}=\sum_{t=1}^{T}\left(\max_k\mu_{k,t}-\mu_{a_t,t}\right)`],
    },
    {
      title: { en: 'The strategies', ja: '戦略' },
      body: { en: 'n and S are pull counts and reward sums. With σ = ½ (rewards in [0, 1]) and c = √2, the index is UCB1. Memory γ < 1 multiplies all counts and sums by γ every step, which gives discounted versions of each strategy.', ja: 'n は選んだ回数、S は報酬の合計。σ = ½、c = √2 のとき UCB1 になる。記憶 γ < 1 では、毎回すべての n と S に γ を掛ける（割引版）。' },
      tex: [
        String.raw`\text{UCB: }\arg\max_k\ \frac{S_k}{n_k}+2\sigma c\sqrt{\frac{\ln t}{n_k}}`,
        String.raw`\text{Thompson: }\tilde\mu_k\sim\mathrm{Beta}(1+S_k,\,1+n_k-S_k),\quad\arg\max_k\tilde\mu_k`,
      ],
    },
    {
      title: { en: 'A limit nobody beats', ja: '誰も超えられない限界' },
      body: { en: 'In a steady Bernoulli world, every strategy that does reasonably on all problems must accumulate regret at least this fast in the long run. The dotted reference line is C ln T. It is an asymptotic statement, so curves may lie below it in a finite run without contradiction.', ja: '定常なベルヌーイの世界では、どの問題でもそれなりにうまくいく戦略は、長期的に少なくともこの速さで後悔が増える。点線は C ln T。漸近的な結果なので、有限の実験でこれを下回っても矛盾しない。' },
      tex: [String.raw`\liminf_{T\to\infty}\frac{\mathbb E[R_T]}{\ln T}\ \ge\ C=\sum_{k:\mu_k<\mu^*}\frac{\mu^*-\mu_k}{\mathrm{KL}(\mu_k,\mu^*)}`],
    },
  ],
  open: [
    { en: 'In a drifting world, how should the best memory γ scale with the drift speed? Can you find a power law?', ja: 'ゆっくり変わる世界で、最適な記憶 γ は変化の速さとどう関係する？ べき乗則は見つかる？' },
    { en: 'The best ε depends on the horizon. Measure the relationship.', ja: '最適な ε は期間の長さによって変わる。その関係を測ってみよう。' },
    { en: 'UCB1 often explores more than it needs to. How low can c go before some worlds punish it?', ja: 'UCB1 は必要以上に探索しがち。c をどこまで下げると、痛い目にあう世界が出てくる？' },
  ],
  cautions: [
    { en: 'No strategy here is best everywhere. Rankings change with the horizon, the gaps between arms and how the world moves.', ja: 'どこでも一番の戦略はない。順位は、期間、腕の差、世界の変わり方で変わる。' },
    { en: 'UCB1’s guarantee and the Lai–Robbins bound assume a steady world. Neither applies when the world flips or drifts.', ja: 'UCB1 の保証と Lai–Robbins の限界は、世界が変わらないことを仮定している。' },
    { en: 'Shaded bands are pointwise 95% intervals for the mean over seeds, not the range of single runs.', ja: '帯は、シード間の平均の 95% 区間（各時点ごと）であり、1回ごとのばらつきの範囲ではない。' },
  ],
  references: [
    'Thompson, W. R. (1933). On the likelihood that one unknown probability exceeds another. Biometrika 25, 285–294.',
    'Lai, T. L. & Robbins, H. (1985). Asymptotically efficient adaptive allocation rules. Advances in Applied Mathematics 6, 4–22.',
    'Auer, P., Cesa-Bianchi, N. & Fischer, P. (2002). Finite-time analysis of the multiarmed bandit problem. Machine Learning 47, 235–256.',
    'Garivier, A. & Moulines, E. (2011). On upper-confidence bound policies for switching bandit problems. ALT 2011, 174–188.',
  ],
};
