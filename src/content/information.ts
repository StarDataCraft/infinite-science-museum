import { defaults } from '../engine/params';
import { Rng } from '../engine/rng';
import type { Job } from '../engine/run';
import * as I from '../models/information';
import type { ExhibitContent, InquiryResult } from './types';

const base = defaults(I.infoSpecs);
type C = I.InfoConfig;
const BIT = { en: 'bits', ja: 'ビット', zh: '比特' };
const ofBoth = (f: (c: C) => number) => function* (a: C, b: C): Job<InquiryResult> { yield 0.5; return { before: f(a), after: f(b) }; };

/** Picks the shuffled version of the base sentence deterministically. */
const shuffled = I.shuffleText(base.phrase, new Rng(7));

export const information: ExhibitContent<C> = {
  id: 'information',
  name: { en: 'The Information Laboratory', ja: '{情報|じょうほう}のじっけん{室|しつ}', zh: '信息实验室' },
  question: { en: 'What is the difference between information, surprise, uncertainty, and meaningful knowledge?', ja: '「おどろき」「わからなさ」「{意味|いみ}」は、どうちがうの？', zh: '信息、惊讶、不确定和有意义的知识，到底有什么不同？' },
  teaser: { en: 'Send a picture through a storm of noise.', ja: 'ざあざあ{雑音|ざつおん}の{中|なか}へ、{絵|え}を{送|おく}ってみよう。', zh: '让一幅画穿过噪声的风暴。' },
  guide: [
    { en: 'Draw a picture, then turn up the noise. When can you no longer tell what it was?', ja: '{絵|え}をかいて、{雑音|ざつおん}をふやそう。どこから{何|なに}の{絵|え}かわからなくなる？', zh: '画一幅画，再把噪声调大。到什么时候就认不出来了？' },
    { en: 'Keep going, all the way to 100%. Look closely.', ja: 'そのまま100%まで{上|あ}げてみて。よーく{見|み}てね。', zh: '继续调，一直到 100%。仔细看。' },
    { en: 'In the Surprise Machine, rare shapes make tall towers. Can you build a machine that never surprises you?', ja: '「びっくりマシン」では、めずらしい{形|かたち}ほど{高|たか}い{塔|とう}になる。ぜんぜんびっくりしないマシンは{作|つく}れる？', zh: '在“惊讶机器”里，越少见的形状，塔越高。你能造出一台永远不让人惊讶的机器吗？' },
  ],
  inquiries: [
    {
      id: 'info-noise',
      question: { en: 'At 50% noise, half the dots arrive wrong. Turn it up to 100%: every single dot is wrong. How much information gets through now?', ja: '{雑音|ざつおん}50%だと、{点|てん}の{半分|はんぶん}がまちがって{届|とど}く。100%にすると、ぜんぶの{点|てん}がまちがう。{届|とど}く{情報|じょうほう}は？', zh: '噪声 50% 时，有一半的点会传错。调到 100%，每一个点都错。这时能传过去多少信息？' },
      metric: { en: 'Information per dot, for a half-black picture', ja: '{点|てん}ひとつあたりの{情報|じょうほう}', zh: '每个点传递的信息（黑白各半的画）' },
      beforeLabel: { en: '50% noise', ja: '{雑音|ざつおん} 50%', zh: '噪声 50%' }, afterLabel: { en: '100% noise', ja: '{雑音|ざつおん} 100%', zh: '噪声 100%' },
      unit: BIT, digits: 2, tolerance: 0.02, before: { ...base, bench: 'channel', flip: 0.5 }, after: { ...base, bench: 'channel', flip: 1 }, run: ofBoth((c) => I.bscCapacity(c.flip)),
      method: 'Exact: capacity of the binary symmetric channel, 1 − h(f)',
      explain: { en: 'It jumps from nothing to everything. A channel that is always wrong is perfectly reliable: just swap black and white. The real destroyer of information is not being wrong, but being wrong unpredictably.', ja: '0から{満点|まんてん}にはね{上|あ}がる！ 「いつも{必|かなら}ずまちがう」なら、{白黒|しろくろ}を{逆|ぎゃく}にすれば{元|もと}どおり。{情報|じょうほう}をこわすのは「まちがい」ではなく、「いつまちがうかわからない」ことなんだ。', zh: '从什么都没有，一下子变成全部。永远出错的信道其实完全可靠：把黑白对调就行。真正毁掉信息的不是出错，而是不知道什么时候会出错。' },
      wonder: { en: 'If someone always lies, can you learn the truth from them?', ja: 'いつもうそをつく{人|ひと}から、{本当|ほんとう}のことを{知|し}ることはできる？', zh: '如果一个人永远说谎，你能从他那里得到真相吗？' },
    },
    {
      id: 'info-coin',
      question: { en: 'A fair coin becomes a trick coin that lands heads 90% of the time. What happens to its entropy?', ja: 'ふつうのコインを、90%おもてが{出|で}るインチキコインに{変|か}えると、エントロピー（わからなさ）は？', zh: '把一枚公平的硬币换成 90% 正面朝上的作弊硬币，它的熵会怎样？' },
      metric: { en: 'Entropy per toss', ja: '1{回|かい}あたりのエントロピー', zh: '每次抛掷的熵' },
      beforeLabel: { en: 'Fair coin', ja: 'ふつうのコイン', zh: '公平硬币' }, afterLabel: { en: '90 / 10 coin', ja: '90 / 10 のコイン', zh: '90 / 10 硬币' },
      unit: BIT, digits: 2, tolerance: 0.02, before: { ...base, bench: 'source', weights: [50, 50] }, after: { ...base, bench: 'source', weights: [90, 10] }, run: ofBoth((c) => I.entropy(I.normalize(c.weights))),
      method: 'Exact: Shannon entropy',
      explain: { en: 'It falls to about 0.47 bits. A rare tail is a big surprise (3.3 bits), but it seldom happens. Entropy is the average surprise, and on average this coin tells you what you already expected.', ja: '{約|やく}0.47ビットに{下|さ}がる。うらが{出|で}ると{大|おお}きなおどろき（3.3ビット）だけれど、めったに{出|で}ない。エントロピーは「おどろきの{平均|へいきん}」なんだ。', zh: '降到约 0.47 比特。偶尔出现的反面令人非常惊讶（3.3 比特），但很少发生。熵是平均的惊讶，而平均来说，这枚硬币告诉你的都是你早已料到的事。' },
      wonder: { en: 'What mix of four shapes surprises you the most on average?', ja: '4つの{形|かたち}をどうまぜると、{平均|へいきん}のおどろきがいちばん{大|おお}きい？', zh: '四种形状怎样搭配，平均最让人惊讶？' },
    },
    {
      id: 'info-shuffle',
      question: { en: 'Shuffle all the letters of a sentence until it is nonsense. What happens to its letter entropy?', ja: '{文|ぶん}の{文字|もじ}をぜんぶまぜて、{意味|いみ}をなくしてしまうと、{文字|もじ}のエントロピーは？', zh: '把一句话的字全部打乱，直到毫无意义。它的字符熵会怎样？' },
      metric: { en: 'Letter entropy', ja: '{文字|もじ}のエントロピー', zh: '字符熵' },
      beforeLabel: { en: 'Sentence', ja: '{元|もと}の{文|ぶん}', zh: '原句' }, afterLabel: { en: 'Shuffled', ja: 'まぜた{文字|もじ}', zh: '打乱后' },
      unit: BIT, digits: 2, tolerance: 0.005, before: { ...base, bench: 'meaning' }, after: { ...base, bench: 'meaning', phrase: shuffled }, run: ofBoth((c) => I.letterEntropy(c.phrase)),
      method: 'Exact: plug-in entropy of single-letter frequencies',
      explain: { en: 'Exactly the same. Letter entropy counts how often each letter appears and nothing else. Meaning lives in the arrangement, and in what the reader knows; this number cannot see either.', ja: 'まったく{同|おな}じ！ {文字|もじ}のエントロピーは「どの{文字|もじ}が{何回|なんかい}{出|で}たか」しか{見|み}ていない。{意味|いみ}は{並|なら}び{方|かた}と、{読|よ}む{人|ひと}の{知識|ちしき}の{中|なか}にあるんだ。', zh: '完全相同。字符熵只统计每个字出现了几次，别的一概不管。意义在于排列，也在于读者知道什么，这个数字两样都看不见。' },
      wonder: { en: 'What would you have to measure instead to tell the two apart?', ja: 'ふたつを{見分|みわ}けるには、{何|なに}をはかればいい？', zh: '要分辨这两句话，你该测量什么？' },
    },
    {
      id: 'info-junk',
      question: { en: 'A weather report has one useful bit. Add five coin flips to it. How much does the longer report tell you about rain?', ja: '{役|やく}に{立|た}つことがひとつだけ{書|か}かれた{天気|てんき}メモに、コイン{投|な}げの{結果|けっか}を5つ{足|た}す。{雨|あめ}についてわかることは？', zh: '一份天气便条里有一条有用的信息。再加上五次抛硬币的结果。这份更长的便条，关于下雨能告诉你多少？' },
      metric: { en: 'Mutual information with “rain?”', ja: '「{雨|あめ}？」についての{情報|じょうほう}', zh: '与“会下雨吗？”之间的互信息' },
      beforeLabel: { en: 'Short report', ja: '{短|みじか}いメモ', zh: '短便条' }, afterLabel: { en: 'With 5 coin flips', ja: 'コイン5{回|かい}つき', zh: '加上 5 次抛硬币' },
      unit: BIT, digits: 2, tolerance: 0.005, before: { ...base, bench: 'meaning', junk: 0 }, after: { ...base, bench: 'meaning', junk: 5 }, run: ofBoth((c) => I.reportUseful(c.reliability)),
      method: 'Exact: I(X;T) = 1 − h(q); verified against the full joint distribution in the test suite',
      explain: { en: 'No change. The report’s entropy rose from 1 to 6 bits, but the new bits have nothing to do with rain. More information is not more knowledge about a particular question.', ja: '{変|か}わらない。メモのエントロピーは1から6ビットにふえたのに、ふえた{分|ぶん}は{雨|あめ}と{関係|かんけい}がない。{情報|じょうほう}の{量|りょう}と、{知|し}りたいことの{答|こた}えは、{別|べつ}のものなんだ。', zh: '没有变化。便条的熵从 1 比特升到 6 比特，但多出来的都和下雨无关。信息更多，并不等于对某个问题知道得更多。' },
      wonder: { en: 'Could the extra bits even make it harder to learn? Check the Research room.', ja: 'よけいな{情報|じょうほう}は、{学|まな}ぶのをじゃまするかな？「けんきゅう」でたしかめよう。', zh: '多余的信息会不会反而让学习更难？去“研究”模式看看。' },
    },
  ],
  ideas: [
    { title: { en: 'Four words, four things', ja: '4つの{言葉|ことば}、4つの{意味|いみ}', zh: '四个词，四件事' }, body: { en: 'Surprise belongs to one event: −log₂ p. Entropy is the average surprise of a source, a measure of uncertainty. Mutual information is how much one thing reduces uncertainty about another. Meaning is none of these. It depends on a world and a reader, and no formula in this room measures it.', ja: '「おどろき」は1{回|かい}のできごとのもの。「エントロピー」はおどろきの{平均|へいきん}で、わからなさの{量|りょう}。「{相互|そうご}{情報|じょうほう}{量|りょう}」は、あるものを{知|し}ると{別|べつ}のもののわからなさがどれだけ{減|へ}るか。「{意味|いみ}」はそのどれでもない。この{部屋|へや}の{式|しき}では、はかれないんだ。', zh: '惊讶属于单个事件：−log₂ p。熵是一个信源的平均惊讶，衡量不确定性。互信息是知道一件事后，另一件事的不确定性减少了多少。意义不是其中任何一个，它取决于世界和读者，这个展厅里没有公式能测量它。' } },
    { title: { en: 'Uncorrelated is not unrelated', ja: '「{相関|そうかん}ゼロ」でも{関係|かんけい}はある', zh: '不相关，不等于没关系' }, body: { en: 'Correlation only sees straight-line relationships. Mutual information is zero exactly when two variables are independent, so it notices curves, rings and any other pattern. In the Pair bench you can draw a relationship that correlation misses completely.', ja: '{相関|そうかん}は、まっすぐな{関係|かんけい}しか{見|み}えない。{相互|そうご}{情報|じょうほう}{量|りょう}は、{曲|ま}がった{関係|かんけい}にも{気|き}づく。「ペア」の{台|だい}で、{相関|そうかん}が{見|み}のがす{形|かたち}をかいてみよう。', zh: '相关系数只看得见直线关系。互信息只有在两个变量独立时才为零，所以弯曲、环形和其他任何形状的关系它都能察觉。在“成对”实验台上，你可以画出一个相关系数完全看不见的关系。' } },
  ],
  challenges: [
    {
      id: 'one-and-a-half',
      title: { en: 'Exactly one and a half', ja: 'ちょうど1.5', zh: '恰好一个半' },
      goal: { en: 'Surprise Machine: use at least three shapes and make the entropy 1.500 bits, give or take 0.005.', ja: 'びっくりマシン：3つ{以上|いじょう}の{形|かたち}を{使|つか}って、エントロピーをちょうど1.500ビット（±0.005）にしよう。', zh: '惊讶机器：至少用三种形状，让熵等于 1.500 比特，误差不超过 0.005。' },
      hint: { en: 'Chances of ½, ¼ and ⅛ have surprises that are whole numbers.', ja: '{確率|かくりつ}が ½、¼、⅛ のとき、おどろきはぴったりの{整数|せいすう}になるよ。', zh: '概率为 ½、¼、⅛ 时，惊讶正好是整数。' },
      *check(c) {
        yield 0.5;
        const h = I.entropy(I.normalize(c.weights)), k = c.weights.filter((x) => x > 0).length;
        return [
          { label: { en: 'Shapes in use', ja: '{使|つか}っている{形|かたち}', zh: '使用的形状数' }, value: `${k}`, ok: k >= 3 },
          { label: { en: 'Entropy', ja: 'エントロピー', zh: '熵' }, value: `${h.toFixed(3)} bits`, ok: Math.abs(h - 1.5) <= 0.005 },
        ];
      },
    },
    {
      id: 'loud-and-useless',
      title: { en: 'Loud and useless', ja: 'にぎやかなのに{役|やく}に{立|た}たない', zh: '热闹却没用' },
      goal: { en: 'Meaning bench: build a report with at least 5 bits of entropy that tells you less than 0.05 bits about rain.', ja: '「{意味|いみ}」の{台|だい}：エントロピーは5ビット{以上|いじょう}なのに、{雨|あめ}については0.05ビット{未満|みまん}しかわからないメモを{作|つく}ろう。', zh: '“意义”实验台：做一份熵不低于 5 比特、关于下雨却只提供不到 0.05 比特信息的便条。' },
      hint: { en: 'One slider adds entropy. The other one controls usefulness. They are independent.', ja: 'ひとつのスライダーはエントロピーを、もうひとつは{役|やく}に{立|た}つ{度合|どあ}いを{変|か}える。', zh: '一个滑块增加熵，另一个控制有没有用。两者互不影响。' },
      *check(c) {
        yield 0.5;
        const h = I.reportEntropy(c.junk), u = I.reportUseful(c.reliability);
        return [
          { label: { en: 'Entropy of the report', ja: 'メモのエントロピー', zh: '便条的熵' }, value: `${h.toFixed(2)} bits`, ok: h >= 5 },
          { label: { en: 'Information about rain', ja: '{雨|あめ}についての{情報|じょうほう}', zh: '关于下雨的信息' }, value: `${u.toFixed(3)} bits`, ok: u < 0.05 },
        ];
      },
    },
    {
      id: 'hidden-bond',
      title: { en: 'The hidden bond', ja: 'かくれたつながり', zh: '隐藏的联系' },
      goal: { en: 'Pair bench: draw a relationship with correlation between −0.02 and 0.02 but at least 0.5 bits of mutual information.', ja: '「ペア」の{台|だい}：{相関|そうかん}がほぼ0（±0.02）なのに、{相互|そうご}{情報|じょうほう}{量|りょう}が0.5ビット{以上|いじょう}ある{形|かたち}をかこう。', zh: '“成对”实验台：画一个相关系数在 −0.02 到 0.02 之间、互信息却至少有 0.5 比特的关系。' },
      hint: { en: 'Think of shapes that are the same left and right, but are not a flat field.', ja: '{左右|さゆう}{対称|たいしょう}で、でも{平|たい}らではない{形|かたち}を{考|かんが}えてみよう。', zh: '想想那些左右对称、但又不是一片平坦的形状。' },
      *check(c) {
        yield 0.5;
        const s = I.jointStats(c.joint, 5, 5);
        return [
          { label: { en: 'Correlation', ja: '{相関|そうかん}', zh: '相关系数' }, value: s.corr.toFixed(3), ok: Math.abs(s.corr) <= 0.02 },
          { label: { en: 'Mutual information', ja: '{相互|そうご}{情報|じょうほう}{量|りょう}', zh: '互信息' }, value: `${s.mi.toFixed(3)} bits`, ok: s.mi >= 0.5 },
        ];
      },
    },
    {
      id: 'faithful-liar',
      title: { en: 'The faithful liar', ja: '{正直|しょうじき}なうそつき', zh: '诚实的说谎者' },
      goal: { en: 'Channel bench: make more than 90% of the dots arrive wrong, yet keep more than 0.8 bits of capacity per dot.', ja: '「{通信|つうしん}」の{台|だい}：{点|てん}の90%より{多|おお}くがまちがって{届|とど}くのに、1{点|てん}あたり0.8ビットより{多|おお}く{伝|つた}わるようにしよう。', zh: '“噪声信道”实验台：让 90% 以上的点传错，同时每个点的信道容量仍高于 0.8 比特。' },
      hint: { en: 'Look at the shape of the capacity curve in Understand mode.', ja: '「わかる」モードの{容量|ようりょう}のグラフの{形|かたち}を{見|み}てみよう。', zh: '看看“理解”模式里容量曲线的形状。' },
      *check(c) {
        yield 0.5;
        const k = I.bscCapacity(c.flip);
        return [
          { label: { en: 'Dots flipped', ja: 'まちがう{点|てん}', zh: '翻转的点' }, value: `${(c.flip * 100).toFixed(0)}%`, ok: c.flip > 0.9 },
          { label: { en: 'Capacity', ja: '{伝|つた}えられる{量|りょう}', zh: '容量' }, value: `${k.toFixed(3)} bits`, ok: k > 0.8 },
        ];
      },
    },
  ],
  math: [
    {
      title: { en: 'Surprise, entropy, mutual information', ja: '驚き・エントロピー・相互情報量', zh: '惊讶、熵、互信息' },
      body: { en: 'Entropy is a property of a probability distribution, not of a message’s content. Mutual information is symmetric, never negative, and zero exactly when X and Y are independent.', ja: 'エントロピーは確率分布の性質であり、メッセージの内容の性質ではない。相互情報量は対称で、負にならず、独立のときだけ 0 になる。', zh: '熵是概率分布的性质，不是消息内容的性质。互信息是对称的，永不为负，只有当 X 与 Y 独立时才等于零。' },
      tex: [
        String.raw`i(x)=-\log_2 p(x),\qquad H(X)=\sum_x p(x)\,i(x)`,
        String.raw`H(X\mid Y)=H(X,Y)-H(Y)`,
        String.raw`I(X;Y)=H(X)-H(X\mid Y)=\sum_{x,y}p(x,y)\log_2\frac{p(x,y)}{p(x)p(y)}`,
      ],
    },
    {
      title: { en: 'The binary symmetric channel', ja: '二元対称通信路', zh: '二元对称信道' },
      body: { en: 'Each bit flips with probability f. Capacity is reached by a half-and-half input. Sending n copies and voting lowers the error rate but also cuts the rate to 1/n; Shannon’s theorem says better codes exist that keep a positive rate at vanishing error, for any rate below capacity.', ja: '各ビットは確率 f で反転する。容量は 0 と 1 が半々の入力で達成される。n 回送って多数決をとると誤りは減るが、速度も 1/n に落ちる。シャノンの定理は、容量未満の任意の速度で誤りをいくらでも小さくできる、もっと良い符号の存在を示す。', zh: '每个比特以概率 f 翻转。输入 0 和 1 各占一半时达到容量。重复发送 n 次再投票可以降低错误率，但速率也降到 1/n。香农定理指出，只要速率低于容量，就存在更好的编码，能在保持速率的同时让错误率趋近于零。' },
      tex: [String.raw`C=1-h(f),\qquad h(f)=-f\log_2 f-(1-f)\log_2(1-f)`, String.raw`P_{\text{wrong}}(n)=\sum_{k>n/2}\binom nk f^k(1-f)^{n-k}`],
    },
    {
      title: { en: 'Why small samples mislead', ja: '小さな標本が誤解を生む理由', zh: '小样本为什么会误导人' },
      body: { en: 'Entropy is concave, so by Jensen’s inequality the plug-in estimate is too low on average. To first order the bias depends only on the number of possible outcomes K and the sample size N. For mutual information the same effect points upwards: independent variables appear related. The Miller–Madow correction uses the number of outcomes actually seen, so it under-corrects when many are missing.', ja: 'エントロピーは凹関数なので、イェンセンの不等式より、単純な推定は平均して低すぎる。偏りは一次近似で、結果の種類数 K と標本数 N だけで決まる。相互情報量では逆に高く出るため、独立な変数にも関係があるように見える。', zh: '熵是凹函数，由詹森不等式可知，直接估计平均会偏低。在一阶近似下，偏差只取决于可能结果的数目 K 和样本量 N。对互信息，同样的效应却使结果偏高：独立的变量看起来有关系。Miller–Madow 修正用的是实际见到的结果数，所以当很多结果没有出现时，修正会不足。' },
      tex: [String.raw`\mathbb E[\hat H]\approx H-\frac{K-1}{2N\ln2}`, String.raw`\mathbb E[\hat I]\approx I+\frac{K_{XY}-K_X-K_Y+1}{2N\ln2}`],
    },
  ],
  open: [
    { en: 'At what ratio of sample size to alphabet size does each estimator become trustworthy? Does the answer depend on the shape of the distribution?', ja: '標本数と種類数の比がどのくらいになると、各推定量は信頼できる？ 分布の形にも依存するだろうか？', zh: '样本量与符号数之比达到多少时，各种估计才可信？答案与分布的形状有关吗？' },
    { en: 'The memorising learner is hurt by junk bits. How much does a learner gain by knowing which bits could matter?', ja: '丸暗記の学習者は無関係なビットに弱い。どのビットが重要かを知っていると、どれだけ得をする？', zh: '死记硬背的学习者会被无用信息拖累。如果事先知道哪些信息可能有用，能好多少？' },
    { en: 'Is there any useful measure of “meaning” that does not mention a reader, a goal or a world?', ja: '読み手・目的・世界に触れずに「意味」を測る有用な尺度はありうるだろうか？', zh: '有没有一种有用的“意义”度量，可以不提读者、目的或世界？' },
  ],
  cautions: [
    { en: 'Shannon information is not meaning, intelligence or scientific knowledge. Shannon himself set semantics aside in 1948.', ja: 'シャノンの情報量は、意味でも知能でも科学的知識でもない。シャノン自身が1948年に意味の問題を脇に置いた。', zh: '香农信息不是意义、智能或科学知识。香农本人在 1948 年就把语义问题放到了一边。' },
    { en: 'Mutual information shows association, not cause.', ja: '相互情報量が示すのは関連であって、因果関係ではない。', zh: '互信息表示关联，不表示因果。' },
    { en: 'Letter entropy ignores order. It is not the entropy rate of a language.', ja: '文字エントロピーは順序を無視する。言語のエントロピーレートとは異なる。', zh: '字符熵不考虑顺序，它不是一门语言的熵率。' },
  ],
  references: [
    'Shannon, C. E. (1948). A mathematical theory of communication. Bell System Technical Journal 27, 379–423, 623–656.',
    'Miller, G. A. (1955). Note on the bias of information estimates. In Information Theory in Psychology, 95–100.',
    'Paninski, L. (2003). Estimation of entropy and mutual information. Neural Computation 15, 1191–1253.',
    'Cover, T. M. & Thomas, J. A. (2006). Elements of Information Theory, 2nd ed. Wiley.',
  ],
};
