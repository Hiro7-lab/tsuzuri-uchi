// 単語帳ファイルの読み込み。ブラウザの中だけで処理し、外部には送信しない。
(function () {
  'use strict';
  const C = window.Core;
  const MAX = 5 * 1024 * 1024;
  const fail = (m) => Object.assign(new Error(m), { userMessage: m });

  async function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') throw fail('このブラウザでは Excel ファイルを読めません。CSV で保存するか、表を貼り付けてください。');
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  // xlsx は zip。末尾の目次から各ファイルの場所を調べる。
  function unzip(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let e = bytes.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw fail('Excel ファイルとして読めませんでした。壊れていないか確認してください。');
    const files = new Map();
    let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n > 0; n--) {
      const len = v.getUint16(p + 28, true);
      files.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + len)),
        { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
      p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async (path) => {
      const f = files.get(path);
      if (!f) return null;
      const from = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true);
      const raw = bytes.subarray(from, from + f.size);
      const text = new TextDecoder().decode(f.method ? await inflate(raw) : raw);
      return new DOMParser().parseFromString(text, 'application/xml');
    };
  }

  const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
  // 文字列。ふりがな（rPh）は含めない。
  const textOf = (node) => all(node, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
  const colOf = (ref) => [...ref.replace(/[^A-Z]/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

  async function readXlsx(bytes) {
    const get = unzip(bytes);
    const book = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
    if (!book || !rels) throw fail('Excel ファイル（.xlsx）ではないようです。');
    const target = new Map(all(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r]));
    const strRel = [...target.values()].find((r) => /\/sharedStrings$/.test(r.getAttribute('Type')));
    const pathOf = (r) => { const t = r.getAttribute('Target'); return t.startsWith('/') ? t.slice(1) : 'xl/' + t; };
    const strDoc = strRel && await get(pathOf(strRel));
    const strings = strDoc ? all(strDoc, 'si').map(textOf) : [];

    const sheets = [];
    for (const s of all(book, 'sheet')) {
      if (/hidden/i.test(s.getAttribute('state') || '')) continue;
      const id = [...s.attributes].find((a) => a.localName === 'id' && a.prefix);
      const rel = id && target.get(id.value);
      const doc = rel && /\/worksheet$/.test(rel.getAttribute('Type')) && await get(pathOf(rel));
      if (!doc) continue;
      const rows = all(doc, 'row').map((row) => {
        const out = [];
        all(row, 'c').forEach((c) => {
          const ref = c.getAttribute('r'), at = ref ? colOf(ref) : out.length;
          const type = c.getAttribute('t'), v = all(c, 'v')[0];
          const text = type === 'inlineStr' ? textOf(c) : !v || type === 'e' ? '' : type === 's' ? strings[v.textContent] || '' : v.textContent;
          while (out.length < at) out.push('');
          out[at] = text.replace(/\s+/g, ' ').trim();
        });
        return out;
      }).filter((r) => r.some(Boolean));
      if (rows.length) sheets.push({ name: s.getAttribute('name'), rows });
    }
    return sheets;
  }

  async function read(file) {
    if (file.size > MAX) throw fail('ファイルが大きすぎます（5MBまで）。');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const starts = (...b) => b.every((x, i) => bytes[i] === x);
    let sheets, sjis = false;
    if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw fail('古い形式（.xls）かパスワード付きのファイルは読めません。Excel で開き、パスワードなしの .xlsx で保存し直してください。');
    if (starts(0x50, 0x4b)) sheets = await readXlsx(bytes);
    else if (starts(0x25, 0x50, 0x44, 0x46) || !/\.(csv|tsv|txt)$/i.test(file.name)) throw fail('この形式は読めません。Excel（.xlsx）、CSV、TSV、TXT のファイルを選んでください。');
    else {
      const t = C.decodeText(bytes);
      sjis = t.sjis;
      const rows = C.parseDelimited(t.text);
      sheets = rows.length ? [{ name: file.name, rows }] : [];
    }
    if (!sheets.length) throw fail('ファイルに表が見つかりませんでした。');
    return { sheets, sjis };
  }

  window.Files = { read };
})();