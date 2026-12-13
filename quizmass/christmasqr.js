// Christmas QR codes for Quizzmass. The code itself stays a plain, high
// error-correction QR code (rounded squares, stars in the three corner
// markers, a bauble in the middle); the gift tag and holly sit around it,
// outside the code. Checked with a QR reader at several sizes.
'use strict';
const QRCode = require('qrcode');

const INK = '#2a0b30';
const RED = '#c8102e';
const STAR = '#b0102b';
const GOLD = '#f2b51d';
const GREEN = ['#146b3a', '#1f7a4a', '#2f9e5e'];
const f = (n) => Math.round(n * 100) / 100;

function star(cx, cy, rOut, rIn, points = 5, rot = -90) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = (rot + i * 180 / points) * Math.PI / 180;
    pts.push(f(cx + r * Math.cos(a)) + ' ' + f(cy + r * Math.sin(a)));
  }
  return 'M' + pts.join(' L') + 'Z';
}

// The code, drawn into a white square at (x0, y0), size wide.
function codeGroup(text, x0, y0, size) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const n = qr.modules.size;
  const dark = (r, c) => !!qr.modules.get(r, c);
  const quiet = 2;
  const s = size / (n + 2 * quiet);
  const ox = x0 + quiet * s, oy = y0 + quiet * s;
  const finders = [[0, 0], [n - 7, 0], [0, n - 7]];
  const inFinder = (r, c) => finders.some(([fc, fr]) => fr <= r && r < fr + 7 && fc <= c && c < fc + 7);
  const c0 = n / 2, logoR = 3.3;
  const out = [`<rect x="${f(x0)}" y="${f(y0)}" width="${f(size)}" height="${f(size)}" rx="${f(s * 1.6)}" fill="#ffffff"/>`];
  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!dark(r, c) || inFinder(r, c)) continue;
      if (Math.hypot(c + 0.5 - c0, r + 0.5 - c0) < logoR) continue;
      rects.push(`<rect x="${f(ox + c * s - 0.3)}" y="${f(oy + r * s - 0.3)}" width="${f(s + 0.6)}" height="${f(s + 0.6)}" rx="${f(s * 0.22)}"/>`);
    }
  }
  out.push(`<g fill="${INK}">${rects.join('')}</g>`);
  for (const [fc, fr] of finders) {
    const fx = ox + fc * s, fy = oy + fr * s;
    out.push(`<rect x="${f(fx + s / 2)}" y="${f(fy + s / 2)}" width="${f(6 * s)}" height="${f(6 * s)}" rx="${f(s * 1.1)}" fill="none" stroke="${INK}" stroke-width="${f(s)}"/>`);
    out.push(`<path d="${star(fx + 3.5 * s, fy + 3.75 * s, 2 * s, 1.1 * s)}" fill="${STAR}" stroke="${STAR}" stroke-width="${f(s * 0.3)}" stroke-linejoin="round"/>`);
  }
  const cx = ox + c0 * s, cy = oy + c0 * s, br = 2.05 * s;
  out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(logoR * s - s * 0.3)}" fill="#ffffff"/>`);
  out.push(`<rect x="${f(cx - br * 0.32)}" y="${f(cy - br - br * 0.42)}" width="${f(br * 0.64)}" height="${f(br * 0.5)}" rx="${f(br * 0.1)}" fill="${GOLD}"/>`);
  out.push(`<circle cx="${f(cx)}" cy="${f(cy + br * 0.12)}" r="${f(br)}" fill="${RED}"/>`);
  out.push(`<path d="M${f(cx - br * 0.95)} ${f(cy + br * 0.05)} Q${f(cx)} ${f(cy + br * 0.45)} ${f(cx + br * 0.95)} ${f(cy + br * 0.05)}" fill="none" stroke="${GOLD}" stroke-width="${f(br * 0.16)}" stroke-linecap="round"/>`);
  out.push(`<circle cx="${f(cx - br * 0.38)}" cy="${f(cy - br * 0.28)}" r="${f(br * 0.22)}" fill="#ffffff" opacity=".55"/>`);
  return out.join('');
}

