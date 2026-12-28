// 画面と保存。判定・採点は core.js。
(function () {
  'use strict';
  const C = window.Core, W = window.Words, S = window.Scene;
  const $main = document.getElementById('main');
  const $notice = document.getElementById('notice');
  const LANG = { en: '英語', de: 'ドイツ語' };
  // 数字は単語に使わないので、特殊文字の入力キーに割り当てる
  const KEYS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

  // ---- 保存（このブラウザ内のみ） ----
  const STORE = 'tsuzuri-uchi.v1';
  const data = { decks: [], bests: {}, log: [], sel: null };
  try { Object.assign(data, JSON.parse(localStorage.getItem(STORE) || '{}')); }
  catch (e) { notice('保存した内容を読み込めませんでした。'); }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(data)); return true; }
    catch (e) { notice('このブラウザには保存できません。シークレット表示や空き容量を確認してください。'); return false; }
  }

  // ---- 設定 ----
  const LIMITS = [3, 5, 7, 10, 15, 20].map((x) => x * 1000);
  const FIX = { practice: '使う', off: '使わない' }; // 練習だけの機能;
  const opt = Object.assign({ limit: 5000, practiceLimit: 5000, fix: 'practice' }, data.opt); // limit はチャレンジ用
  for (const k of ['limit', 'practiceLimit']) if (!LIMITS.includes(opt[k])) opt[k] = 5000;
  if (!FIX[opt.fix]) opt.fix = 'practice';
  const applyOpt = () => { C.CONFIG.questionMs = { en: opt.limit, de: opt.limit }; C.CONFIG.practiceQuestionMs = opt.practiceLimit; };
  applyOpt();
  // 条件が違う得点は比べられないので、自己ベストはチャレンジの制限時間ごとに分ける
  const bestKey = (set) => set.key + (opt.limit === 5000 ? '' : `|${opt.limit / 1000}s`);

  function notice(t) { $notice.textContent = t; $notice.hidden = !t; }

  // ---- 部品 ----
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'spellcheck' || k === 'autocorrect') { el.setAttribute(k, v ? 'on' : k === 'spellcheck' ? 'false' : 'off'); continue; }
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
  }
  const btn = (label, onclick, cls) => h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick }, label);

  let leave = null; // 画面を離れるときの後始末
  function show(...kids) {
    if (leave) { leave(); leave = null; }
    $main.replaceChildren(h('div', { class: 'stack' }, ...kids));
    window.scrollTo(0, 0);
    const t = $main.querySelector('h1');
    if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
  }

  const pic = (html, cls) => h('span', { class: cls, innerHTML: html });

  function radios(legend, name, options, value, onpick, icons) {
    return h('fieldset', null, h('legend', null, legend), h('div', { class: icons ? 'opts tiles' : 'opts' }, options.map(([v, label]) =>
      h('label', { class: 'opt' },
        h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onpick(v) }),
        h('span', null, icons && pic(S.icon(v)), label)))));
  }

  // ---- 選択中の出題セット ----
  const sel = Object.assign({ lang: 'en', deck: 'std', theme: 'food' }, data.sel);
  const findDeck = () => data.decks.find((d) => d.id === sel.deck && d.lang === sel.lang);
  function normalizeSel() {
    if (sel.deck !== 'std' && !findDeck()) sel.deck = 'std';
    if (sel.theme !== 'all' && !W.THEMES[sel.theme]) sel.theme = 'food';
    document.body.dataset.lang = sel.lang;
  }
  function currentSet() {
    const deck = sel.deck !== 'std' && findDeck();
    if (deck) return { lang: sel.lang, key: `${sel.lang}|${deck.id}`, name: deck.name, words: deck.words };
    const all = sel.theme === 'all';
    return {
      lang: sel.lang, key: `${sel.lang}|std|${sel.theme}`,
      name: `標準単語帳・${all ? 'すべてのテーマ' : W.THEMES[sel.theme]}`,
      words: all ? W[sel.lang] : W[sel.lang].filter((w) => w.theme === sel.theme),
    };
  }

  // ---- 開始画面 ----
  function home(focusName) {
    normalizeSel();
    const set = currentSet();
    const isNew = !data.log.some((l) => l.lang === sel.lang && l.done);
    const pick = (k) => (v) => { sel[k] = v; normalizeSel(); data.sel = { ...sel }; save(); home(k); };
    const decks = data.decks.filter((d) => d.lang === sel.lang);
    const best = data.bests[bestKey(set)];
    // 初回は打ち方を試す3語（独語は特殊文字を含む）を先頭に置き、残りを続ける
    const order = () => {
      const all = C.buildOrder(set.words, set.lang);
      if (!isNew) return all;
      const head = C.firstPractice(set.words, set.lang);
      return [...head, ...all.filter((w) => !head.includes(w))];
    };

    show(
      h('div', { class: 'scene hero' }, pic(S.back),
        h('div', { class: 'card' }, h('span', { class: 'stamp l1' }, pic(S.icon('all'))),
          h('h1', null, 'つづり打ち'), h('p', null, 'はがきが発送されるまでに、日本語の綴りを打つ。'), pic(S.postmark, 'pm'))),
      h('div', { class: 'pair' }, radios('言語', 'lang', Object.entries(LANG), sel.lang, pick('lang')),
      radios('単語帳', 'deck', [['std', '標準単語帳'], ...decks.map((d) => [d.id, `${d.name}（${d.words.length}語）`])], sel.deck, pick('deck'))),
      sel.deck === 'std' && radios('テーマ', 'theme', [...Object.entries(W.THEMES), ['all', 'すべて']], sel.theme, pick('theme'), true),
      h('div', { class: 'modes' },
        h('section', { class: 'panel' }, h('h2', null, '練習'),
          h('p', null, `見本を見ながら、時間いっぱい打ちます。1語${C.CONFIG.practiceQuestionMs / 1000}秒まで。`),
          h('p', { class: 'sub small' }, isNew
            ? `短い語から始まります。${sel.lang === 'de' ? '3語目で ä・ö・ü・ß の入力も試せます。' : ''}`
            : '短い語から、少しずつ長い語へ進みます。'),
          h('div', { class: 'row' },
            C.CONFIG.practiceMs.map((ms, i) =>
              btn(`練習する（${ms / 1000}秒）`, () => practice(set, order(), ms), isNew && !i ? 'main' : '')))),
        h('section', { class: 'panel' }, h('h2', null, 'チャレンジ'),
          h('p', null, `綴りを思い出して打ちます。${C.CONFIG.roundMs / 1000}秒間、1問${C.CONFIG.questionMs[set.lang] / 1000}秒まで。`),
          h('p', { class: 'sub small' }, best ? `自己ベスト ${best.score}点` : '自己ベストはまだありません'),
          btn('チャレンジする', () => challenge(set, false), isNew ? '' : 'main'))));
    if (focusName) {
      const r = $main.querySelector(`input[name="${focusName}"]:checked`);
      if (r) r.focus({ preventScroll: true });
    }
  }

  // ---- プレイ画面の共通部 ----
  const hintOf = (w) => [w.pos, w.note].filter(Boolean).join('／');
  const withArticle = (w) => (w.article ? `${w.article} ${w.spelling}` : w.spelling);
  const altText = (w) => (w.alts && w.alts.length ? `別解: ${w.alts.join('、')}` : '');

  // 難しさごとの切手（core.js の level と同じ分け方）
  const LEVELS = { en: ['5字まで', '6〜7字', '8字以上'], de: ['基本', '特殊文字', '9字以上'] };

  // はがき。帯の上を左から右の発送口へ動く。
  function postcard(lang) {
    const prompt = h('p', { class: 'prompt', 'aria-live': 'polite' }), hint = h('p', { class: 'hint' });
    const stamp = h('span', { class: 'stamp' }), extra = h('div', { class: 'extra', lang });
    const el = h('div', { class: 'card' }, stamp, hint, prompt, extra);
    const lane = h('div', { class: 'lane' }, el);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    return {
      el, prompt, hint, extra,
      scene: h('div', { class: 'scene' }, pic(S.back), h('div', { class: 'slot' }, h('span', null, '発送口')), lane),
      load(w) {
        prompt.textContent = w.prompt; prompt.classList.toggle('long', w.prompt.length > 16); hint.textContent = hintOf(w);
        stamp.className = 'stamp l' + C.level(w, lang);
        stamp.innerHTML = S.icon(w.theme || 'all');
        extra.replaceChildren(); el.classList.remove('late');
      },
      move(p) { el.style.transform = calm.matches ? '' : `translateX(${(lane.clientWidth - el.offsetWidth) * Math.min(1, Math.max(0, p))}px)`; },
      // 正解したはがきの写しに消印を押して送り出す
      strike(word) {
        if (calm.matches) return;
        const g = el.cloneNode(true);
        g.setAttribute('aria-hidden', 'true');
        g.classList.add('sent');
        g.style.left = `${new DOMMatrix(getComputedStyle(el).transform).m41}px`;
        g.style.transform = '';
        g.querySelector('.prompt').classList.replace('prompt', 'ghost-t');
        g.querySelector('.hint').className = '';
        g.querySelector('.extra').replaceChildren(h('b', null, withArticle(word)));
        g.append(pic(S.postmark, 'pm'));
        g.addEventListener('animationend', (e) => { if (e.target === g) g.remove(); });
        lane.append(g);
      },
    };
  }

  // 連続正解の目盛り。1段（3問・4問・5問）埋まるごとに +1秒、+2秒、+3秒
  function streakMeter() {
    const { bonusSteps } = C.CONFIG;
    const pips = [];
    const el = h('div', { class: 'meter' }, h('span', null, '連続正解'), bonusSteps.map(({ need, ms }) => {
      const own = Array.from({ length: need }, () => h('i'));
      pips.push(...own);
      return h('span', { class: 'pips' }, own, h('b', null, `＋${ms / 1000}秒`));
    }));
    const plus = h('span', { class: 'plus', role: 'status' });
    return {
      el, plus,
      set(streak) {
        const lit = streak ? (streak - 1) % pips.length + 1 : 0;
        pips.forEach((p, i) => { p.className = i < lit ? 'on' : ''; });
      },
      add(ms) {
        if (!ms) return;
        plus.textContent = `＋${ms / 1000}秒`;
        plus.classList.remove('pop'); void plus.offsetWidth; plus.classList.add('pop');
      },
    };
  }

  function answerBox(lang, onsubmit, oninput) {
    const input = h('input', {
      class: 'answer', type: 'text', lang, autocomplete: 'off', autocapitalize: 'off', spellcheck: false,
      autocorrect: false, 'aria-label': `${LANG[lang]}の綴り`,
      // 変換中の文字はまだ確定していないので、確定してから見る
      oninput: (e) => { input.classList.remove('ng'); if (oninput && !e.isComposing) oninput(); },
      oncompositionend: () => { if (oninput) oninput(); },
      onkeydown: (e) => {
        // 変換確定の Enter は isComposing、または keyCode 229 で届く
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) onsubmit(input.value); return; }
        if (e.key === 'Escape') { input.value = ''; input.dispatchEvent(new Event('input')); return; }
        if (lang === 'de' && !e.ctrlKey && !e.altKey && !e.metaKey && /^[1-7]$/.test(e.key)) {
          e.preventDefault(); insert(KEYS[e.key - 1]);
        }
      },
    });
    function insert(ch) {
      if (!input.readOnly) {
        input.setRangeText(ch, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input'));
      }
      input.focus();
    }
    const keys = lang === 'de' && h('div', { class: 'keys', role: 'group', 'aria-label': '特殊文字' }, KEYS.map((ch, i) =>
      h('button', { type: 'button', 'aria-label': `${ch} を入力（${i + 1}キー）`, onmousedown: (e) => e.preventDefault(), onclick: () => insert(ch) },
        ch, h('small', null, `${i + 1}キー`))));
    const wrong = () => { input.classList.remove('ng'); void input.offsetWidth; input.classList.add('ng'); };
    // 打ち間違えた文字だけを消し、消した文字を返す
    let last = '';
    const fix = (word) => {
      const text = input.value, r = C.dropSlip(word, last, text, lang);
      if (r.removed) {
        const at = Math.max(0, input.selectionStart - (text.length - r.text.length));
        input.value = r.text; input.setSelectionRange(at, at); wrong();
      }
      last = r.text;
      return r.removed;
    };
    const clear = () => { input.value = ''; last = ''; };
    return { input, keys, wrong, fix, clear };
  }
  const slipMsg = (ch, lang) => h('p', { class: 'bad-t' }, '「', h('span', { lang }, ch), '」は違うので消しました。');

  const IME_MSG = '日本語入力がオンになっています。「半角/全角」キーでオフにしてください。';
  const keyHelp = (lang) => h('p', { class: 'sub small' },
    'Enter で判定、Esc で消去。', lang === 'de' ? '特殊文字は数字キーかボタンで入ります。名詞は大文字で始め、冠詞は打ちません。' : '');

  // 試遊の指標用の記録
  function openLog(set, mode) {
    const l = { t: new Date().toISOString(), lang: set.lang, set: set.name, mode, done: false };
    data.log.push(l);
    if (data.log.length > 300) data.log.splice(1, data.log.length - 300); // 初回の記録は残す
    save();
    return l;
  }
  function closeLog(l, items) {
    const s = C.summarize(items);
    Object.assign(l, { done: true, presented: s.presented, correct: s.correct, unanswered: s.unanswered });
    l.misses = items.filter((i) => i.outcome !== 'correct').map((i) => ({
      w: i.word.spelling, a: i.first || '', k: i.first ? C.missType(i.word.spelling, i.first) : null,
      sp: C.SPECIAL.test(i.word.spelling),
    }));
    save();
  }

  // ---- 練習 ----
  // ms があれば時間いっぱい出題を続け、なければ words を1度ずつ出す（結果からの打ち直し）。
  function practice(set, words, ms) {
    const log = openLog(set, '練習');
    const fresh = (word) => ({ word, first: null, outcome: null });
    const items = words.map(fresh);
    const meter = ms && streakMeter();
    const streak = new C.PracticeStreak(), limit = C.CONFIG.practiceQuestionMs;
    let n = 0, end = 0, timer = 0, raf = 0; // 時計は最初の1文字で動き出す
    let qEnd = 0, reveal = 0, slipped = false; // 1語の締切、正答表示の終わり、今の入力の打ち間違いを数えたか
    const card = postcard(set.lang);
    const sample = h('p', { class: 'sample', lang: set.lang }), msg = h('div', { class: 'msg', 'aria-live': 'polite' });
    const pos = h('b'), bar = h('i'), qbar = h('i'), qBox = h('div', { class: 'bar qbar' }, qbar);
    const box = answerBox(set.lang, submit, () => { if (ms && !end) start(); watch(); paint(); });

    function start() {
      end = performance.now() + ms; qEnd = performance.now() + limit;
      timer = setInterval(clock, 200); // 画面更新が止まっても締切は進める
      loop();
    }
    function loop() { raf = requestAnimationFrame(loop); clock(); }
    function lose(all) { if (all) streak.reset(); else streak.miss(); if (meter) meter.set(streak.count); }
    // 打ち間違えた瞬間に1度だけ数える。消して合う状態に戻したら、次の間違いをまた数える
    function watch() {
      if (opt.fix !== 'off') {
        const ch = box.fix(items[n].word);
        if (ch) { lose(); msg.replaceChildren(slipMsg(ch, set.lang)); }
        return;
      }
      const t = C.clean(box.input.value);
      const slip = !!t && C.judge(items[n].word, t, set.lang).kind !== 'ime' && !C.onTrack(items[n].word, t, set.lang);
      if (slip && !slipped) lose();
      slipped = slip;
    }
    function late() {
      const it = items[n];
      it.outcome = it.first === null ? 'unanswered' : 'wrong';
      lose(true);
      reveal = performance.now() + C.CONFIG.revealMs; end += C.CONFIG.revealMs;
      box.input.readOnly = true; box.clear(); paint();
      card.el.classList.add('late'); card.move(1);
      msg.replaceChildren(h('p', { class: 'bad-t' }, '時間切れ　正しい綴り ', h('strong', { lang: set.lang }, withArticle(it.word))));
    }
    function clock() {
      const t = performance.now();
      if (reveal && t >= reveal) { reveal = 0; box.input.readOnly = false; msg.replaceChildren(); advance(); return; }
      if (end && !reveal && t >= qEnd && t < end) late();
      const left = end ? Math.max(0, end - (reveal || t)) : ms;
      const q = !end ? limit : reveal ? 0 : Math.max(0, Math.min(qEnd - t, left));
      qbar.style.transform = `scaleX(${q / limit})`;
      qBox.classList.toggle('low', q < limit * 0.4);
      if (!reveal) card.move(end ? 1 - (qEnd - t) / limit : 0);
      pos.textContent = (left / 1000).toFixed(1);
      bar.style.transform = `scaleX(${Math.min(1, left / ms)})`;
      bar.parentNode.classList.toggle('low', left < 10000);
      if (!left) finish();
    }
    function finish() {
      // 時間切れのとき打っていた語は、誤答を送っていた場合だけ結果に含める
      const cur = items[n];
      if (cur && !cur.outcome && cur.first !== null) cur.outcome = 'wrong';
      const done = items.filter((i) => i.outcome);
      closeLog(log, done);
      results(set, '練習', done, null, ms);
    }

    function paint() {
      const typed = [...C.clean(box.input.value)];
      const same = (a, b) => (set.lang === 'en' ? a.toLowerCase() === b.toLowerCase() : a === b);
      const chars = [...items[n].word.spelling];
      sample.replaceChildren(...chars.map((ch, i) =>
        h('span', { class: i >= typed.length ? '' : same(ch, typed[i]) ? 'done' : 'bad' }, ch)));
    }
    function load() {
      const w = items[n].word;
      slipped = false;
      if (end) qEnd = performance.now() + limit;
      card.load(w); card.extra.append(sample, ...(ms ? [qBox] : []));
      if (ms) clock();
      else {
        card.move(0.5);
        pos.textContent = `${n + 1} / ${items.length}`;
        bar.style.transform = `scaleX(${n / items.length})`;
      }
      box.clear(); paint(); box.input.focus();
    }
    function advance() {
      n++;
      if (n >= items.length && ms) {
        const more = C.shuffle(words);
        if (more.length > 1 && more[0] === items[n - 1].word) more.push(more.shift());
        items.push(...more.map(fresh));
      }
      if (n >= items.length) finish(); else load();
    }
    function submit(text) {
      if (reveal) return;
      const it = items[n], r = C.judge(it.word, text, set.lang);
      if (r.kind === 'empty') return;
      if (r.kind === 'ime') { msg.replaceChildren(h('p', { class: 'bad-t' }, IME_MSG)); return; }
      if (it.first === null) it.first = C.clean(text);
      if (r.kind === 'wrong') {
        if (!slipped) lose(); // 打ち足りないまま送った場合
        box.wrong();
        const k = C.missType(it.word.spelling, text);
        msg.replaceChildren(h('p', { class: 'bad-t' }, k === 'case' ? '大文字と小文字が見本と違います。'
          : k === 'special' ? 'ä・ö・ü・ß は、ae や ss では正解になりません。' : '見本と違います。赤い文字を直してください。'));
        return;
      }
      it.outcome = it.first === C.clean(text) ? 'correct' : 'retry';
      if (meter && it.outcome === 'correct') {
        const add = streak.hit();
        end += add; meter.set(streak.count); meter.add(add);
      }
      card.strike(it.word);
      msg.replaceChildren(h('p', { class: 'good' }, '前の語は正解　', h('strong', { lang: set.lang }, withArticle(it.word))),
        altText(it.word) && h('p', { class: 'sub small' }, altText(it.word)));
      advance();
    }
    show(
      h('div', { class: 'stage' },
        h('div', { class: 'hud' }, h('div', { class: 'status' }, ms
          ? [h('span', null, '残り ', pos, ' 秒', meter.plus), meter.el]
          : [h('span', null, '選んだ語の打ち直し'), pos]), h('div', { class: 'bar' }, bar)),
        card.scene,
        h('div', { class: 'desk' }, box.input, box.keys, msg)),
      h('div', { class: 'row' },
        btn('この語を飛ばす', () => { if (reveal) return; items[n].outcome = items[n].first === null ? 'unanswered' : 'wrong'; lose(true); msg.replaceChildren(); advance(); }),
        btn('やめる', () => home()), h('span', { class: 'sub small' }, `練習　${LANG[set.lang]}・${set.name}`)),
      keyHelp(set.lang),
      ms && h('p', { class: 'sub small' }, '時計は最初の1文字を打つと動き出します。打ち間違えると、連続正解の目盛りが1つ減ります。'));
    leave = () => { clearInterval(timer); cancelAnimationFrame(raf); };
    load();
  }

  // ---- チャレンジ ----
  function challenge(set, immediately) {
    const round = new C.Round({ words: set.words, lang: set.lang });
    let log = null, raf = 0, timer = 0, shown = null;
    const secs = h('b'), score = h('b');
    const meter = streakMeter();
    const got = [0, 0, 0], counts = got.map(() => h('b', null, '0'));
    const tally = h('div', { class: 'tally' }, LEVELS[set.lang].map((t, i) =>
      h('span', null, h('span', { class: `stamp l${i + 1}` }, pic(S.icon('all'))), t, ' ×', counts[i])),
      h('span', { class: 'total' }, score, ' 点'));
    const bar = h('i'), qbar = h('i'), barBox = h('div', { class: 'bar' }, bar), qBox = h('div', { class: 'bar qbar' }, qbar);
    const card = postcard(set.lang);
    const msg = h('div', { class: 'msg', 'aria-live': 'polite' });
    const box = answerBox(set.lang, submit);
    const now = () => performance.now();

    function begin() {
      log = openLog(set, 'チャレンジ');
      round.start(now());
      msg.replaceChildren();
      timer = setInterval(frame, 200); // 画面更新が止まっても締切は進める
      loop();
    }
    function loop() { frame(); if (round.phase !== 'done') raf = requestAnimationFrame(loop); }
    function frame() {
      if (round.phase === 'done') return;
      const t = now();
      round.tick(t);
      if (round.phase === 'done') { finish(); return; }
      draw(t);
    }
    function draw(t) {
      const r = round.remaining(t);
      secs.textContent = (r.round / 1000).toFixed(1);
      score.textContent = round.score;
      bar.style.transform = `scaleX(${Math.min(1, r.round / C.CONFIG.roundMs)})`;
      barBox.classList.toggle('low', r.round < 10000);
      qbar.style.transform = `scaleX(${r.question / C.CONFIG.questionMs[set.lang]})`;
      qBox.classList.toggle('low', r.question < C.CONFIG.questionMs[set.lang] * 0.4);
      meter.set(round.streak);
      if (round.phase === 'reveal' && !box.input.readOnly) {
        box.input.readOnly = true; box.clear();
        msg.replaceChildren(h('p', { class: 'bad-t' }, '時間切れ　正しい綴り ', h('strong', { lang: set.lang }, withArticle(round.current.word))));
        card.extra.replaceChildren(h('b', null, withArticle(round.current.word)));
        card.el.classList.add('late'); card.move(1);
      }
      if (round.phase === 'question' && shown !== round.current) {
        if (box.input.readOnly) { box.input.readOnly = false; msg.replaceChildren(); }
        shown = round.current;
        card.load(shown.word); card.extra.append(qBox);
        box.clear(); box.input.classList.remove('ng'); box.input.focus();
      }
      if (round.phase === 'question') card.move(1 - (round.questionEnd - t) / C.CONFIG.questionMs[set.lang]);
    }
    function submit(text) {
      if (round.phase === 'ready') { begin(); return; }
      const r = round.submit(text, now());
      if (r.kind === 'ime') msg.replaceChildren(h('p', { class: 'bad-t' }, IME_MSG));
      if (r.kind === 'wrong') { box.wrong(); msg.replaceChildren(h('p', { class: 'bad-t' }, 'ちがいます。時間内なら打ち直せます。')); }
      if (r.kind === 'correct') {
        card.strike(r.word); meter.add(r.bonus);
        const lv = C.level(r.word, set.lang) - 1;
        counts[lv].textContent = ++got[lv];
        msg.replaceChildren(h('p', { class: 'good' }, '前の語は正解　', h('strong', { lang: set.lang }, withArticle(r.word)),
          r.bonus ? `　連続正解で＋${r.bonus / 1000}秒` : ''),
          altText(r.word) && h('p', { class: 'sub small' }, altText(r.word)));
      }
      frame();
    }
    function finish() {
      closeLog(log, round.items);
      const old = data.bests[bestKey(set)];
      const isBest = round.score > 0 && (!old || round.score > old.score);
      if (isBest) { data.bests[bestKey(set)] = { score: round.score, t: log.t }; save(); }
      results(set, 'チャレンジ', round.items, { score: round.score, isBest, old });
    }

    show(
      h('div', { class: 'stage' },
        h('div', { class: 'hud' }, h('div', { class: 'status' }, h('span', null, '残り ', secs, ' 秒', meter.plus), meter.el), barBox),
        card.scene,
        h('div', { class: 'desk' }, box.input, box.keys, msg),
        tally),
      h('div', { class: 'row' }, btn('最初からやり直す', () => challenge(set, true)), btn('やめる', () => home()), h('span', { class: 'sub small' }, `${LANG[set.lang]}・${set.name}`)),
      keyHelp(set.lang));
    leave = () => { cancelAnimationFrame(raf); clearInterval(timer); };
    if (immediately) begin();
    else {
      card.load({ prompt: '準備ができたら Enter', spelling: '', note: 'スペースキーでも始まります' });
      box.input.addEventListener('keydown', (e) => { if (e.key === ' ' && round.phase === 'ready') { e.preventDefault(); begin(); } });
      secs.textContent = (C.CONFIG.roundMs / 1000).toFixed(1); score.textContent = '0';
      msg.append(btn('はじめる', () => submit(''), 'main'));
      box.input.focus();
    }
  }

  // ---- 結果・復習 ----
  const OUT = { correct: ['初回正解', 'good'], retry: ['打ち直して正解', ''], wrong: ['誤答', 'bad-t'], unanswered: ['未回答', 'bad-t'] };

  // timed: 時間制の練習。答えられた語（打ち直しての正解も含む）の字数で点数を付ける
  function results(set, mode, items, ch, timed) {
    const s = C.summarize(items), answered = s.correct + s.retry, pt = timed && C.practiceScore(items);
    const ptLabel = (st, i) => (st[i].max === Infinity ? `${st[i - 1].max + 1}字以上` : i ? `${st[i - 1].max + 1}〜${st[i].max}字` : `${st[i].max}字まで`);
    const by = new Map(); // 同じ語が複数回出たら、つまずいた回を優先して1行にまとめる
    items.forEach((i) => { const o = by.get(i.word); if (!o || (o.outcome === 'correct' && i.outcome !== 'correct')) by.set(i.word, i); });
    const list = [...by.values()].sort((a, b) => (a.outcome === 'correct') - (b.outcome === 'correct'));
    const chosen = new Set(list.filter((i) => i.outcome !== 'correct').map((i) => i.word));
    const again = btn('', () => practice(set, list.map((i) => i.word).filter((w) => chosen.has(w))));
    const sync = () => { again.textContent = `選んだ${chosen.size}語を打ち直す`; again.disabled = !chosen.size; };
    sync();

    const spellCell = (i) => {
      const w = i.word, hits = i.first && i.outcome !== 'correct' ? C.markDiff(w.spelling, i.first, set.lang) : null;
      return h('td', null, h('span', { class: 'spell', lang: set.lang }, w.article ? w.article + ' ' : '',
        hits ? hits.map((c) => (c.ok ? c.ch : h('mark', null, c.ch))) : w.spelling),
        altText(w) && h('div', { class: 'sub small' }, altText(w)));
    };
    const go = ch ? btn('もう一度チャレンジ', () => challenge(set, true), 'main')
      : btn('同じ単語帳でチャレンジ', () => challenge(set, false), 'main');

    const stamps = [1, 2, 3].map((l) => items.filter((i) => /correct|retry/.test(i.outcome) && C.level(i.word, set.lang) === l).length);
    const word = !answered ? 'まずは練習で綴りを確かめましょう。'
      : timed ? `${timed / 1000}秒の練習で、${answered}語に答えられました。`
      : s.rate >= 0.9 ? 'ほぼ一度で書けています。長い語の多いテーマにも挑戦できます。'
        : s.rate >= 0.6 ? '半分以上を一度で書けました。残りを打ち直せば、さらに伸びます。'
          : s.unanswered > s.wrong + s.retry ? '思い出すのに時間がかかっています。下の語を打ち直すと早くなります。'
            : '綴りの細かい違いが多めです。赤い文字を見て打ち直しましょう。';

    show(
      h('h1', null, ch ? (ch.isBest ? '自己ベスト更新' : 'チャレンジの結果') : '練習の結果'),
      h('p', null, word, h('span', { class: 'sub small' }, `　${LANG[set.lang]}・${set.name}`)),
      ch && h('div', { class: 'tally won' }, '集めた切手', LEVELS[set.lang].map((t, i) =>
        h('span', null, h('span', { class: `stamp l${i + 1}` }, pic(S.icon('all'))), t, ' ×', h('b', null, stamps[i])))),
      h('div', { class: 'panel score' },
        ch && h('div', { class: 'big' }, '得点', h('b', null, ch.score)),
        pt && h('div', { class: 'big' }, '得点', h('b', null, pt.total)),
        pt && h('div', null, '答えられた語', h('b', null, answered), pt.steps.map((x, i) =>
          h('div', { class: 'sub small' }, `${ptLabel(pt.steps, i)}　${x.pt}点×${x.n}`))),
        h('div', null, '初回正解率', h('b', null, `${Math.round(s.rate * 100)}%`), h('span', { class: 'sub small' }, `${s.correct} / ${s.presented}問`)),
        h('div', null, '誤答', h('b', null, s.wrong + s.retry), h('span', { class: 'sub small' }, `うち打ち直して正解 ${s.retry}`)),
        h('div', null, '未回答', h('b', null, s.unanswered)),
        ch && ch.old && h('div', null, ch.isBest ? '前の自己ベスト' : '自己ベスト', h('b', null, ch.old.score))),
      h('div', { class: 'row' }, go, again, btn('開始画面へ', () => home())),
      h('div', { class: 'panel scroll' }, h('table', null,
        h('thead', null, h('tr', null, ['復習', '日本語', '正しい綴り', '最初の回答', '結果'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, list.map((i) => h('tr', null,
          h('td', null, h('input', {
            type: 'checkbox', checked: chosen.has(i.word), 'aria-label': `${i.word.prompt} を打ち直す`,
            onchange: (e) => { e.target.checked ? chosen.add(i.word) : chosen.delete(i.word); sync(); },
          })),
          h('td', null, i.word.prompt, h('div', { class: 'sub small' }, hintOf(i.word))),
          spellCell(i),
          h('td', { class: 'spell', lang: set.lang }, i.first || '—'),
          h('td', { class: 'tag ' + OUT[i.outcome][1] }, OUT[i.outcome][0])))))),
      list.some((i) => i.first && i.outcome !== 'correct') &&
        h('p', { class: 'sub small' }, '赤い下線は、最初の回答と合わなかった文字です。'));
    // 終了間際に押した Enter で結果を飛ばさないよう、少し待ってからボタンに移る
    const t = setTimeout(() => { if (document.activeElement === $main.querySelector('h1')) go.focus({ preventScroll: true }); }, 1000);
    leave = () => clearTimeout(t);
  }

  // ---- 自分の単語帳 ----
  function decksPage() {
    show(
      h('h1', null, '自分の単語帳'),
      h('p', null, '保存先はこのブラウザの中だけです。閲覧データを消去すると単語帳も消えます。元の表は残しておいてください。'),
      h('div', { class: 'row' }, btn('ファイル・表から取り込む', () => importPage(), 'main'), btn('開始画面へ', () => home())),
      data.decks.length
        ? h('div', { class: 'panel scroll' }, h('table', null, h('tbody', null, data.decks.map((d) => h('tr', null,
          h('td', null, h('b', null, d.name), h('div', { class: 'sub small' }, `${LANG[d.lang]}・${d.words.length}語`)),
          h('td', null, h('div', { class: 'row' },
            btn('遊ぶ', () => { Object.assign(sel, { lang: d.lang, deck: d.id }); data.sel = { ...sel }; save(); home(); }),
            btn('編集', () => previewPage({
              lang: d.lang, name: d.name, id: d.id,
              rows: d.words.map((w) => ({ include: true, prompt: w.prompt, spelling: w.spelling, note: w.note, alts: w.alts, article: w.article })),
            })),
            btn('削除', () => {
              if (!confirm(`単語帳「${d.name}」（${d.words.length}語）を削除します。元に戻せません。`)) return;
              data.decks = data.decks.filter((x) => x !== d);
              const k = `${d.lang}|${d.id}`;
              Object.keys(data.bests).forEach((x) => { if (x === k || x.startsWith(k + '|')) delete data.bests[x]; });
              save(); decksPage();
            }, 'danger'))))))))
        : h('p', { class: 'panel' }, 'まだ単語帳がありません。Excel や CSV のファイルを選ぶか、表を貼り付けて作れます。'));
  }

  function importPage(draft) {
    const d = draft || { lang: sel.lang, name: '', text: '', file: null };
    let file = d.file; // 読み込んだファイル { name, sheets, at, sjis }
    const err = h('p', { class: 'bad-t', role: 'alert' });
    const name = h('input', { class: 'text', id: 'dn', type: 'text', value: d.name, maxLength: 40 });
    const area = h('textarea', { id: 'dt', value: d.text, spellcheck: false, placeholder: d.lang === 'de' ? 'りんご\tApfel\n通り\tStraße' : '灰色\tgray\n借りる\tborrow' });
    const info = h('div', { role: 'status' });
    const picker = h('input', {
      type: 'file', accept: '.xlsx,.xlsm,.csv,.tsv,.txt', hidden: true, id: 'df',
      onchange: () => { if (picker.files[0]) open(picker.files[0]); picker.value = ''; },
    });
    async function open(f) {
      err.textContent = ''; info.replaceChildren(h('p', { class: 'sub' }, '読み込んでいます…'));
      try {
        const got = await window.Files.read(f);
        const auto = file && file.base;
        file = { ...got, name: f.name, base: f.name.replace(/\.[^.]+$/, '').slice(0, 40) };
        file.at = Math.max(0, got.sheets.findIndex((s) => C.pickColumns(s.rows)));
        if (!name.value.trim() || name.value === auto) name.value = file.base;
        fill();
      } catch (e) { info.replaceChildren(); err.textContent = e.userMessage || 'ファイルを読み込めませんでした。壊れていないか確認してください。'; }
    }
    function fill() {
      const got = C.pickColumns(file.sheets[file.at].rows);
      area.value = got ? C.toTsv(got.rows) : '';
      err.textContent = got ? '' : '「お題」と「綴り」の2列が見つかりません。別のシートかファイルを選んでください。';
      file.used = got && `${got.rows.length}行を読み込みました。${got.prompt + 1}列目をお題、${got.spelling + 1}列目を綴りにしています。`;
      describe();
    }
    function describe() {
      if (!file) return;
      info.replaceChildren(h('p', null, h('b', null, file.name), file.used && `　${file.used}`),
        ...(file.sheets.length > 1 ? [h('label', null, 'シート ', h('select', { class: 'text sheet', onchange: (e) => { file.at = Number(e.target.value); fill(); } },
          file.sheets.map((s, i) => h('option', { value: i, selected: i === file.at }, s.name))))] : []),
        ...(file.sjis && d.lang === 'de' ? [h('p', { class: 'bad-t' }, 'このCSVの文字コード（Shift_JIS）では ä・ö・ü・ß が保存できず、別の文字に変わっている場合があります。Excelファイル（.xlsx）か「CSV UTF-8」で保存したものを使ってください。')] : []));
    }
    const drop = h('div', {
      class: 'field drop',
      ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
      ondragleave: () => drop.classList.remove('over'),
      ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) open(e.dataTransfer.files[0]); },
    }, h('div', { class: 'row' }, btn('ファイルを選ぶ', () => picker.click()), h('span', { class: 'sub small' }, 'Excel（.xlsx）、CSV、TSV、TXT。ここにドラッグしても読み込めます。')), picker, info);
    describe();
    show(
      h('h1', null, 'ファイル・表から取り込む'),
      radios('言語', 'dlang', Object.entries(LANG), d.lang, (v) => importPage({ lang: v, name: name.value, text: area.value, file })),
      drop,
      h('div', { class: 'field' }, h('label', { htmlFor: 'dn' }, '単語帳の名前'), name),
      h('div', { class: 'field' }, h('label', { htmlFor: 'dt' }, 'または「日本語のお題」「打つ綴り」の2列を貼り付け'), area,
        h('p', { class: 'sub small' }, '表計算で2列を選んでコピーし、ここに貼り付けてください。綴りは1語ずつです。語義や別解は次の画面で足せます。')),
      err,
      h('div', { class: 'row' }, btn('内容を確認する', () => {
        const rows = C.importRows(area.value, d.lang);
        if (!name.value.trim()) { err.textContent = '単語帳の名前を入力してください。'; name.focus(); return; }
        if (!rows.length) { err.textContent = 'ファイルを選ぶか、表を貼り付けてください。'; area.focus(); return; }
        previewPage({ lang: d.lang, name: name.value.trim(), text: area.value, file, rows });
      }, 'main'), btn('やめる', decksPage)));
  }

  function previewPage(d) {
    const { lang, rows } = d;
    const name = h('input', { class: 'text', id: 'pn', type: 'text', value: d.name, maxLength: 40 });
    const err = h('p', { class: 'bad-t', role: 'alert' });
    const total = h('p', { class: 'sub' });
    const trs = [];
    const text = (r, k, label) => h('input', {
      class: 'text', type: 'text', value: k === 'alts' ? r.alts.join(', ') : r[k], 'aria-label': label, spellcheck: false,
      lang: k === 'spelling' || k === 'alts' ? lang : 'ja',
      oninput: (e) => { r[k] = k === 'alts' ? C.splitAlts(e.target.value) : e.target.value; sync(); },
    });
    const body = h('tbody', null, rows.map((r, i) => {
      const st = h('td', { class: 'st' });
      const tr = h('tr', null,
        h('td', null, h('input', { type: 'checkbox', checked: r.include, 'aria-label': `${i + 1}行目を保存する`, onchange: (e) => { r.include = e.target.checked; sync(); } })),
        h('td', null, i + 1),
        h('td', null, text(r, 'prompt', `${i + 1}行目 お題`)),
        h('td', null, text(r, 'spelling', `${i + 1}行目 綴り`)),
        h('td', null, text(r, 'note', `${i + 1}行目 語義の補足`)),
        h('td', null, text(r, 'alts', `${i + 1}行目 別解`)),
        lang === 'de' && h('td', null, h('select', { class: 'text', 'aria-label': `${i + 1}行目 冠詞`, onchange: (e) => { r.article = e.target.value; sync(); } },
          ['', 'der', 'die', 'das'].map((a) => h('option', { value: a, selected: a === (r.article || '') }, a || '—')))),
        st);
      trs.push({ tr, st });
      return tr;
    }));
    let blocked = 0;
    function sync() {
      const checks = C.checkRows(rows, lang);
      blocked = 0;
      checks.forEach((c, i) => {
        const on = rows[i].include;
        if (on && c.errors.length) blocked++;
        const state = JSON.stringify([on, c]);
        if (trs[i].state === state) return; // 変わった行だけ描き直す
        trs[i].state = state;
        trs[i].tr.className = on ? '' : 'off';
        trs[i].st.replaceChildren(...c.errors.map((t) => h('div', { class: 'bad-t' }, t)), ...c.warnings.map((t) => h('div', null, t)),
          ...(on ? [] : [h('div', { class: 'sub' }, '保存しません')]),
          ...(on && !c.errors.length && !c.warnings.length ? [h('div', { class: 'good' }, 'OK')] : []));
      });
      const sum = `${rows.length}行のうち${rows.filter((r) => r.include).length}語を保存します。` + (blocked ? `直すか、チェックを外す行が${blocked}行あります。` : '');
      if (total.textContent !== sum) total.textContent = sum;
    }
    function store() {
      const n = name.value.trim();
      sync();
      if (!n) { err.textContent = '単語帳の名前を入力してください。'; name.focus(); return; }
      if (data.decks.some((x) => x.id !== d.id && x.lang === lang && x.name === n)) { err.textContent = `「${n}」は既にあります。別の名前にしてください。`; name.focus(); return; }
      if (blocked) { err.textContent = `${blocked}行に直すところがあります。右端の列を確認してください。`; return; }
      if (!rows.some((r) => r.include)) { err.textContent = '保存する行を1つ以上選んでください。'; return; }
      const id = d.id || `my${Date.now().toString(36)}`;
      const deck = { id, lang, name: n, words: C.rowsToWords(rows, id, lang) };
      const before = data.decks;
      data.decks = d.id ? before.map((x) => (x.id === id ? deck : x)) : [...before, deck];
      if (!save()) { data.decks = before; return; }
      Object.assign(sel, { lang, deck: id }); data.sel = { ...sel }; save();
      home();
    }
    show(
      h('h1', null, d.id ? '単語帳を編集' : '取り込む内容の確認'),
      h('div', { class: 'field' }, h('label', { htmlFor: 'pn' }, `単語帳の名前（${LANG[lang]}）`), name),
      total,
      h('div', { class: 'panel scroll' }, h('table', { class: 'edit' },
        h('thead', null, h('tr', null, ['保存', '行', 'お題', '綴り', '語義の補足', '別解（, 区切り）', lang === 'de' && '冠詞', '確認'].filter(Boolean).map((t) => h('th', { scope: 'col' }, t)))), body)),
      err,
      h('div', { class: 'row' }, btn('この内容で保存', store, 'main'),
        btn('お題と綴りの列を入れ替える', () => previewPage({ ...d, name: name.value, rows: rows.map((r) => ({ ...r, prompt: r.spelling, spelling: r.prompt })) })),
        btn('戻る', () => (d.id ? decksPage() : importPage({ lang, name: name.value, text: d.text, file: d.file })))));
    sync();
  }

  // ---- 試遊の記録 ----
  function logPage() {
    const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%（${a}/${b}）` : '—');
    const lines = [];
    const cards = Object.keys(LANG).map((lang) => {
      const all = data.log.filter((l) => l.lang === lang);
      const ch = all.filter((l) => l.mode === 'チャレンジ'), done = ch.filter((l) => l.done);
      const sum = (k) => done.reduce((a, l) => a + (l[k] || 0), 0);
      const stuck = {};
      all.filter((l) => l.done).forEach((l) => (l.misses || []).forEach((m) => {
        if (m.k === 'special' || (m.sp && !m.a)) stuck[m.w] = (stuck[m.w] || 0) + 1;
      }));
      const rows = [
        ['初回で結果画面まで進んだか', all.length ? (all[0].done ? 'はい' : 'いいえ') : '—'],
        ['結果画面まで進んだ割合', pct(all.filter((l) => l.done).length, all.length)],
        ['初回正解率（チャレンジ）', pct(sum('correct'), sum('presented'))],
        ['未回答の割合（チャレンジ）', pct(sum('unanswered'), sum('presented'))],
      ];
      if (lang === 'de') rows.push(['特殊文字で止まった語', Object.entries(stuck).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w}×${n}`).join('、') || '—']);
      lines.push(`【${LANG[lang]}】`, ...rows.map((r) => r.join('\t')));
      return h('section', { class: 'panel scroll' }, h('h2', null, LANG[lang]), h('table', null, h('tbody', null,
        rows.map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', null, v))))));
    });
    const out = h('textarea', { readOnly: true, value: lines.join('\n'), 'aria-label': 'コピー用の記録' });
    const copied = h('span', { class: 'good', role: 'status' });
    show(
      h('h1', null, '試遊の記録'),
      h('p', null, 'このブラウザで遊んだ分の集計です。外部には送信しません。試遊した人ごとにコピーして集めてください。'),
      ...cards,
      h('details', null, h('summary', null, 'コピーされる内容を見る'), out),
      h('div', { class: 'row' },
        btn('記録をコピー', async () => {
          try { await navigator.clipboard.writeText(out.value); copied.textContent = 'コピーしました'; }
          catch (e) { out.closest('details').open = true; out.select(); copied.textContent = '選択した文字を Ctrl+C でコピーしてください'; }
        }, 'main'),
        btn('次の人のために記録を消す', () => {
          if (!confirm('試遊の記録と自己ベストを消します。自分の単語帳は残ります。元に戻せません。')) return;
          data.log = []; data.bests = {}; save(); logPage();
        }, 'danger'),
        btn('開始画面へ', () => home()), copied));
  }

  // ---- 設定画面 ----
  function optPage(focusName) {
    const pick = (k) => (v) => { opt[k] = v; data.opt = { ...opt }; applyOpt(); save(); optPage(k); };
    show(
      h('h1', null, '設定'),
      h('p', null, '選ぶとすぐに保存され、次に始める練習とチャレンジから使われます。'),
      h('section', { class: 'panel stack' },
        h('h2', null, '1語あたりの制限時間'),
        [['練習', 'practiceLimit'], ['チャレンジ', 'limit']].map(([t, k]) =>
          radios(t, k, LIMITS.map((ms) => [ms, `${ms / 1000}秒`]), opt[k], pick(k))),
        h('p', { class: 'sub small' }, '結果画面からの打ち直しには制限時間がありません。')),
      h('section', { class: 'panel stack' },
        radios('打ち間違えた文字を自動で消す（練習のみ）', 'fix', Object.entries(FIX), opt.fix, pick('fix')),
        h('p', { class: 'sub small' }, '違う文字を打つと、その文字だけが消えます。続けて正しい文字を打てます。チャレンジでは消えません。')),
      h('p', { class: 'sub small' }, '自己ベストは、チャレンジの制限時間ごとに分けて残します。'),
      h('div', { class: 'row' }, btn('開始画面へ', () => home(), 'main')));
    const r = typeof focusName === 'string' && $main.querySelector(`input[name="${focusName}"]:checked`);
    if (r) r.focus({ preventScroll: true });
  }

  document.getElementById('nav-opt').addEventListener('click', () => optPage());
  document.getElementById('brand').addEventListener('click', () => home());
  document.getElementById('nav-decks').addEventListener('click', decksPage);
  document.getElementById('nav-log').addEventListener('click', logPage);
  home();
})();
