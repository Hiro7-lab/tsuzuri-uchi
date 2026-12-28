// 実行: node --test tests/core.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../app/core.js');
const W = require('../app/words.js');

const en = (s) => W.en.find((w) => w.spelling === s);
const de = (s) => W.de.find((w) => w.spelling === s);
const kind = (w, t, l) => C.judge(w, t, l).kind;

test('標準単語帳: 5テーマ×20語、IDとお題が重複しない', () => {
  for (const lang of ['en', 'de']) {
    assert.equal(W[lang].length, 100);
    for (const t of Object.keys(W.THEMES)) assert.equal(W[lang].filter((w) => w.theme === t).length, 20);
    assert.equal(new Set(W[lang].map((w) => w.id)).size, 100);
    assert.equal(new Set(W[lang].map((w) => w.prompt + w.note)).size, 100);
    assert.equal(new Set(W[lang].map((w) => w.spelling)).size, 100);
    for (const w of W[lang]) {
      assert.ok(w.pos, w.id);
      assert.equal(kind(w, w.spelling, lang), 'correct');
      for (const a of [w.spelling, ...w.alts.map(C.bare)]) assert.match(a, /^[\p{L}]+$/u);
    }
  }
  for (const w of W.de) assert.equal(!!w.article, /^\p{Lu}/u.test(w.spelling), w.id);
});

test('判定: 英語', () => {
  for (const t of ['gray', 'grey', 'GREY', ' gray ']) assert.equal(kind(en('gray'), t, 'en'), 'correct');
  assert.equal(kind(en('apple'), 'Apple', 'en'), 'correct');
  assert.equal(kind(en('apple'), 'aple', 'en'), 'wrong');
  assert.equal(kind(en('apple'), '  ', 'en'), 'empty');
  assert.equal(kind(en('apple'), 'あっpぇ', 'en'), 'ime');
  assert.equal(kind(en('apple'), 'ａｐｐｌｅ', 'en'), 'ime');
});

test('判定: ドイツ語', () => {
  assert.equal(kind(de('Apfel'), 'Apfel', 'de'), 'correct');
  assert.equal(kind(de('Apfel'), 'apfel', 'de'), 'wrong');
  assert.equal(kind(de('Straße'), 'Strasse', 'de'), 'wrong');
  assert.equal(kind(de('Frühstück'), 'Fru\u0308hstu\u0308ck', 'de'), 'correct');
  assert.equal(kind(de('Frühling'), 'Frühjahr', 'de'), 'correct');
});

test('違いの表示とつまずきの分類', () => {
  const miss = (c, a, l) => C.markDiff(c, a, l).filter((x) => !x.ok).map((x) => x.ch).join('');
  assert.equal(miss('Straße', 'Strasse', 'de'), 'ß');
  assert.equal(miss('Apfel', 'apfel', 'de'), 'A');
  assert.equal(miss('apple', 'aple', 'en').length, 1);
  assert.equal(C.markDiff('Straße', 'x', 'de').map((x) => x.ch).join(''), 'Straße');
  assert.equal(C.missType('Straße', 'Strasse'), 'special');
  assert.equal(C.missType('Tür', 'Tuer'), 'special');
  assert.equal(C.missType('Tür', 'tur'), 'special');
  assert.equal(C.missType('Apfel', 'apfel'), 'case');
  assert.equal(C.missType('Apfel', 'Birne'), null);
});

const round = (lang = 'en') => { const r = new C.Round({ words: W[lang], lang }); r.start(0); return r; };
const ok = (r, now) => r.submit(r.current.word.spelling, now);

test('採点: 10点、3問で+1秒、続く4問で+2秒、続く5問で+3秒を繰り返す', () => {
  const r = round();
  for (let i = 1; i <= 15; i++) {
    const res = ok(r, i);
    assert.equal(res.bonus, { 3: 1000, 7: 2000, 12: 3000, 15: 1000 }[i] || 0, `${i}問目`);
  }
  assert.equal(r.score, 150);
  assert.equal(r.roundEnd, 67000);
});

test('誤答すると追加秒数は+1秒からやり直し', () => {
  const r = round();
  for (let i = 1; i <= 4; i++) ok(r, i);
  r.submit('zzz', 5); ok(r, 6);
  assert.deepEqual([7, 8, 9].map((t) => ok(r, t).bonus), [0, 0, 1000]);
  assert.equal(r.roundEnd, 62000);
});

test('採点: 誤答後の再回答は加点するが連続に数えない', () => {
  const r = round();
  ok(r, 1); ok(r, 2);
  assert.equal(r.submit('zzz', 3).kind, 'wrong');
  assert.equal(r.streak, 0);
  assert.equal(ok(r, 4).kind, 'correct');
  assert.equal(r.score, 30);
  assert.equal(r.streak, 0);
  const s = C.summarize(r.items.slice(0, 3));
  assert.deepEqual([s.correct, s.retry, s.presented], [2, 1, 3]);
  assert.equal(r.items[2].first, 'zzz');
});

