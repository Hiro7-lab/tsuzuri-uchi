// 判定・採点・時間・取り込みの処理。画面には触れない（tests/ から単体で確認できる）。
(function (root) {
  'use strict';

  // 試遊で調整する値はここだけ。
  const CONFIG = {
    roundMs: 60000,
    practiceMs: [60000, 180000], // 練習で選べる長さ
    questionMs: { en: 5000, de: 5000 }, // チャレンジの1語の締切
    practiceQuestionMs: 5000, // 練習の1語の締切
    points: 10, // チャレンジの1語の得点
    practicePoints: [{ max: 5, pt: 1 }, { max: 7, pt: 2 }, { max: Infinity, pt: 3 }], // 練習の得点。綴りの字数で決める
    // 連続正解の段。need 問続くと ms を加算して次の段へ進み、最後まで行ったら最初に戻る
    bonusSteps: [{ need: 3, ms: 1000 }, { need: 4, ms: 2000 }, { need: 5, ms: 3000 }],
    revealMs: 1500, // 時間切れの正答表示。この間は全体の時計も止める
  };

  const ARTICLE = /^(der|die|das)\s+/;
  const SPECIAL = /[äöüßÄÖÜ]/;

  const clean = (s) => String(s == null ? '' : s).normalize('NFC').replace(/[’‘]/g, "'").trim();
  const bare = (s) => clean(s).replace(ARTICLE, '');
  const key = (s, lang) => (lang === 'en' ? clean(s).toLowerCase() : clean(s));

  function accepted(word) {
    return [word.spelling, ...(word.alts || []).map(bare)];
  }

  // empty / ime は送信として数えない。
  function judge(word, text, lang) {
    const t = clean(text);
    if (!t) return { kind: 'empty' };
    if (/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/.test(t)) return { kind: 'ime' };
    const hit = accepted(word).find((a) => key(a, lang) === key(t, lang));
    return hit ? { kind: 'correct', matched: hit } : { kind: 'wrong' };
  }

  // 正答のうち、回答と合っていない文字に印を付ける（最長共通部分列）。
  function markDiff(correct, answer, lang) {
    const c = [...clean(correct)];
    const a = [...clean(answer)];
    const same = (x, y) => key(x, lang) === key(y, lang);
    const t = Array.from({ length: c.length + 1 }, () => new Array(a.length + 1).fill(0));
    for (let i = c.length - 1; i >= 0; i--)
      for (let j = a.length - 1; j >= 0; j--)
        t[i][j] = same(c[i], a[j]) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < c.length) {
      if (j < a.length && same(c[i], a[j])) { out.push({ ch: c[i], ok: true }); i++; j++; }
      else if (j < a.length && t[i][j + 1] > t[i + 1][j]) j++;
      else { out.push({ ch: c[i], ok: false }); i++; }
    }
    return out;
  }

  // 独語のつまずき方: 特殊文字を ss / ae / a などで代用したか、大文字小文字だけの違いか。
  function missType(spelling, answer) {
    const s = clean(spelling), a = clean(answer);
    if (!a || s === a) return null;
    if (s.toLowerCase() === a.toLowerCase()) return 'case';
    if (!SPECIAL.test(s)) return null;
    const long = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }, short = { ä: 'a', ö: 'o', ü: 'u', ß: 's' };
    const fold = (x, m) => x.toLowerCase().replace(/[äöüß]/g, (c) => m[c]);
    const hit = [long, short].some((m) => fold(s, m) === fold(a, m)) ||
      fold(s, { ...short, ß: 'ss' }) === fold(a, { ...short, ß: 'ss' });
    return hit ? 'special' : null;
  }

  // 連続正解がこの数になったときに加算する時間
  function streakBonus(streak, cfg) {
    const { bonusSteps } = cfg || CONFIG;
    if (!streak) return 0;
    const cycle = bonusSteps.reduce((a, b) => a + b.need, 0);
    let at = (streak - 1) % cycle + 1;
    for (const { need, ms } of bonusSteps) {
      if (at <= need) return at === need ? ms : 0;
      at -= need;
    }
    return 0;
  }

  // 練習の連続正解。打ち間違いは1つ戻すだけにする。
  // 戻った分を埋め直しても、受け取り済みの段では追加しない（わざと間違えて得をしないように）。
  class PracticeStreak {
    constructor(cfg) { this.cfg = cfg; this.reset(); }
    reset() { this.count = this.peak = 0; }
    miss() { if (this.count <= 1) this.reset(); else this.count--; }
    hit() {
      if (++this.count <= this.peak) return 0;
      this.peak = this.count;
      return streakBonus(this.count, this.cfg);
    }
  }

  // 打ちかけの文字が、綴りか別解の途中まで合っているか
  function onTrack(word, text, lang) {
    const t = key(text, lang);
    return accepted(word).some((a) => key(a, lang).startsWith(t));
  }

  // 打ち間違えた文字だけを取り除く。prev は直前の入力。
  // 文字を消した結果ずれただけの場合や、日本語入力のときは何もしない。
  function dropSlip(word, prev, text, lang) {
    const keep = { text, removed: '' };
    if (text.length <= prev.length || judge(word, text, lang).kind === 'ime' || onTrack(word, text, lang)) return keep;
    if (onTrack(word, prev, lang)) {
      let i = 0;
      while (i < prev.length && prev[i] === text[i]) i++;
      return { text: prev, removed: text.slice(i, i + text.length - prev.length) };
    }
    let n = text.length;
    while (n && !onTrack(word, text.slice(0, n), lang)) n--;
    return { text: text.slice(0, n), removed: text.slice(n) };
  }

  // 1 = 易しい、2 = 独語の特殊文字／英語の中くらいの長さ、3 = 長い語
  function level(word, lang) {
    const n = [...word.spelling].length;
    if (lang === 'de') return n >= 9 ? 3 : SPECIAL.test(word.spelling) ? 2 : 1;
    return n >= 8 ? 3 : n >= 6 ? 2 : 1;
  }

  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor((rng || Math.random)() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // 易しい語 → 特殊文字を含む語 → 長い語も混ぜる、の順に広げる。
  function buildOrder(words, lang, rng) {
    const g = [[], [], []];
    shuffle(words, rng).forEach((w) => g[level(w, lang) - 1].push(w));
    const head = g[0].splice(0, 3);
    const mid = shuffle([...g[0], ...g[1]], rng);
    const middle = mid.splice(0, 5);
    return [...head, ...middle, ...shuffle([...mid, ...g[2]], rng)];
  }

  // 初回練習の3語。独語は3語目で特殊文字の入力を試す。
  function firstPractice(words, lang, rng) {
    const easy = shuffle(words, rng).sort((a, b) =>
      level(a, lang) - level(b, lang) || a.spelling.length - b.spelling.length);
    if (lang !== 'de') return easy.slice(0, 3);
    const special = easy.filter((w) => SPECIAL.test(w.spelling))
      .sort((a, b) => a.spelling.length - b.spelling.length)[0];
    if (!special) return easy.slice(0, 3);
    return [...easy.filter((w) => w !== special).slice(0, 2), special];
  }

  // チャレンジ1回分。時刻は外から渡す。1問は必ず1度だけ確定する。
  class Round {
    constructor({ words, lang, rng, config }) {
      this.cfg = config || CONFIG;
      this.words = words;
      this.lang = lang;
      this.rng = rng;
      this.queue = buildOrder(words, lang, rng);
      this.items = [];
      this.score = 0;
      this.streak = 0;
      this.bonus = 0;
      this.phase = 'ready';
    }
    get current() { return this.items[this.items.length - 1]; }

    start(now) {
      this.roundEnd = now + this.cfg.roundMs;
      this.next(now);
    }
    next(now) {
      if (!this.queue.length) {
        this.queue = shuffle(this.words, this.rng);
        // 一巡した直後に同じ語を続けない
        if (this.queue.length > 1 && this.queue[0] === this.current.word) this.queue.push(this.queue.shift());
      }
      this.items.push({ word: this.queue.shift(), first: null, outcome: null });
      this.questionEnd = now + this.cfg.questionMs[this.lang];
      this.phase = 'question';
    }
    timeout() {
      const it = this.current;
      it.outcome = it.first === null ? 'unanswered' : 'wrong';
      this.streak = 0;
    }
    tick(now) {
      if (this.phase === 'question') {
        if (now >= this.roundEnd) { this.timeout(); this.phase = 'done'; }
        else if (now >= this.questionEnd) {
          this.timeout();
          this.phase = 'reveal';
          this.revealEnd = now + this.cfg.revealMs;
          this.roundEnd += this.cfg.revealMs;
        }
      } else if (this.phase === 'reveal' && now >= this.revealEnd) {
        this.next(now);
      }
      return this.phase;
    }
    submit(text, now) {
      this.tick(now); // 締切と同時なら時間切れを優先する
      if (this.phase !== 'question') return { kind: 'ignored' };
      const it = this.current;
      const r = judge(it.word, text, this.lang);
      if (r.kind === 'empty' || r.kind === 'ime') return r;
      const isFirst = it.first === null;
      if (isFirst) it.first = clean(text);
      if (r.kind === 'wrong') { this.streak = 0; return r; }

      it.outcome = isFirst ? 'correct' : 'retry';
      it.matched = r.matched;
      this.score += this.cfg.points;
      let bonus = 0;
      if (isFirst) {
        this.streak++;
        bonus = streakBonus(this.streak, this.cfg);
        this.bonus += bonus;
        this.roundEnd += bonus;
      }
      const word = it.word;
      this.next(now);
      return { ...r, word, bonus };
    }
    remaining(now) {
      const at = this.phase === 'reveal' ? this.revealEnd : now;
      const round = this.phase === 'ready' ? this.cfg.roundMs : Math.max(0, this.roundEnd - at);
      const question = this.phase === 'question' ? Math.max(0, Math.min(this.questionEnd - now, round)) : 0;
      return { round, question };
    }
  }

  function summarize(items) {
    const n = (o) => items.filter((i) => i.outcome === o).length;
    const presented = items.length, correct = n('correct');
    return {
      presented, correct, retry: n('retry'), wrong: n('wrong'), unanswered: n('unanswered'),
      rate: presented ? correct / presented : 0,
    };
  }

  // 練習の得点。答えられた語（打ち直しての正解も含む）を字数の段ごとに数える
  function practiceScore(items, cfg) {
    const steps = (cfg || CONFIG).practicePoints.map((s) => ({ ...s, n: 0 }));
    items.filter((i) => i.outcome === 'correct' || i.outcome === 'retry')
      .forEach((i) => { steps.find((s) => [...i.word.spelling].length <= s.max).n++; });
    return { total: steps.reduce((a, s) => a + s.pt * s.n, 0), steps };
  }

  // ---- 取り込み ----

  // Excel / Google スプレッドシートの貼り付け（タブ区切り、"..." 囲みあり）
  function parseTable(text, sep = '\t') {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = String(text).replace(/\r\n?/g, '\n');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell === '') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell);
    rows.push(row);
    return rows.map((r) => r.map((c) => c.replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean));
  }

  // CSV などの文字コード。日本語版 Excel の「CSV」は Shift_JIS、「Unicode テキスト」は UTF-16 になる。
  function decodeText(bytes) {
    const as = (enc, fatal) => new TextDecoder(enc, { fatal }).decode(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: as('utf-16le'), sjis: false };
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: as('utf-16be'), sjis: false };
    try { return { text: as('utf-8', true), sjis: false }; }
    catch (e) { return { text: as('shift_jis'), sjis: true }; }
  }

  // 区切り文字は、2列以上に分かれる行が最も多いものを採る。
  function parseDelimited(text) {
    const wide = (rows) => rows.filter((r) => r.length > 1).length;
    return ['\t', ',', ';'].map((sep) => parseTable(text, sep)).reduce((a, b) => (wide(b) > wide(a) ? b : a));
  }

  const HEAD_PROMPT = /^(日本語|日本語のお題|お題|意味|和訳|訳|日本語訳|japanese|meaning)$/i;
  const HEAD_SPELL = /^(綴り|つづり|打つ綴り|スペル|単語|英単語|独単語|英語|独語|ドイツ語|word|spelling|english|german|deutsch|wort)$/i;

  // 表から「お題」と「綴り」の列を選ぶ。見出しがあれば見出し、なければ中身で決める。
  function pickColumns(table) {
    const width = Math.max(0, ...table.map((r) => r.length));
    if (width < 2) return null;
    const cols = Array.from({ length: width }, (_, i) => i);
    const isArt = (s) => /^(der|die|das)$/.test(s || '');
    const headAt = (re) => (table[0] || []).findIndex((c) => re.test(c));
    let prompt = headAt(HEAD_PROMPT), spelling = headAt(HEAD_SPELL), body = table;
    if (prompt >= 0 && spelling >= 0) body = table.slice(1);
    else {
      // 品詞のように同じ値が並ぶ列を避けるため、異なる値の数で比べる
      const pick = (ok, not) => {
        const n = cols.map((c) => (c === not ? 0 : new Set(table.map((r) => r[c] || '').filter(ok)).size));
        const max = Math.max(...n);
        return max ? n.findIndex((x) => x >= max * 0.6) : -1;
      };
      prompt = pick((s) => /[\u3040-\u30ff\u3400-\u9fff]/.test(s), -1);
      spelling = pick((s) => !isArt(s) && oneWord(bare(splitAlts(s)[0])), prompt);
      if (prompt < 0 || spelling < 0) { prompt = 0; spelling = 1; }
    }
    const article = cols.find((c) => c !== prompt && c !== spelling && body.filter((r) => isArt(r[c])).length > body.length / 2);
    const rows = body.map((r) => {
      const s = r[spelling] || '';
      return [r[prompt] || '', article !== undefined && isArt(r[article]) && s && !ARTICLE.test(s) ? `${r[article]} ${s}` : s];
    }).filter((r) => r[0] || r[1]);
    return { prompt, spelling, rows };
  }

  // 貼り付け欄に入れる形（parseTable で元に戻る）
  const toTsv = (rows) => rows.map((r) => r.map((c) => (c.startsWith('"') ? `"${c.replace(/"/g, '""')}"` : c)).join('\t')).join('\n');

  const splitAlts = (s) => String(s || '').split(/[,、，/／;；]/).map(clean).filter(Boolean);

  function toRow(prompt, rawSpelling, lang) {
    const [first = '', ...alts] = splitAlts(rawSpelling);
    const m = lang === 'de' && first.match(ARTICLE);
    return {
      include: true, prompt: clean(prompt), spelling: m ? bare(first) : first,
      note: '', alts, article: m ? m[1] : '',
    };
  }

  function importRows(text, lang) {
    const table = parseTable(text);
    if (table.length && /^(日本語|日本語のお題|お題|意味|和訳)$/.test(table[0][0])) table.shift();
    const rows = table.map((r) => toRow(r[0], r[1], lang));
    checkRows(rows, lang).forEach((c, i) => { if (c.duplicate) rows[i].include = false; });
    return rows;
  }

  const oneWord = (s) => /^\p{L}[\p{L}'-]*$/u.test(s) && /^[\p{Script=Latin}'-]+$/u.test(s);

  // 行ごとの指摘。errors は直すか外すまで保存できない。
  function checkRows(rows, lang) {
    // 行数が多くても遅くならないよう、同じお題・同じ綴りの行を先にまとめておく
    const byP = new Map(), byS = new Map();
    const add = (m, k, i) => { if (m.has(k)) m.get(k).push(i); else m.set(k, [i]); };
    const keys = rows.map((r) => ({ p: JSON.stringify([clean(r.prompt), clean(r.note)]), s: key(r.spelling, lang) }));
    rows.forEach((r, i) => { if (r.include) { add(byP, keys[i].p, i); add(byS, keys[i].s, i); } });
    return rows.map((r, i) => {
      const errors = [], warnings = [];
      let duplicate = false;
      if (!clean(r.prompt)) errors.push('お題が空です');
      if (!clean(r.spelling)) errors.push('綴りが空です');
      else if (/\s/.test(clean(r.spelling))) errors.push('スペースを含まない1語にしてください');
      else if (!oneWord(clean(r.spelling))) errors.push('アルファベットの綴りにしてください');
      const badAlt = (r.alts || []).find((a) => !oneWord(bare(a)));
      if (badAlt) errors.push(`別解「${badAlt}」は1語にしてください`);
      if (lang === 'de' && r.article && /^\p{Ll}/u.test(clean(r.spelling))) warnings.push('名詞は大文字で始めます');

      const near = clean(r.prompt) && clean(r.spelling) ? new Set([...(byP.get(keys[i].p) || []), ...(byS.get(keys[i].s) || [])]) : [];
      [...near].sort((a, b) => a - b).forEach((j) => {
        if (j === i) return;
        const sameP = keys[j].p === keys[i].p, sameS = keys[j].s === keys[i].s;
        if (sameP && sameS) {
          if (j < i) { duplicate = true; warnings.push(`${j + 1}行目と重複しています`); }
        } else if (sameP) warnings.push(`${j + 1}行目と同じお題です。語義を足すか、別解にまとめてください`);
        else if (sameS) warnings.push(`${j + 1}行目と同じ綴りです`);
      });
      return { errors, warnings, duplicate };
    });
  }

  function rowsToWords(rows, deckId, lang) {
    return rows.filter((r) => r.include).map((r, i) => ({
      id: `${deckId}-${i + 1}`, prompt: clean(r.prompt), note: clean(r.note), pos: '',
      spelling: clean(r.spelling), alts: (r.alts || []).map(clean),
      article: lang === 'de' ? r.article || '' : '',
    }));
  }

  const api = {
    CONFIG, SPECIAL, clean, bare, judge, markDiff, missType, streakBonus, PracticeStreak, onTrack, dropSlip, level, shuffle, buildOrder, firstPractice,
    Round, summarize, practiceScore, parseTable, decodeText, parseDelimited, pickColumns, toTsv, splitAlts, importRows, checkRows, rowsToWords,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
