import { defaults } from '../engine/params';
import { Rng } from '../engine/rng';
import type { Job } from '../engine/run';
import * as I from '../models/information';
import type { ExhibitContent, InquiryResult } from './types';

const base = defaults(I.infoSpecs);
type C = I.InfoConfig;
const BIT = { en: 'bits', ja: 'ビット' };
const ofBoth = (f: (c: C) => number) => function* (a: C, b: C): Job<InquiryResult> { yield 0.5; return { before: f(a), after: f(b) }; };

/** Picks the shuffled version of the base sentence deterministically. */
const shuffled = I.shuffleText(base.phrase, new Rng(7));

export const information: ExhibitContent<C> = {
  id: 'information',
  name: { en: 'The Information Laboratory', ja: '{情報|じょうほう}のじっけん{室|しつ}' },
  question: { en: 'What is the difference between information, surprise, uncertainty, and meaningful knowledge?', ja: '「おどろき」「わからなさ」「{意味|いみ}」は、どうちがうの？' },
  teaser: { en: 'Send a picture through a storm of noise.', ja: 'ざあざあ{雑音|ざつおん}の{中|なか}へ、{絵|え}を{送|おく}ってみよう。' },
  guide: [
    { en: 'Draw a picture, then turn up the noise. When can you no longer tell what it was?', ja: '{絵|え}をかいて、{雑音|ざつおん}をふやそう。どこから{何|なに}の{絵|え}かわからなくなる？' },
    { en: 'Keep going, all the way to 100%. Look closely.', ja: 'そのまま100%まで{上|あ}げてみて。よーく{見|み}てね。' },
    { en: 'In the Surprise Machine, rare shapes make tall towers. Can you build a machine that never surprises you?', ja: '「びっくりマシン」では、めずらしい{形|かたち}ほど{高|たか}い{塔|とう}になる。ぜんぜんびっくりしないマシンは{作|つく}れる？' },
  ],
  inquiries: [
    {
      id: 'info-noise',
      question: { en: 'At 50% noise, half the dots arrive wrong. Turn it up to 100%: every single dot is wrong. How much information gets through now?', ja: '{雑音|ざつおん}50%だと、{点|てん}の{半分|はんぶん}がまちがって{届|とど}く。100%にすると、ぜんぶの{点|てん}がまちがう。{届|とど}く{情報|じょうほう}は？' },
      metric: { en: 'Information per dot, for a half-black picture', ja: '{点|てん}ひとつあたりの{情報|じょうほう}' },
      beforeLabel: { en: '50% noise', ja: '{雑音|ざつおん} 50%' }, afterLabel: { en: '100% noise', ja: '{雑音|ざつおん} 100%' },
      unit: BIT, digits: 2, tolerance: 0.02, before: { ...base, bench: 'channel', flip: 0.5 }, after: { ...base, bench: 'channel', flip: 1 }, run: ofBoth((c) => I.bscCapacity(c.flip)),
      method: 'Exact: capacity of the binary symmetric channel, 1 − h(f)',
      explain: { en: 'It jumps from nothing to everything. A channel that is always wrong is perfectly reliable: just swap black and white. The real destroyer of information is not being wrong, but being wrong unpredictably.', ja: '0から{満点|まんてん}にはね{上|あ}がる！ 「いつも{必|かなら}ずまちがう」なら、{白黒|しろくろ}を{逆|ぎゃく}にすれば{元|もと}どおり。{情報|じょうほう}をこわすのは「まちがい」ではなく、「いつまちがうかわからない」ことなんだ。' },
      wonder: { en: 'If someone always lies, can you learn the truth from them?', ja: 'いつもうそをつく{人|ひと}から、{本当|ほんとう}のことを{知|し}ることはできる？' },
    },
    {
      id: 'info-coin',
      question: { en: 'A fair coin becomes a trick coin that lands heads 90% of the time. What happens to its entropy?', ja: 'ふつうのコインを、90%おもてが{出|で}るインチキコインに{変|か}えると、エントロピー（わからなさ）は？' },
      metric: { en: 'Entropy per toss', ja: '1{回|かい}あたりのエントロピー' },
      beforeLabel: { en: 'Fair coin', ja: 'ふつうのコイン' }, afterLabel: { en: '90 / 10 coin', ja: '90 / 10 のコイン' },
      unit: BIT, digits: 2, tolerance: 0.02, before: { ...base, bench: 'source', weights: [50, 50] }, after: { ...base, bench: 'source', weights: [90, 10] }, run: ofBoth((c) => I.entropy(I.normalize(c.weights))),
      method: 'Exact: Shannon entropy',
      explain: { en: 'It falls to about 0.47 bits. A rare tail is a big surprise (3.3 bits), but it seldom happens. Entropy is the average surprise, and on average this coin tells you what you already expected.', ja: '{約|やく}0.47ビットに{下|さ}がる。うらが{出|で}ると{大|おお}きなおどろき（3.3ビット）だけれど、めったに{出|で}ない。エントロピーは「おどろきの{平均|へいきん}」なんだ。' },
      wonder: { en: 'What mix of four shapes surprises you the most on average?', ja: '4つの{形|かたち}をどうまぜると、{平均|へいきん}のおどろきがいちばん{大|おお}きい？' },
    },
    {
      id: 'info-shuffle',
      question: { en: 'Shuffle all the letters of a sentence until it is nonsense. What happens to its letter entropy?', ja: '{文|ぶん}の{文字|もじ}をぜんぶまぜて、{意味|いみ}をなくしてしまうと、{文字|もじ}のエントロピーは？' },
      metric: { en: 'Letter entropy', ja: '{文字|もじ}のエントロピー' },
      beforeLabel: { en: 'Sentence', ja: '{元|もと}の{文|ぶん}' }, afterLabel: { en: 'Shuffled', ja: 'まぜた{文字|もじ}' },
      unit: BIT, digits: 2, tolerance: 0.005, before: { ...base, bench: 'meaning' }, after: { ...base, bench: 'meaning', phrase: shuffled }, run: ofBoth((c) => I.letterEntropy(c.phrase)),
      method: 'Exact: plug-in entropy of single-letter frequencies',
      explain: { en: 'Exactly the same. Letter entropy counts how often each letter appears and nothing else. Meaning lives in the arrangement, and in what the reader knows; this number cannot see either.', ja: 'まったく{同|おな}じ！ {文字|もじ}のエントロピーは「どの{文字|もじ}が{何回|なんかい}{出|で}たか」しか{見|み}ていない。{意味|いみ}は{並|なら}び{方|かた}と、{読|よ}む{人|ひと}の{知識|ちしき}の{中|なか}にあるんだ。' },
      wonder: { en: 'What would you have to measure instead to tell the two apart?', ja: 'ふたつを{見分|みわ}けるには、{何|なに}をはかればいい？' },
    },
    {
      id: 'info-junk',
      question: { en: 'A weather report has one useful bit. Add five coin flips to it. How much does the longer report tell you about rain?', ja: '{役|やく}に{立|た}つことがひとつだけ{書|か}かれた{天気|てんき}メモに、コイン{投|な}げの{結果|けっか}を5つ{足|た}す。{雨|あめ}についてわかることは？' },
      metric: { en: 'Mutual information with “rain?”', ja: '「{雨|あめ}？」についての{情報|じょうほう}' },
      beforeLabel: { en: 'Short report', ja: '{短|みじか}いメモ' }, afterLabel: { en: 'With 5 coin flips', ja: 'コイン5{回|かい}つき' },
      unit: BIT, digits: 2, tolerance: 0.005, before: { ...base, bench: 'meaning', junk: 0 }, after: { ...base, bench: 'meaning', junk: 5 }, run: ofBoth((c) => I.reportUseful(c.reliability)),
      method: 'Exact: I(X;T) = 1 − h(q); verified against the full joint distribution in the test suite',
      explain: { en: 'No change. The report’s entropy rose from 1 to 6 bits, but the new bits have nothing to do with rain. More information is not more knowledge about a particular question.', ja: '{変|か}わらない。メモのエントロピーは1から6ビットにふえたのに、ふえた{分|ぶん}は{雨|あめ}と{関係|かんけい}がない。{情報|じょうほう}の{量|りょう}と、{知|し}りたいことの{答|こた}えは、{別|べつ}のものなんだ。' },
      wonder: { en: 'Could the extra bits even make it harder to learn? Check the Research room.', ja: 'よけいな{情報|じょうほう}は、{学|まな}ぶのをじゃまするかな？「けんきゅう」でたしかめよう。' },
    },
  ],
  ideas: [
    { title: { en: 'Four words, four things', ja: '4つの{言葉|ことば}、4つの{意味|いみ}' }, body: { en: 'Surprise belongs to one event: −log₂ p. Entropy is the average surprise of a source, a measure of uncertainty. Mutual information is how much one thing reduces uncertainty about another. Meaning is none of these. It depends on a world and a reader, and no formula in this room measures it.', ja: '「おどろき」は1{回|かい}のできごとのもの。「エントロピー」はおどろきの{平均|へいきん}で、わからなさの{量|りょう}。「{相互|そうご}{情報|じょうほう}{量|りょう}」は、あるものを{知|し}ると{別|べつ}のもののわからなさがどれだけ{減|へ}るか。「{意味|いみ}」はそのどれでもない。この{部屋|へや}の{式|しき}では、はかれないんだ。' } },
    { title: { en: 'Uncorrelated is not unrelated', ja: '「{相関|そうかん}ゼロ」でも{関係|かんけい}はある' }, body: { en: 'Correlation only sees straight-line relationships. Mutual information is zero exactly when two variables are independent, so it notices curves, rings and any other pattern. In the Pair bench you can draw a relationship that correlation misses completely.', ja: '{相関|そうかん}は、まっすぐな{関係|かんけい}しか{見|み}えない。{相互|そうご}{情報|じょうほう}{量|りょう}は、{曲|ま}がった{関係|かんけい}にも{気|き}づく。「ペア」の{台|だい}で、{相関|そうかん}が{見|み}のがす{形|かたち}をかいてみよう。' } },
  ],
  challenges: [
    {
      id: 'one-and-a-half',
      title: { en: 'Exactly one and a half', ja: 'ちょうど1.5' },
      goal: { en: 'Surprise Machine: use at least three shapes and make the entropy 1.500 bits, give or take 0.005.', ja: 'びっくりマシン：3つ{以上|いじょう}の{形|かたち}を{使|つか}って、エントロピーをちょうど1.500ビット（±0.005）にしよう。' },
      hint: { en: 'Chances of ½, ¼ and ⅛ have surprises that are whole numbers.', ja: '{確率|かくりつ}が ½、¼、⅛ のとき、おどろきはぴったりの{整数|せいすう}になるよ。' },
      *check(c) {
        yield 0.5;
        const h = I.entropy(I.normalize(c.weights)), k = c.weights.filter((x) => x > 0).length;
        return [
          { label: { en: 'Shapes in use', ja: '{使|つか}っている{形|かたち}' }, value: `${k}`, ok: k >= 3 },
          { label: { en: 'Entropy', ja: 'エントロピー' }, value: `${h.toFixed(3)} bits`, ok: Math.abs(h - 1.5) <= 0.005 },
        ];
      },
    },
    {
      id: 'loud-and-useless',
      title: { en: 'Loud and useless', ja: 'にぎやかなのに{役|やく}に{立|た}たない' },
      goal: { en: 'Meaning bench: build a report with at least 5 bits of entropy that tells you less than 0.05 bits about rain.', ja: '「{意味|いみ}」の{台|だい}：エントロピーは5ビット{以上|いじょう}なのに、{雨|あめ}については0.05ビット{未満|みまん}しかわからないメモを{作|つく}ろう。' },
      hint: { en: 'One slider adds entropy. The other one controls usefulness. They are independent.', ja: 'ひとつのスライダーはエントロピーを、もうひとつは{役|やく}に{立|た}つ{度合|どあ}いを{変|か}える。' },
      *check(c) {
        yield 0.5;
        const h = I.reportEntropy(c.junk), u = I.reportUseful(c.reliability);
        return [
          { label: { en: 'Entropy of the report', ja: 'メモのエントロピー' }, value: `${h.toFixed(2)} bits`, ok: h >= 5 },
          { label: { en: 'Information about rain', ja: '{雨|あめ}についての{情報|じょうほう}' }, value: `${u.toFixed(3)} bits`, ok: u < 0.05 },
        ];
      },
    },
    {
      id: 'hidden-bond',
      title: { en: 'The hidden bond', ja: 'かくれたつながり' },
      goal: { en: 'Pair bench: draw a relationship with correlation between −0.02 and 0.02 but at least 0.5 bits of mutual information.', ja: '「ペア」の{台|だい}：{相関|そうかん}がほぼ0（±0.02）なのに、{相互|そうご}{情報|じょうほう}{量|りょう}が0.5ビット{以上|いじょう}ある{形|かたち}をかこう。' },
      hint: { en: 'Think of shapes that are the same left and right, but are not a flat field.', ja: '{左右|さゆう}{対称|たいしょう}で、でも{平|たい}らではない{形|かたち}を{考|かんが}えてみよう。' },
      *check(c) {
        yield 0.5;
        const s = I.jointStats(c.joint, 5, 5);
        return [
          { label: { en: 'Correlation', ja: '{相関|そうかん}' }, value: s.corr.toFixed(3), ok: Math.abs(s.corr) <= 0.02 },
          { label: { en: 'Mutual information', ja: '{相互|そうご}{情報|じょうほう}{量|りょう}' }, value: `${s.mi.toFixed(3)} bits`, ok: s.mi >= 0.5 },
        ];
      },
    },
    {
      id: 'faithful-liar',
      title: { en: 'The faithful liar', ja: '{正直|しょうじき}なうそつき' },
      goal: { en: 'Channel bench: make more than 90% of the dots arrive wrong, yet keep more than 0.8 bits of capacity per dot.', ja: '「{通信|つうしん}」の{台|だい}：{点|てん}の90%より{多|おお}くがまちがって{届|とど}くのに、1{点|てん}あたり0.8ビットより{多|おお}く{伝|つた}わるようにしよう。' },
      hint: { en: 'Look at the shape of the capacity curve in Understand mode.', ja: '「わかる」モードの{容量|ようりょう}のグラフの{形|かたち}を{見|み}てみよう。' },
      *check(c) {
        yield 0.5;
        const k = I.bscCapacity(c.flip);
        return [
          { label: { en: 'Dots flipped', ja: 'まちがう{点|てん}' }, value: `${(c.flip * 100).toFixed(0)}%`, ok: c.flip > 0.9 },
          { label: { en: 'Capacity', ja: '{伝|つた}えられる{量|りょう}' }, value: `${k.toFixed(3)} bits`, ok: k > 0.8 },
        ];
      },
    },
  ],
  math: [
    {
      title: { en: 'Surprise, entropy, mutual information', ja: '驚き・エントロピー・相互情報量' },
      body: { en: 'Entropy is a property of a probability distribution, not of a message’s content. Mutual information is symmetric, never negative, and zero exactly when X and Y are independent.', ja: 'エントロピーは確率分布の性質であり、メッセージの内容の性質ではない。相互情報量は対称で、負にならず、独立のときだけ 0 になる。' },
      tex: [
        String.raw`i(x)=-\log_2 p(x),\qquad H(X)=\sum_x p(x)\,i(x)`,
        String.raw`H(X\mid Y)=H(X,Y)-H(Y)`,
        String.raw`I(X;Y)=H(X)-H(X\mid Y)=\sum_{x,y}p(x,y)\log_2\frac{p(x,y)}{p(x)p(y)}`,
      ],
    },
    {
      title: { en: 'The binary symmetric channel', ja: '二元対称通信路' },
      body: { en: 'Each bit flips with probability f. Capacity is reached by a half-and-half input. Sending n copies and voting lowers the error rate but also cuts the rate to 1/n; Shannon’s theorem says better codes exist that keep a positive rate at vanishing error, for any rate below capacity.', ja: '各ビットは確率 f で反転する。容量は 0 と 1 が半々の入力で達成される。n 回送って多数決をとると誤りは減るが、速度も 1/n に落ちる。シャノンの定理は、容量未満の任意の速度で誤りをいくらでも小さくできる、もっと良い符号の存在を示す。' },
      tex: [String.raw`C=1-h(f),\qquad h(f)=-f\log_2 f-(1-f)\log_2(1-f)`, String.raw`P_{\text{wrong}}(n)=\sum_{k>n/2}\binom nk f^k(1-f)^{n-k}`],
    },
    {
      title: { en: 'Why small samples mislead', ja: '小さな標本が誤解を生む理由' },
      body: { en: 'Entropy is concave, so by Jensen’s inequality the plug-in estimate is too low on average. To first order the bias depends only on the number of possible outcomes K and the sample size N. For mutual information the same effect points upwards: independent variables appear related. The Miller–Madow correction uses the number of outcomes actually seen, so it under-corrects when many are missing.', ja: 'エントロピーは凹関数なので、イェンセンの不等式より、単純な推定は平均して低すぎる。偏りは一次近似で、結果の種類数 K と標本数 N だけで決まる。相互情報量では逆に高く出るため、独立な変数にも関係があるように見える。' },
      tex: [String.raw`\mathbb E[\hat H]\approx H-\frac{K-1}{2N\ln2}`, String.raw`\mathbb E[\hat I]\approx I+\frac{K_{XY}-K_X-K_Y+1}{2N\ln2}`],
    },
  ],
  open: [
    { en: 'At what ratio of sample size to alphabet size does each estimator become trustworthy? Does the answer depend on the shape of the distribution?', ja: '標本数と種類数の比がどのくらいになると、各推定量は信頼できる？ 分布の形にも依存するだろうか？' },
    { en: 'The memorising learner is hurt by junk bits. How much does a learner gain by knowing which bits could matter?', ja: '丸暗記の学習者は無関係なビットに弱い。どのビットが重要かを知っていると、どれだけ得をする？' },
    { en: 'Is there any useful measure of “meaning” that does not mention a reader, a goal or a world?', ja: '読み手・目的・世界に触れずに「意味」を測る有用な尺度はありうるだろうか？' },
  ],
  cautions: [
    { en: 'Shannon information is not meaning, intelligence or scientific knowledge. Shannon himself set semantics aside in 1948.', ja: 'シャノンの情報量は、意味でも知能でも科学的知識でもない。シャノン自身が1948年に意味の問題を脇に置いた。' },
    { en: 'Mutual information shows association, not cause.', ja: '相互情報量が示すのは関連であって、因果関係ではない。' },
    { en: 'Letter entropy ignores order. It is not the entropy rate of a language.', ja: '文字エントロピーは順序を無視する。言語のエントロピーレートとは異なる。' },
  ],
  references: [
    'Shannon, C. E. (1948). A mathematical theory of communication. Bell System Technical Journal 27, 379–423, 623–656.',
    'Miller, G. A. (1955). Note on the bias of information estimates. In Information Theory in Psychology, 95–100.',
    'Paninski, L. (2003). Estimation of entropy and mutual information. Neural Computation 15, 1191–1253.',
    'Cover, T. M. & Thomas, J. A. (2006). Elements of Information Theory, 2nd ed. Wiley.',
  ],
};