test('空の送信・日本語入力は回答に数えない', () => {
  const r = round();
  r.submit('', 1); r.submit('あ', 2);
  assert.equal(r.current.first, null);
});

test('時間: 1問の上限は両言語5秒、正答表示の間は全体の時計が止まる', () => {
  for (const [lang, ms] of [['en', 5000], ['de', 5000]]) {
    const r = round(lang);
    assert.equal(r.tick(ms - 1), 'question');
    assert.equal(r.tick(ms), 'reveal');
    assert.equal(r.items[0].outcome, 'unanswered');
    assert.equal(r.remaining(ms + 700).round, 60000 - ms);
    assert.equal(r.tick(ms + 1500), 'question');
    assert.equal(r.items.length, 2);
    assert.equal(r.remaining(ms + 1500).round, 60000 - ms);
  }
});

test('回答と時間切れが重なっても得点は1度だけ', () => {
  const r = round();
  const w = r.current.word.spelling;
  assert.equal(r.submit(w, 5000).kind, 'ignored');
  assert.equal(r.submit(w, 5001).kind, 'ignored');
  assert.equal(r.score, 0);

  const q = round();
  const w2 = q.current.word.spelling;
  q.submit(w2, 4999);
  q.submit(w2, 4999); // 二度押し。次の問題への誤答にはなるが加点はされない
  q.tick(5000);
  assert.equal(q.score, 10);
});

test('全体の時間切れで終了し、以後は変化しない', () => {
  const r = round();
  let t = 0;
  while (r.phase !== 'done') r.tick(t += 100);
  const n = r.items.length;
  assert.equal(r.submit('apple', t + 1).kind, 'ignored');
  assert.equal(r.tick(t + 9999), 'done');
  assert.equal(r.items.length, n);
  assert.ok(r.items.every((i) => i.outcome));
});

test('出題順: 最初は易しい語、語数が少なくても一巡後に続く', () => {
  for (let i = 0; i < 50; i++) {
    for (const lang of ['en', 'de']) {
      const o = C.buildOrder(W[lang], lang);
      assert.equal(new Set(o).size, 100);
      assert.ok(o.slice(0, 3).every((w) => C.level(w, lang) === 1));
    }
    for (const t of Object.keys(W.THEMES)) {
      const f = C.firstPractice(W.de.filter((w) => w.theme === t), 'de');
      assert.equal(f.length, 3);
      assert.ok(!C.SPECIAL.test(f[0].spelling + f[1].spelling) && C.SPECIAL.test(f[2].spelling));
    }
    const r = new C.Round({ words: W.en.slice(0, 2), lang: 'en' });
    r.start(0);
    for (let k = 1; k < 9; k++) ok(r, k);
    r.items.slice(1).forEach((it, k) => assert.notEqual(it.word, r.items[k].word));
  }
  const one = new C.Round({ words: [en('apple')], lang: 'en' });
  one.start(0); ok(one, 1); ok(one, 2);
  assert.equal(one.score, 20);
});

test('取り込み: 見出し行・空欄・重複・冠詞・別解', () => {
  const rows = C.importRows('日本語のお題\t打つ綴り\r\n灰色\tgray/grey\r\n灰色\tgray\r\n\tapple\r\n借りる\t\r\n氷\tice cream\r\n', 'en');
  assert.equal(rows.length, 5);
  assert.deepEqual([rows[0].spelling, rows[0].alts], ['gray', ['grey']]);
  assert.equal(rows[1].include, false);
  const c = C.checkRows(rows, 'en');
  assert.deepEqual(c.map((x) => x.errors.length), [0, 0, 1, 1, 1]);
  assert.match(c[1].warnings[0], /重複/);

  const d = C.importRows('りんご\tder Apfel\n通り\tStraße', 'de');
  assert.deepEqual([d[0].spelling, d[0].article], ['Apfel', 'der']);
  const words = C.rowsToWords(d, 'x', 'de');
  assert.equal(kind(words[0], 'Apfel', 'de'), 'correct');
  assert.match(C.checkRows(C.importRows('借りる\tborrow\n借りる\trent', 'en'), 'en')[1].warnings[0], /同じお題/);
  assert.deepEqual(C.parseTable('"a\n""b"""\tc'), [['a "b"', 'c']]);
});

test('ファイル取り込み: 文字コードと区切り文字', () => {
  const sjis = Uint8Array.from([0x8a, 0x44, 0x90, 0x46, 0x2c, 0x67, 0x72, 0x61, 0x79]); // 灰色,gray
  assert.deepEqual(C.decodeText(sjis), { text: '灰色,gray', sjis: true });
  assert.deepEqual(C.decodeText(Buffer.from('\ufeff通り,Straße')), { text: '通り,Straße', sjis: false });
  assert.equal(C.decodeText(Buffer.from('\ufeff通り\tStraße', 'utf16le')).text, '通り\tStraße');
  assert.deepEqual(C.parseDelimited('灰色,"gray,grey"\n犬,dog'), [['灰色', 'gray,grey'], ['犬', 'dog']]);
  assert.deepEqual(C.parseDelimited('犬;Hund\n家;Haus'), [['犬', 'Hund'], ['家', 'Haus']]);
});