function leaf(cx, cy, length, width, angle, fill) {
  const pts = [], spikes = 4;
  for (const side of [1, -1]) {
    const idx = [];
    for (let i = 0; i <= spikes * 2; i++) idx.push(i);
    if (side === -1) idx.reverse();
    for (const i of idx) {
      const t = i / (spikes * 2);
      const x = -length / 2 + t * length;
      const w = width / 2 * Math.sin(Math.PI * t) * (i % 2 ? 1.25 : 0.8);
      pts.push([x, side * w]);
    }
  }
  const a = angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const d = 'M' + pts.map(([x, y]) => f(cx + x * ca - y * sa) + ' ' + f(cy + x * sa + y * ca)).join(' L') + 'Z';
  const vein = `M${f(cx - length * 0.42 * ca)} ${f(cy - length * 0.42 * sa)} L${f(cx + length * 0.42 * ca)} ${f(cy + length * 0.42 * sa)}`;
  return `<path d="${d}" fill="${fill}" stroke="#0d4a28" stroke-width="2" stroke-linejoin="round"/><path d="${vein}" stroke="#0d4a28" stroke-width="2" stroke-linecap="round"/>`;
}

function berries(cx, cy, r) {
  return [[-r * 0.9, 0], [r * 0.9, -r * 0.2], [0, r * 1.2]].map(([dx, dy]) =>
    `<circle cx="${f(cx + dx)}" cy="${f(cy + dy)}" r="${r}" fill="#e01f3d" stroke="#8c0f22" stroke-width="2"/><circle cx="${f(cx + dx - r * 0.35)}" cy="${f(cy + dy - r * 0.35)}" r="${f(r * 0.28)}" fill="#ffffff" opacity=".7"/>`).join('');
}

