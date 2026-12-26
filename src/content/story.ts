/** Step-by-step explanations: an everyday picture first, a formula last. Every number is checked in tests/story.test.ts. */
import type { ExhibitId } from '../engine/record';
import type { Bi } from './types';

export type FigureId = 'folds' | 'tenfold' | 'halving' | 'boxes' | 'liar' | 'firstVisits' | 'costs';
export interface Step { title: Bi; body: Bi; figure?: FigureId; tex?: string }
export interface Story { title: Bi; steps: Step[] }

export const STORIES: Record<ExhibitId, Story> = {
  chaos: {
    title: { en: 'How does almost nothing become everything?', ja: 'ほんの{少|すこ}しが、どうして{大|おお}きなちがいになるの？', zh: '差一点点，怎么会变成差很多？' },
    steps: [
      {
        title: { en: 'Fold a sheet of paper', ja: '{紙|かみ}を{折|お}ってみる', zh: '先想象折一张纸' }, figure: 'folds',
        body: { en: 'Paper is about 0.1 mm thick. Each fold doubles it. 10 folds would make 10 cm; 20 would be taller than a 30-storey building. Each step is modest. The repeating is what makes it enormous.', ja: '{紙|かみ}の{厚|あつ}さは{約|やく}0.1 mm。1{回|かい}{折|お}ると2{倍|ばい}になる。10{回|かい}で{約|やく}10 cm、20{回|かい}{折|お}れたら30{階|かい}{建|だ}てのビルより{高|たか}い。1{回|かい}ずつは{小|ちい}さくても、くり{返|かえ}すとものすごく{大|おお}きくなるんだ。', zh: '一张纸大约厚 0.1 毫米，每折一次，厚度翻倍。折 10 次约有 10 厘米，要是能折 20 次，就比 30 层楼还高。每一步都不起眼，厉害的是“一再翻倍”。' },
      },
      {
        title: { en: 'The pendulum’s gap does the same', ja: 'ふりこの{差|さ}も、おなじ', zh: '双摆的差距也是这样长大的' }, figure: 'tenfold',
        body: { en: 'The twins start 0.001° apart. That is far too small to see, but the motion keeps stretching it. The chart shows when the gap first became 10 times larger, then 10 times again. Each jump takes only a few seconds at most, however small the gap was before.', ja: 'ふたごの{差|さ}は、はじめ0.001°。{目|め}には{見|み}えないけれど、{動|うご}くたびに{引|ひ}きのばされる。グラフは、{差|さ}が10{倍|ばい}、また10{倍|ばい}になった{時刻|じこく}。どんなに{小|ちい}さくても、10{倍|ばい}になるのに{数秒|すうびょう}もかからない。', zh: '双胞胎起点只差 0.001°，肉眼根本看不出来，但运动会不断把它拉大。图里标出差距第一次变成 10 倍、再变成 10 倍的时刻。不管原来多小，每放大 10 倍最多只要几秒。' },
      },
      {
        title: { en: 'Why measuring better barely helps', ja: 'もっと{正確|せいかく}にはかっても…', zh: '为什么测得再准也帮助不大' },
        body: { en: 'Making the start 1000 times more exact only removes three of those tenfold jumps. In this museum’s experiment the twins then stay together for 12.7 seconds instead of 9.0. A thousand times the effort, not even four more seconds.', ja: 'はじめを1000{倍|ばい}{正確|せいかく}にしても、「10{倍|ばい}」が3{回|かい}ぶん{減|へ}るだけ。この{科学館|かがくかん}の{実験|じっけん}では、{別|わか}れるまでが9.0{秒|びょう}から12.7{秒|びょう}になった。1000{倍|ばい}がんばって、のびたのは4{秒|びょう}たらず。', zh: '把起点测得精确 1000 倍，也只是省掉三次“放大 10 倍”。在本馆的实验里，双胞胎分开的时间从 9.0 秒变成 12.7 秒。付出一千倍的努力，多换来不到四秒。' },
      },
      {
        title: { en: 'You already live with this', ja: '{毎日|まいにち}のくらしにもある', zh: '你每天都在和它打交道' },
        body: { en: 'Weather is the famous example. Air obeys known laws, yet nobody can measure all of it, and small unknowns grow. So tomorrow’s forecast is good and next month’s is not. Unpredictable does not mean lawless. It also does not mean everything: a gentle swing stays predictable.', ja: '{有名|ゆうめい}なのは{天気|てんき}。{空気|くうき}はきまりどおりに{動|うご}くけれど、ぜんぶをはかることはできず、{小|ちい}さな「わからない」が{育|そだ}つ。だから{明日|あした}の{予報|よほう}は{当|あ}たっても、{来月|らいげつ}の{天気|てんき}はわからない。きまりがないのではないよ。そして、{小|ちい}さなゆれのように{予想|よそう}できる{動|うご}きもある。', zh: '最有名的例子是天气。空气遵守已知的规律，但没人能把每一处都测到，那些小小的未知会越长越大。所以明天的预报挺准，下个月的就不行。无法预测，不等于没有规律；也不是所有事都如此，小幅的摆动就一直可以预测。' },
      },
      {
        title: { en: 'Now the formula is just a sentence', ja: '{式|しき}は、ひとつの{文|ぶん}', zh: '现在，公式只是一句话' }, tex: String.raw`t\approx\frac{1}{\lambda}\,\ln\frac{d}{\varepsilon}`,
        body: { en: 'Read it aloud: “the time you can predict is the number of growth steps between the starting error ε and the error d you can bear, times the length of one step, 1/λ.” The logarithm ln does the counting of steps. That is why a much smaller ε buys so little t.', ja: 'こう{読|よ}もう。「{予想|よそう}できる{時間|じかん}は、はじめのずれ ε が、がまんできるずれ d に{育|そだ}つまでの{段|だん}の{数|かず}に、1{段|だん}の{長|なが}さ 1/λ をかけたもの」。ln は{段|だん}の{数|かず}をかぞえる{係|かかり}。だから ε をうんと{小|ちい}さくしても、t は{少|すこ}ししかのびない。', zh: '把它念出来：“能预测多久，等于起点误差 ε 长到你能容忍的误差 d 要走多少级台阶，再乘以每级台阶的时长 1/λ。”对数 ln 做的就是数台阶。所以 ε 缩小很多，t 也只增加一点。' },
      },
    ],
  },
  information: {
    title: { en: 'What is a “bit”, really?', ja: '「ビット」って、なんだろう？', zh: '“比特”到底是什么？' },
    steps: [
      {
        title: { en: 'Play a guessing game', ja: 'あてっこゲーム', zh: '先玩一个猜盒子的游戏' }, figure: 'halving',
        body: { en: 'A coin is hidden in one of 8 boxes. You may only ask yes-or-no questions. Ask “is it in the left half?” and you go from 8 boxes to 4, to 2, to 1. Three questions always do it. That is all “3 bits” means: three good yes-or-no questions.', ja: '8つの{箱|はこ}のどれかに、コインがひとつ。「はい」か「いいえ」で{答|こた}えられる{質問|しつもん}だけできる。「{左|ひだり}{半分|はんぶん}にある？」ときけば、8→4→2→1。いつも3{回|かい}でわかる。「3ビット」とは、よい{質問|しつもん}3{回|かい}ぶん、ということ。', zh: '一枚硬币藏在 8 个盒子中的一个里，你只能问“是不是”。先问“在左边一半吗？”，8 个就剩 4 个，再剩 2 个、1 个。三个问题一定能找到。“3 比特”说的就是这件事：三个问得好的是非题。' },
      },
      {
        title: { en: 'When some boxes are likelier', ja: '{入|はい}りやすい{箱|はこ}があると？', zh: '如果有的盒子更常藏硬币' }, figure: 'boxes',
        body: { en: 'Now 4 boxes, and the coin is in the first one half of the time. Ask about that one first. Often a single question is enough; rarely you need three. The average is 1.75 questions, less than the 2 you need when all four are equally likely. That average is the entropy.', ja: 'こんどは4つの{箱|はこ}。{半分|はんぶん}は、1{番|ばん}の{箱|はこ}に{入|はい}っている。だったら、まずそこをきこう。1{回|かい}ですむことが{多|おお}く、3{回|かい}かかることは{少|すく}ない。{平均|へいきん}は1.75{回|かい}。ぜんぶ{同|おな}じ{確率|かくりつ}なら2{回|かい}。この{平均|へいきん}が「エントロピー」だよ。', zh: '现在有 4 个盒子，硬币有一半时候藏在第一个里。那就先问它。常常一个问题就够，偶尔才要问三个，平均是 1.75 个；而四个盒子机会均等时，要问 2 个。这个平均数，就是“熵”。' },
      },
      {
        title: { en: 'Surprise is the same number', ja: 'おどろきも、おなじ{数|かず}', zh: '惊讶，也是同一个数' },
        body: { en: 'The unlikely boxes take the most questions, and finding the coin there surprises you most. So surprise and number of questions are one idea: halve the chance and you add one bit. A chance of 1 in 2 is 1 bit, 1 in 4 is 2 bits, 1 in 8 is 3 bits.', ja: 'めったに{入|はい}らない{箱|はこ}ほど、たくさん{質問|しつもん}がいるし、{見|み}つかるとびっくりする。だから「おどろき」と「{質問|しつもん}の{数|かず}」は{同|おな}じもの。{確率|かくりつ}が{半分|はんぶん}になると、1ビットふえる。2{分|ぶん}の1なら1ビット、4{分|ぶん}の1なら2ビット、8{分|ぶん}の1なら3ビット。', zh: '越少藏硬币的盒子，要问的问题越多，在那里找到时你也越惊讶。所以“惊讶”和“问题个数”是一回事：机会减半，就多 1 比特。二分之一是 1 比特，四分之一是 2 比特，八分之一是 3 比特。' },
      },
      {
        title: { en: 'What if the answers lie?', ja: '{答|こた}えがうそだったら？', zh: '如果回答会说谎呢？' }, figure: 'liar',
        body: { en: 'A friend who always lies is as good as an honest one: flip every answer. The useless friend is the one who lies half the time at random, because then the answer tells you nothing. Noise destroys information by being unpredictable, not by being wrong.', ja: 'いつもうそをつく{友|とも}だちは、{正直|しょうじき}な{友|とも}だちと{同|おな}じくらい{役|やく}に{立|た}つ。{答|こた}えをぜんぶ{逆|ぎゃく}にすればいい。{困|こま}るのは、{半分|はんぶん}だけでたらめにうそをつく{友|とも}だち。{答|こた}えをきいても、なにもわからない。{情報|じょうほう}をこわすのは「まちがい」ではなく「でたらめ」なんだ。', zh: '永远说谎的朋友和诚实的朋友一样有用：把每个回答反过来就行。真正没用的，是一半时候随机说谎的朋友，听了等于没听。噪声毁掉信息，靠的不是“错”，而是“说不准”。' },
      },
      {
        title: { en: 'The formula, and its limit', ja: '{式|しき}と、その{限界|げんかい}', zh: '公式，以及它管不到的事' }, tex: String.raw`H=\sum_x p(x)\,\log_2\frac{1}{p(x)}`,
        body: { en: 'Read it aloud: “for every possible outcome, take its chance, times the questions it needs, and add them up.” Notice what is missing. Nothing asks what the coin is worth or why you want it. Bits measure how much is settled, not whether it matters.', ja: 'こう{読|よ}もう。「おこりうること{全部|ぜんぶ}について、{確率|かくりつ}×{必要|ひつよう}な{質問|しつもん}の{数|かず}を{足|た}す」。{足|た}りないものがあるね。そのコインの{価値|かち}や、なぜほしいのかは、どこにも{出|で}てこない。ビットがはかるのは「どれだけはっきりしたか」で、「{大事|だいじ}かどうか」ではないんだ。', zh: '把它念出来：“对每种可能，用它的机会乘以它需要的问题数，再全部加起来。”注意少了什么：硬币值多少钱、你为什么想要它，式子里都没有。比特衡量的是弄清了多少，不是这件事重不重要。' },
      },
    ],
  },
  exploration: {
    title: { en: 'Why go back to a place that disappointed you?', ja: 'がっかりしたお{店|みせ}に、また{行|い}くのはなぜ？', zh: '让你失望过的店，为什么还要再去？' },
    steps: [
      {
        title: { en: 'Two restaurants in a new town', ja: '{新|あたら}しい{町|まち}の、ふたつのお{店|みせ}', zh: '刚搬到新城，有两家餐馆' },
        body: { en: 'You try each once. A disappoints, B is good. So you go to B from now on. Sensible? One meal is very little evidence. Good places have bad days.', ja: '1{回|かい}ずつ{行|い}ってみた。Aはがっかり、Bはおいしかった。だから、これからはずっとB。{正|ただ}しいかな？ 1{回|かい}だけでは、まだよくわからない。{良|よ}いお{店|みせ}にも、{調子|ちょうし}の{悪|わる}い{日|ひ}はある。', zh: '你各去了一次。A 让人失望，B 不错，于是以后只去 B。听起来合理？可一顿饭的证据太少了，好店也有状态不好的一天。' },
      },
      {
        title: { en: 'How often does that go wrong?', ja: 'どれくらい{失敗|しっぱい}する？', zh: '这样做，有多大机会看走眼？' }, figure: 'firstVisits',
        body: { en: 'Suppose A is truly better: it pleases you 70% of the time, B only 50%. Each square in the picture is one of 100 newcomers after their first two meals. In 15 of them A failed and B did well. Those 15 never return to A, however long they live there.', ja: 'ほんとうはAのほうが{良|よ}くて、70%{満足|まんぞく}、Bは50%だとしよう。ますは、{新|あたら}しく{来|き}た100{人|にん}。1{回|かい}ずつ{食|た}べたとき、15{人|にん}は「Aがはずれ、Bがあたり」。この15{人|にん}は、{何年|なんねん}{住|す}んでも、もうAには{行|い}かない。', zh: '假设 A 其实更好：70% 的时候让你满意，B 只有 50%。图中每个方格是 100 位新居民中的一位，刚各吃过一次。其中 15 位碰巧“A 失手、B 不错”，于是不管住多少年，都不会再去 A。' },
      },
      {
        title: { en: 'Curiosity is cheap insurance', ja: '{好奇心|こうきしん}は、{安|やす}い{保険|ほけん}', zh: '好奇心是一份便宜的保险' }, figure: 'costs',
        body: { en: 'Being stuck at B costs 20 good meals in every 100. Picking at random one time in ten, once you know A is best, costs about 1 in every 100. A small, steady price protects you from a large, permanent loss.', ja: 'ずっとBのままだと、100{回|かい}のうち20{回|かい}ぶん{損|そん}をする。Aが{良|よ}いとわかったあとで、10{回|かい}に1{回|かい}だけ{気|き}まぐれに{選|えら}んでも、{損|そん}は100{回|かい}に{約|やく}1{回|かい}ぶん。{小|ちい}さな{代金|だいきん}で、{大|おお}きな{損|そん}をふせげるんだ。', zh: '困在 B，每 100 顿要少吃 20 顿满意的饭。而知道 A 更好之后，仍然每十次随便挑一次，每 100 顿大约只损失 1 顿。用一点点固定的代价，避免一个长久的大损失。' },
      },
      {
        title: { en: 'It depends how long you stay', ja: 'どれだけ{長|なが}くいるかで{変|か}わる', zh: '还要看你待多久' },
        body: { en: 'On your last evening in town, go to the place you like: there is no time to use a discovery. On your first evening, try something new. And if cooks come and go, even old knowledge needs checking. No single rule is best for everyone.', ja: '{町|まち}での{最後|さいご}の{夜|よる}なら、{好|す}きなお{店|みせ}へ。{新|あたら}しい{発見|はっけん}を{使|つか}う{時間|じかん}がないからね。{最初|さいしょ}の{夜|よる}なら、{新|あたら}しいお{店|みせ}へ。{料理人|りょうりにん}が{変|か}わるなら、{昔|むかし}の{知識|ちしき}もたしかめ{直|なお}そう。だれにでも{一番|いちばん}のやり{方|かた}は、ないんだ。', zh: '在城里的最后一晚，就去你喜欢的那家，新发现已经来不及用了。第一晚，则不妨试试新店。如果厨师会换，旧经验也得时常重新检验。没有一条规则对所有人都最好。' },
      },
      {
        title: { en: 'Smarter than a coin toss', ja: 'でたらめより、かしこく', zh: '比随便试更聪明的办法' }, tex: String.raw`\text{regret}=\sum_t\left(\text{best}-\text{chosen}_t\right)`,
        body: { en: 'Blind tries waste visits on places you already know are bad. UCB and Thompson Sampling try what they are unsure about, and stop as they become sure. Regret adds up what you missed: at each choice, the best average minus the average of what you chose. A strategy that learns makes this sum grow more and more slowly.', ja: 'でたらめに{試|ため}すと、{悪|わる}いとわかっているお{店|みせ}にも{行|い}ってしまう。UCBとトンプソンは、まだよくわからないものを{試|ため}して、わかってきたらやめる。{式|しき}の「{後悔|こうかい}」は、{選|えら}ぶたびに「いちばん{良|よ}い{平均|へいきん}−{選|えら}んだものの{平均|へいきん}」を{足|た}したもの。{学|まな}ぶ{方法|ほうほう}ほど、だんだんふえなくなる。', zh: '盲目地试，会把机会浪费在明知不好的店上。UCB 和汤普森采样专挑自己还拿不准的去试，越有把握就试得越少。式子里的“遗憾”把错过的加起来：每次选择，用最好的平均值减去所选的平均值。会学习的策略，这个总数会越长越慢。' },
      },
    ],
  },
};
