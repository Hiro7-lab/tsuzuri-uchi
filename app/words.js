// 標準単語帳（各言語 5テーマ × 20語）
// 1行 = 日本語のお題 | 品詞 | 語義の補足 | 代表綴り | 別解（カンマ区切り）
// 品詞: n=名詞・単数  u=名詞（数えない語）  v=動詞  a=形容詞  adv=副詞  c=色の名前
// 独語の名詞は、代表綴りと別解に冠詞を付けて書く（判定では冠詞を除く）。
(function (root) {
  'use strict';

  const THEMES = { home: '家庭・暮らし', food: '食べ物', move: '移動', work: '学校・仕事', daily: '日常動作' };
  const POS = { n: '名詞・単数', u: '名詞', v: '動詞', a: '形容詞', adv: '副詞', c: '色の名前' };

  const EN = {
    home: `
家|n|住むための建物|house|
ドア|n||door|
窓|n||window|
台所|n||kitchen|
ベッド|n||bed|
椅子|n|背もたれのある一人用|chair|
テーブル|n|食事などに使う|table|
鍵|n|錠を開けるのに使う物|key|
時計|n|壁や机に置く|clock|
鏡|n||mirror|
タオル|n||towel|
石けん|u||soap|
庭|n|家のまわりの|garden|yard
屋根|n||roof|
壁|n|部屋や建物の|wall|
毛布|n||blanket|
家族|n||family|
母|n||mother|mom, mum
灰色|c||gray|grey
春|u|季節|spring|`,
    food: `
りんご|n||apple|
パン|u|小麦粉を焼いた主食|bread|
牛乳|u||milk|
水|u||water|
卵|n||egg|
米・ごはん|u||rice|
魚|n||fish|
肉|u|食用の|meat|
チーズ|u||cheese|
バター|u||butter|
砂糖|u||sugar|
塩|u||salt|
お茶・紅茶|u||tea|
コーヒー|u||coffee|
スープ|u||soup|
バナナ|n||banana|
じゃがいも|n||potato|
玉ねぎ|n||onion|
朝食|u||breakfast|
甘い|a|味が|sweet|`,
    move: `
車|n|自家用の乗用車|car|automobile
バス|n|乗り物|bus|
電車・列車|n||train|
自転車|n||bicycle|bike, cycle
飛行機|n||airplane|plane, aeroplane
船|n|海を渡る大型の|ship|
駅|n|電車の|station|
空港|n||airport|
橋|n||bridge|
通り|n|街なかの道路|street|road
地図|n||map|
切符|n|乗り物の|ticket|
ホテル|n||hotel|
旅行する|v||travel|
歩く|v||walk|
運転する|v|車を|drive|
到着する|v|at や in を続けて使う|arrive|
右|u|方向|right|
速い|a|スピードが|fast|quick, rapid, speedy, swift
遠い|a|距離が|far|distant, faraway`,
    work: `
学校|n||school|
先生|n|学校で教える人|teacher|
学生・生徒|n||student|pupil
本|n|読み物|book|
鉛筆|n||pencil|
ノート|n|書き込む冊子|notebook|
机|n|勉強や仕事に使う|desk|
図書館|n||library|
質問|n|答えを求める問い|question|
答え|n|質問に対する|answer|reply, response
単語|n||word|
数|n|1、2、3 のような|number|
事務所|n|机で仕事をする場所|office|
仕事|n|職業・勤め口|job|work, occupation, profession
会社|n||company|firm, business, corporation
会議|n||meeting|conference
コンピューター|n||computer|
書く|v|文字や文章を|write|
学ぶ|v|知識を身につける|learn|study
簡単な|a|難しくない|easy|simple`,
    daily: `
食べる|v||eat|
飲む|v|飲み物を|drink|
眠る|v||sleep|
読む|v|本などを|read|
開ける|v|ドアなどを|open|
閉める|v|ドアなどを|close|shut
買う|v||buy|purchase
売る|v||sell|
借りる|v|代金を払わず、後で返す|borrow|
貸す|v|後で返してもらう|lend|loan
洗う|v|水や石けんで|wash|
料理する|v|加熱して食事を作る|cook|
話す|v|「英語を話す」のように言語を|speak|
聴く|v|耳を傾ける。to を続けて使う|listen|
待つ|v|for を続けて使う|wait|
走る|v||run|
座る|v||sit|
与える・あげる|v|人に物を|give|
忘れる|v|思い出せない|forget|
手伝う・助ける|v||help|assist, aid`,
  };

  const DE = {
    home: `
家|n|住むための建物|das Haus|
ドア|n||die Tür|
窓|n||das Fenster|
台所|n||die Küche|
ベッド|n||das Bett|
椅子|n|背もたれのある一人用|der Stuhl|
テーブル・机|n||der Tisch|
鍵|n|錠を開けるのに使う物|der Schlüssel|
時計|n||die Uhr|
鏡|n||der Spiegel|
タオル|n|手や体をふく|das Handtuch|
石けん|n||die Seife|
庭|n|家のまわりの|der Garten|
屋根|n||das Dach|
壁|n|部屋の|die Wand|
毛布|n|体に掛ける|die Decke|die Wolldecke
家族|n||die Familie|
母|n||die Mutter|die Mama
灰色の|a|色|grau|
春|n|季節|der Frühling|das Frühjahr`,
    food: `
りんご|n||der Apfel|
パン|n|小麦粉などを焼いた主食|das Brot|
牛乳|u||die Milch|
水|u||das Wasser|
卵|n||das Ei|
米・ごはん|u||der Reis|
魚|n||der Fisch|
肉|u|食用の|das Fleisch|
チーズ|u||der Käse|
バター|u||die Butter|
砂糖|u||der Zucker|
塩|u||das Salz|
お茶・紅茶|u||der Tee|
コーヒー|u||der Kaffee|
スープ|n||die Suppe|
じゃがいも|n||die Kartoffel|
玉ねぎ|n||die Zwiebel|
野菜|u|総称|das Gemüse|
朝食|n||das Frühstück|
甘い|a|味が|süß|`,
    move: `
車|n|自家用の乗用車|das Auto|der Wagen
バス|n|乗り物|der Bus|
電車・列車|n||der Zug|die Bahn
自転車|n||das Fahrrad|das Rad
飛行機|n||das Flugzeug|der Flieger
船|n|海を渡る大型の|das Schiff|
鉄道の駅|n||der Bahnhof|
空港|n||der Flughafen|
橋|n||die Brücke|
通り|n|街なかの道路|die Straße|
地図|n|国や地域の|die Landkarte|die Karte
切符|n|電車やバスの|die Fahrkarte|das Ticket, der Fahrschein
ホテル|n||das Hotel|
旅行|n||die Reise|
歩いて行く|v||gehen|laufen
乗り物で行く・運転する|v||fahren|
到着する|v||ankommen|eintreffen
右に・右側に|adv||rechts|
速い|a|スピードが|schnell|rasch
遠い|a|距離が|weit|fern, entfernt`,
    work: `
学校|n||die Schule|
先生|n|学校で教える人、男性形|der Lehrer|
生徒|n|学校に通う、男性形|der Schüler|
本|n|読み物|das Buch|
鉛筆|n||der Bleistift|
ノート|n|書き込む冊子|das Heft|das Schulheft, das Notizbuch
黒板|n||die Tafel|die Wandtafel
図書館|n||die Bibliothek|die Bücherei
質問|n|答えを求める問い|die Frage|
答え|n|質問に対する|die Antwort|
単語|n||das Wort|
数|n|1、2、3 のような|die Zahl|
事務所|n|机で仕事をする場所|das Büro|
職業|n||der Beruf|
会社|n||die Firma|das Unternehmen, der Betrieb
会議|n|仕事の打ち合わせ|die Besprechung|die Sitzung, das Meeting, die Konferenz
コンピューター|n||der Computer|der Rechner, der PC
書く|v|文字や文章を|schreiben|
学ぶ|v|知識を身につける|lernen|
頭がいい|a||klug|intelligent, schlau, gescheit`,
    daily: `
食べる|v||essen|
飲む|v|飲み物を|trinken|
眠る|v||schlafen|
読む|v|本などを|lesen|
開ける|v|ドアなどを|öffnen|aufmachen
閉める|v|ドアなどを|schließen|zumachen
買う|v||kaufen|
売る|v||verkaufen|
貸す・借りる|v|後で返す約束で。両方の意味を持つ語|leihen|ausleihen, borgen
洗う|v|服や手を|waschen|
料理する|v|加熱して食事を作る|kochen|
話す|v|「ドイツ語を話す」のように言語を|sprechen|
聞く|v|音や音楽を|hören|
待つ|v||warten|
走る|v||laufen|rennen
座っている|v|状態|sitzen|
与える・渡す|v|人に物を|geben|
忘れる|v||vergessen|
手伝う・助ける|v|3格を続けて使う|helfen|
働く|v||arbeiten|`,
  };

  function build(lang, src) {
    return Object.entries(src).flatMap(([theme, text]) =>
      text.trim().split('\n').map((line, i) => {
        const [prompt, pos, note, spell, alts] = line.split('|');
        const m = lang === 'de' && spell.match(/^(der|die|das) (.+)$/);
        return {
          id: `${lang}-${theme}-${String(i + 1).padStart(2, '0')}`, theme, prompt, pos: POS[pos], note,
          spelling: m ? m[2] : spell, article: m ? m[1] : '',
          alts: alts ? alts.split(',').map((s) => s.trim()) : [],
        };
      }));
  }

  const api = { THEMES, en: build('en', EN), de: build('de', DE) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Words = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
