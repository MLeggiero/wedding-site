// A QR code drawn for the reply cards: a round dot for each dark module, and
// the three corner squares (and the small alignment square) as rounded rules,
// in olive ink. Paths are in module units, 0 to n.
import QRCode from 'qrcode';

/** Where the alignment squares sit, by QR version (from the QR standard). */
const ALIGN: Record<number, number[]> = {
  2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
};

const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
const rrect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r)}v${f(h - 2 * r)}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(r)}h${f(-(w - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(-r)} ${f(-r)}v${f(-(h - 2 * r))}a${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(-r)}z`;
const dot = (cx: number, cy: number, r: number) => `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;

export interface QrArt {
  /** modules a side */
  n: number;
  /** path data, filled with the even-odd rule */
  d: string;
}

export function qrArt(text: string): QrArt {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const dark = (r: number, c: number) => Boolean(qr.modules.get(r, c));
  const finders: [number, number][] = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ];
  const inFinder = (r: number, c: number) => finders.some(([fr, fc]) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7);
  const centres = ALIGN[qr.version] ?? [];
  const aligns: [number, number][] = [];
  for (const r of centres) for (const c of centres) if (!finders.some(([fr, fc]) => Math.abs(r - (fr + 3)) < 7 && Math.abs(c - (fc + 3)) < 7)) aligns.push([r, c]);
  const inAlign = (r: number, c: number) => aligns.some(([ar, ac]) => Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2);

  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c) && !inFinder(r, c) && !inAlign(r, c)) d += dot(c + 0.5, r + 0.5, 0.4);
  for (const [r, c] of finders) d += rrect(c, r, 7, 7, 2.1) + rrect(c + 1, r + 1, 5, 5, 1.45) + rrect(c + 2, r + 2, 3, 3, 0.95);
  for (const [r, c] of aligns) d += rrect(c - 2, r - 2, 5, 5, 1.45) + rrect(c - 1, r - 1, 3, 3, 0.85) + dot(c + 0.5, r + 0.5, 0.5);
  return { n, d };
}

/** A standalone SVG of the code with its quiet margin, for printers and other designs. */
export function qrSvg(art: QrArt, ink = '#5c6331', paper = '#faf9f3'): string {
  const q = 4;
  const s = art.n + 2 * q;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-q} ${-q} ${s} ${s}" width="${s * 24}" height="${s * 24}"><rect x="${-q}" y="${-q}" width="${s}" height="${s}" fill="${paper}"/><path fill="${ink}" fill-rule="evenodd" d="${art.d}"/></svg>`;
}