function bauble(cx, cy, r, fill) {
  return `<path d="M${cx} 0 L${cx} ${cy - r - 6}" stroke="${GOLD}" stroke-width="3"/>`
    + `<rect x="${f(cx - r * 0.3)}" y="${f(cy - r - r * 0.38)}" width="${f(r * 0.6)}" height="${f(r * 0.45)}" rx="3" fill="${GOLD}"/>`
    + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="#ffffff" stroke-width="3"/>`
    + `<path d="M${f(cx - r * 0.9)} ${f(cy - r * 0.1)} Q${cx} ${f(cy + r * 0.35)} ${f(cx + r * 0.9)} ${f(cy - r * 0.1)}" fill="none" stroke="${GOLD}" stroke-width="4" stroke-linecap="round"/>`
    + `<circle cx="${f(cx - r * 0.38)}" cy="${f(cy - r * 0.38)}" r="${f(r * 0.2)}" fill="#ffffff" opacity=".6"/>`;
}

// "SCAN TO JOIN" as outlines, so it looks the same on every phone and telly.
const SCAN_TO_JOIN = 'M137.3 678.2L137.3 686.0Q134.3 684.6 131.5 683.9Q128.6 683.3 126.1 683.3Q122.7 683.3 121.1 684.2Q119.5 685.1 119.5 687.1Q119.5 688.5 120.6 689.3Q121.7 690.2 124.5 690.7L128.5 691.6Q134.6 692.8 137.2 695.3Q139.7 697.8 139.7 702.3Q139.7 708.4 136.2 711.3Q132.6 714.3 125.2 714.3Q121.8 714.3 118.3 713.6Q114.8 712.9 111.3 711.6L111.3 703.7Q114.8 705.6 118.0 706.5Q121.3 707.4 124.3 707.4Q127.4 707.4 129.0 706.4Q130.7 705.4 130.7 703.5Q130.7 701.8 129.6 700.9Q128.5 699.9 125.1 699.2L121.5 698.4Q116.0 697.2 113.5 694.7Q111.0 692.1 111.0 687.7Q111.0 682.3 114.5 679.4Q118.0 676.4 124.6 676.4Q127.6 676.4 130.8 676.9Q133.9 677.3 137.3 678.2ZM176.9 711.6Q174.3 712.9 171.5 713.6Q168.7 714.3 165.6 714.3Q156.5 714.3 151.2 709.2Q145.9 704.1 145.9 695.4Q145.9 686.6 151.2 681.5Q156.5 676.4 165.6 676.4Q168.7 676.4 171.5 677.1Q174.3 677.8 176.9 679.2L176.9 686.7Q174.3 684.9 171.7 684.1Q169.2 683.3 166.4 683.3Q161.4 683.3 158.5 686.5Q155.6 689.7 155.6 695.4Q155.6 701.0 158.5 704.2Q161.4 707.4 166.4 707.4Q169.2 707.4 171.7 706.6Q174.3 705.8 176.9 704.0L176.9 711.6ZM206.8 706.9L192.1 706.9L189.8 713.6L180.3 713.6L193.8 677.1L205.0 677.1L218.5 713.6L209.1 713.6L206.8 706.9ZM194.4 700.1L204.4 700.1L199.4 685.6L194.4 700.1ZM223.4 677.1L233.9 677.1L247.1 702.1L247.1 677.1L256.0 677.1L256.0 713.6L245.5 713.6L232.3 688.6L232.3 713.6L223.4 713.6L223.4 677.1ZM278.3 677.1L311.9 677.1L311.9 684.2L299.8 684.2L299.8 713.6L290.4 713.6L290.4 684.2L278.3 684.2L278.3 677.1ZM333.4 683.3Q329.1 683.3 326.7 686.4Q324.4 689.6 324.4 695.4Q324.4 701.1 326.7 704.3Q329.1 707.4 333.4 707.4Q337.7 707.4 340.1 704.3Q342.4 701.1 342.4 695.4Q342.4 689.6 340.1 686.4Q337.7 683.3 333.4 683.3ZM333.4 676.4Q342.2 676.4 347.2 681.5Q352.1 686.5 352.1 695.4Q352.1 704.2 347.2 709.2Q342.2 714.3 333.4 714.3Q324.6 714.3 319.6 709.2Q314.6 704.2 314.6 695.4Q314.6 686.5 319.6 681.5Q324.6 676.4 333.4 676.4ZM376.7 677.1L386.1 677.1L386.1 710.0Q386.1 716.8 382.3 720.2Q378.7 723.6 371.2 723.6L369.3 723.6L369.3 716.5L370.7 716.5Q373.6 716.5 375.1 714.8Q376.7 713.2 376.7 710.0L376.7 677.1ZM411.9 683.3Q407.6 683.3 405.2 686.4Q402.9 689.6 402.9 695.4Q402.9 701.1 405.2 704.3Q407.6 707.4 411.9 707.4Q416.2 707.4 418.6 704.3Q421.0 701.1 421.0 695.4Q421.0 689.6 418.6 686.4Q416.2 683.3 411.9 683.3ZM411.9 676.4Q420.7 676.4 425.7 681.5Q430.7 686.5 430.7 695.4Q430.7 704.2 425.7 709.2Q420.7 714.3 411.9 714.3Q403.1 714.3 398.1 709.2Q393.2 704.2 393.2 695.4Q393.2 686.5 398.1 681.5Q403.1 676.4 411.9 676.4ZM437.8 677.1L447.2 677.1L447.2 713.6L437.8 713.6L437.8 677.1ZM456.4 677.1L466.9 677.1L480.1 702.1L480.1 677.1L489.0 677.1L489.0 713.6L478.5 713.6L465.3 688.6L465.3 713.6L456.4 713.6L456.4 677.1Z';

// The game's join code: a red gift tag with holly, baubles and the words.
function giftTag(text) {
  const parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800" role="img" aria-label="QR code: scan to join">'];
  parts.push(bauble(118, 70, 30, '#19c9b0'), bauble(486, 76, 26, '#ffd23f'));
  parts.push(`<path fill-rule="evenodd" fill="${RED}" d="M250 20h100a40 40 0 0 1 40 40v120h-180v-120a40 40 0 0 1 40-40z M300 70m-20 0a20 20 0 1 0 40 0a20 20 0 1 0 -40 0"/>`);
  parts.push(`<path d="M300 50 C 330 10, 380 0, 420 -10" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/>`);
  parts.push(`<rect x="30" y="120" width="540" height="660" rx="46" fill="${RED}"/>`);
  parts.push('<rect x="44" y="134" width="512" height="632" rx="36" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="3" stroke-dasharray="10 9"/>');
  parts.push(codeGroup(text, 70, 170, 460));
  parts.push(`<path d="${SCAN_TO_JOIN}" fill="#ffffff"/>`);
  for (const [sx, sy, r] of [[66, 702, 14], [534, 702, 14], [548, 330, 11], [52, 470, 9], [548, 560, 8]]) parts.push(`<path d="${star(sx, sy, r, r * 0.45)}" fill="${GOLD}"/>`);
  parts.push(leaf(70, 150, 96, 42, -35, GREEN[1]), leaf(120, 112, 90, 40, 20, GREEN[2]), berries(96, 140, 11));
  parts.push('</svg>');
  return parts.join('');
}

// Every other code (signing in a screen, opening on a phone, a person's own
// link): the same festive code on a white tile, no tag.
function square(text) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500" role="img" aria-label="QR code">'
    + codeGroup(text, 0, 0, 500) + '</svg>';
}

module.exports = { giftTag, square };