test('ファイル取り込み: 列の選択', () => {
  const pick = (s) => { const r = C.pickColumns(C.parseDelimited(s)); return r && [r.prompt, r.spelling, r.rows]; };
  assert.deepEqual(pick('犬,dog\n猫,cat'), [0, 1, [['犬', 'dog'], ['猫', 'cat']]]);
  assert.deepEqual(pick('No,単語,品詞,意味\n1,dog,名詞,犬\n2,run,動詞,走る'), [3, 1, [['犬', 'dog'], ['走る', 'run']]]);
  assert.deepEqual(pick('1,dog,名詞,犬\n2,cat,名詞,猫\n3,run,動詞,走る\n4,sun,名詞,太陽'),
    [3, 1, [['犬', 'dog'], ['猫', 'cat'], ['走る', 'run'], ['太陽', 'sun']]]);
  assert.deepEqual(pick('der,Hund,犬\ndas,Haus,家\n,laufen,走る')[2], [['犬', 'der Hund'], ['家', 'das Haus'], ['走る', 'laufen']]);
  assert.deepEqual(pick('英語,English\n犬,dog')[2].length, 2);
  assert.equal(pick('dog\ncat'), null);
  assert.deepEqual(C.parseTable(C.toTsv([['"a" b', 'c']])), [['"a" b', 'c']]);
});

test('取り込み: 3000行でも確認に時間がかからない', () => {
  const rows = C.importRows(Array.from({ length: 3000 }, (_, i) => `語${i}\t${[...String(i)].map((d) => 'abcdefghij'[d]).join('')}`).join('\n'), 'en');
  const t = performance.now();
  assert.ok(C.checkRows(rows, 'en').every((c) => !c.errors.length && !c.warnings.length));
  assert.ok(performance.now() - t < 1000);
});

test('練習: 打ち間違いは目盛りを1つ戻し、追加の回数が減る', () => {
  const s = new C.PracticeStreak(), hits = (n) => Array.from({ length: n }, () => s.hit());
  assert.deepEqual(hits(3), [0, 0, 1000]);
  s.miss(); assert.equal(s.count, 2);
  assert.deepEqual(hits(5), [0, 0, 0, 0, 2000]); // 埋め直した3つ目では追加しない
  s.miss(); s.miss();
  assert.deepEqual(hits(7), [0, 0, 0, 0, 0, 0, 3000]);
  s.reset();
  assert.deepEqual(hits(3), [0, 0, 1000]);
  for (let i = 0; i < 9; i++) s.miss();
  assert.equal(s.count, 0);
});

test('練習: 打ちかけの判定', () => {
  assert.ok(C.onTrack(en('gray'), 'GRE', 'en') && C.onTrack(en('gray'), 'gra', 'en'));
  assert.ok(!C.onTrack(en('gray'), 'gro', 'en') && !C.onTrack(en('gray'), 'grayy', 'en'));
  assert.ok(C.onTrack(de('Straße'), 'Stra', 'de') && !C.onTrack(de('Straße'), 'stra', 'de') && !C.onTrack(de('Straße'), 'Stras', 'de'));
});

test('打ち間違えた文字だけを消す', () => {
  const f = (w, a, b, l = 'en') => { const r = C.dropSlip(w, a, b, l); return [r.text, r.removed]; };
  assert.deepEqual(f(en('gray'), 'gr', 'grx'), ['gr', 'x']);
  assert.deepEqual(f(en('gray'), 'gr', 'gre'), ['gre', '']);
  assert.deepEqual(f(en('gray'), 'gray', 'grayy'), ['gray', 'y']);
  assert.deepEqual(f(en('apple'), 'app', 'axpp'), ['app', 'x']);
  assert.deepEqual(f(en('apple'), 'apple', 'aple'), ['aple', '']); // 自分で消した
  assert.deepEqual(f(en('apple'), 'aple', 'aplex'), ['ap', 'lex']);
  assert.deepEqual(f(en('apple'), '', 'あ'), ['あ', '']);
  assert.deepEqual(f(de('Apfel'), '', 'a', 'de'), ['', 'a']);
  assert.deepEqual(f(de('Straße'), 'Stra', 'Straß', 'de'), ['Straß', '']);
});

test('練習の得点: 字数で1〜3点、答えられた語だけ数える', () => {
  const it = (spelling, outcome) => ({ word: { spelling }, outcome });
  const r = C.practiceScore([it('apple', 'correct'), it('orange', 'retry'), it('Straßen', 'correct'), it('umbrella', 'correct'), it('strawberry', 'wrong'), it('onion', 'unanswered')]);
  assert.equal(r.total, 1 + 2 + 2 + 3);
  assert.deepEqual(r.steps.map((s) => s.n), [1, 2, 1]);
});
