// 郵便局の場面の絵（すべてこのアプリ用に描いた SVG）。ここの文字列は固定で、利用者の入力は入らない。
(function () {
  'use strict';

  // 切手の図柄 48×48。色は currentColor と白だけで描く。
  const ICON = {
    home: '<path d="M7 24 24 9l17 15" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 23v16h24V23L24 13z" fill="currentColor"/><path d="M21 39V28h7v11z" fill="#fff"/>',
    food: '<path d="M24 16c-4-4-15-3-15 9 0 9 7 16 11 16 2 0 3-1 4-1s2 1 4 1c4 0 11-7 11-16 0-12-11-13-15-9z" fill="currentColor"/><path d="M24 15c0-4 2-7 6-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M15 24c0-3 1-5 4-5" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>',
    move: '<rect x="11" y="8" width="26" height="28" rx="6" fill="currentColor"/><rect x="15" y="14" width="18" height="9" rx="2" fill="#fff"/><circle cx="17.500" cy="29.500" r="2.300" fill="#fff"/><circle cx="30.500" cy="29.500" r="2.300" fill="#fff"/><path d="m16 37-4 5m20-5 4 5M10 42h28" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    work: '<path d="M24 14c-4-4-10-5-17-4v26c7-1 13 0 17 4 4-4 10-5 17-4V10c-7-1-13 0-17 4z" fill="currentColor"/><path d="M24 15v23M12 18c3 0 5 .5 7 2m-7 5c3 0 5 .5 7 2m17-9c-3 0-5 .5-7 2m7 5c-3 0-5 .5-7 2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>',
    daily: '<path d="M10 16h23v14c0 6-4 10-10 10h-3c-6 0-10-4-10-10z" fill="currentColor"/><path d="M33 20h3c6 0 6 11 0 11h-4" fill="none" stroke="currentColor" stroke-width="3.500"/><path d="M17 11c-2-2 2-3 0-6m8 6c-2-2 2-3 0-6" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/>',
    all: '<rect x="6" y="12" width="36" height="25" rx="3" fill="currentColor"/><path d="m8 15 16 13 16-13" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>',
  };
  const svg = (box, body, cls) => `<svg viewBox="${box}" class="${cls || ''}" aria-hidden="true" focusable="false">${body}</svg>`;
  const icon = (name) => svg('0 0 48 48', ICON[name] || ICON.all, 'ico');

  // 窓、仕分け棚、時計。色は CSS 変数で言語ごとに変わる。
  let shelf = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const x = 610 + c * 52, y = 30 + r * 46, n = (r * 5 + c * 3) % 4;
    shelf += `<rect x="${x}" y="${y}" width="46" height="40" fill="var(--hole)"/>`;
    for (let i = 0; i < n; i++) shelf += `<rect x="${x + 5 + i * 3}" y="${y + 33 - i * 8}" width="${34 - i * 4}" height="6" fill="${['#fff', '#f3ead6', 'var(--mail)'][i]}"/>`;
  }
  const back = '<svg viewBox="0 0 960 300" class="back" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">' +
    '<rect width="960" height="300" fill="var(--wall)"/>' +
    '<rect x="44" y="26" width="250" height="146" fill="var(--wood)"/><rect x="54" y="36" width="230" height="126" fill="var(--sky)"/>' +
    '<circle cx="232" cy="68" r="15" fill="#fff" opacity=".9"/><path d="M54 134c40-34 74-34 112-8 34-28 70-26 118-2v38H54z" fill="var(--hill)"/>' +
    '<path d="M54 150c60-18 150-16 230-4v16H54z" fill="var(--hill2)"/><path d="M165 36h8v126h-8zM54 95h230v7H54z" fill="var(--wood)"/>' +
    '<circle cx="450" cy="82" r="42" fill="var(--wood)"/><circle cx="450" cy="82" r="35" fill="#fff"/><path d="M450 82V58m0 24 17 10" stroke="#15262d" stroke-width="5" stroke-linecap="round"/>' +
    `<rect x="600" y="20" width="328" height="152" fill="var(--wood)"/>${shelf}` +
    '<rect y="186" width="960" height="114" fill="var(--counter)"/><rect y="186" width="960" height="9" fill="var(--wood)"/></svg>';

  const postmark = svg('0 0 150 84',
    '<g fill="none" stroke="currentColor" stroke-width="3.500"><circle cx="42" cy="42" r="36"/><circle cx="42" cy="42" r="26" stroke-width="2"/><path d="M84 24c11-7 22 7 33 0s22 7 30 0M84 42c11-7 22 7 33 0s22 7 30 0M84 60c11-7 22 7 33 0s22 7 30 0"/></g>' +
    '<text x="42" y="50" text-anchor="middle" font-size="21" font-weight="700" fill="currentColor">正解</text>', 'mark');

  window.Scene = { icon, back, postmark };
})();
