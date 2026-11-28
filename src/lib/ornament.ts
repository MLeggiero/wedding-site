// Ornaments from an engraved invitation, drawn with the same pen as the
// plants (lib/engrave.ts): a ribbon banner that carries the names, an oval
// cartouche wreathed in jessamine, and the spirals that scrolling vines
// follow.
import { Plate, spline, place, hatch, ellipsePts, line, add, rng, dogwoodFlower, dogwoodLeaf, type Pt } from './engrave';
import { jessamineVine, measure } from './stems';

const r1 = (v: number) => Math.round(v * 10) / 10;
const P = (p: Pt) => `${r1(p[0])},${r1(p[1])}`;
/** The curve through the points as path commands that carry on from the first point (no moveto). */
const through = (pts: Pt[]) => spline(pts).replace(/^M[^C]*/, '');

export interface RibbonOpts {
  /** the front band's half-length and half-height */
  a: number;
  h: number;
  /** how far the middle of the band rises above its ends */
  arch?: number;
  /** how far the right end sits above the left (a gentle lift, like a banner caught by the wind) */
  lift?: number;
  /** each tail: its length beyond the front, how far it sits below the front, and how far its outer end droops */
  tail?: number;
  drop?: number;
  droop?: number;
  /** the text's baseline, below the band's centre line, as a fraction of h */
  baseline?: number;
}

export interface Ribbon {
  markup: string;
  /** path data for the text's baseline, left to right along the band */
  text: string;
  /** how long that path is */
  length: number;
  /** the drawing's extent: [x, y, width, height] */
  box: [number, number, number, number];
}

/**
 * A ribbon banner, centred on the origin: an arched front band with a fine
 * rule inside each edge, and at each end a swallowtailed tail tucked behind
 * it, joined by a shaded fold. Returns the drawing and a path for the text.
 */
export function ribbon(pen: number, o: RibbonOpts, seed = 1): Ribbon {
  const r = rng(seed);
  const { a, h } = o;
  const arch = o.arch ?? a * 0.08;
  const lift = o.lift ?? 0;
  const tail = o.tail ?? h * 2.6;
  const drop = o.drop ?? h * 1.05;
  const droop = o.droop ?? h * 0.45;
  /** the front band's centre line */
  const c = (x: number) => -arch * (1 - (x / a) ** 2) - (lift * x) / (2 * a);
  const N = 28;
  const xs = Array.from({ length: N + 1 }, (_, i) => -a + (2 * a * i) / N);
  const topPts: Pt[] = xs.map((x) => [x, c(x) - h]);
  const botPts: Pt[] = xs.map((x) => [x, c(x) + h]).reverse() as Pt[];

  const pl = new Plate(pen);
  // the tails, behind everything, then the folds that tuck under the front's ends
  for (const s of [-1, 1] as const) {
    const xe = s * a; // the front's end
    const cy = c(xe);
    const tw = h * 0.94;
    const t0: Pt = [xe, cy + drop]; // the tail's centre where it leaves the fold
    const t1: Pt = [xe + s * tail, cy + drop + droop];
    const sag: Pt = [xe + s * tail * 0.55, cy + drop + droop * 0.35 - h * 0.12];
    const mid = (k: number): Pt => {
      const u = 1 - k;
      return [u * u * t0[0] + 2 * u * k * sag[0] + k * k * t1[0], u * u * t0[1] + 2 * u * k * sag[1] + k * k * t1[1]];
    };
    const ks = [0, 0.25, 0.5, 0.75, 1];
    const tTop = ks.map((k) => add(mid(k), [0, -tw]));
    const tBot = ks.map((k) => add(mid(k), [0, tw])).reverse();
    const notch = add(mid(1), [-s * h * 0.95, 0]);
    const d = `M${P(tTop[0])}${through(tTop)}L${P(notch)}L${P(tBot[0])}${through(tBot)}Z`;
    pl.shape(d, 0.95);
    // the tail in shadow near the fold: strokes across it, opening out toward the notch
    let sh = '';
    for (let i = 0; i < 9; i++) {
      const k = 0.03 + Math.pow(i / 9, 1.5) * 0.62;
      const p = mid(k);
      sh += line(add(p, [r() * 0.6, -tw * 0.86]), add(p, [-r() * 0.6, tw * (0.86 - (i % 2) * 0.25)]));
    }
    pl.shade(sh, 0.3);
    // a fine rule inside the tail's top edge
    pl.lines(spline(ks.slice(0, 4).map((k) => add(mid(k), [0, -tw * 0.62]))), 0.38);
    // the fold: the back of the ribbon, seen where it turns under the front
    const A: Pt = [xe, cy + h];
    const f = h * 1.1;
    const B: Pt = [xe - s * f, c(xe - s * f) + h];
    const C: Pt = [xe, cy + drop + tw];
    const tri = [A, B, C];
    pl.shape(`M${P(A)}L${P(B)}L${P(C)}Z`, 0.9);
    pl.lines(hatch([tri], { angle: s > 0 ? 62 : -62, gap: h * 0.11, seed: seed + s }), 0.36);
  }
  // the front band
  const front = `M${P(topPts[0])}${through(topPts)}Q${P([a + h * 0.16, c(a)])} ${P(botPts[0])}${through(botPts)}Q${P([-a - h * 0.16, c(-a)])} ${P(topPts[0])}Z`;
  pl.shape(front, 1.05);
  // a fine rule inside each long edge
  const inset = h * 0.2;
  const inner = (k: number) => xs.slice(1, -1).map((x) => [x, c(x) + k] as Pt);
  pl.lines(spline(inner(-h + inset)) + spline(inner(h - inset)), 0.42);
  // the curve of the band at each end: strokes that close up toward the ends
  let ends = '';
  for (const s of [-1, 1] as const) {
    for (let i = 0; i < 7; i++) {
      const x = s * (a - h * 0.12 - Math.pow(i, 1.45) * h * 0.11);
      ends += line([x, c(x) - h + inset * 1.4], [x + s * h * 0.03, c(x) + h - inset * 1.4]);
    }
  }
  pl.shade(ends, 0.32);

  const bl = o.baseline ?? 0.3;
  const textPts = Array.from({ length: 13 }, (_, i) => {
    const x = -a * 0.9 + (1.8 * a * i) / 12;
    return [x, c(x) + h * bl] as Pt;
  });
  const left = -a - tail - h;
  const top = Math.min(...topPts.map((p) => p[1])) - pen * 2;
  const bottom = c(-a) + drop + droop + h * 1.2;
  return {
    markup: pl.toString(),
    text: spline(textPts),
    length: measure(textPts, 8).total,
    box: [left, top, -2 * left, bottom - top],
  };
}

/**
 * An oval cartouche: two fine rules round an oval window, wreathed by two
 * jessamine vines that rise from a dogwood twig at its foot, cross, and meet
 * under a dogwood blossom at the top. Centred on `c`; `rx`/`ry` are the
 * window's radii.
 */
export function ovalWreath(c: Pt, rx: number, ry: number, pen: number, seed = 1, k = 1): string {
  const r = rng(seed);
  const oval = (d: number) => spline(ellipsePts(c, rx + d, ry + d, 0, 48), true);
  let s = new Plate(pen).lines(oval(5), 1.1).lines(oval(11), 0.5).toString();
  // the two vines, one up each side (crossing at the foot), trumpets and curls turned outward
  const R = 30 * k;
  const side = (dir: 1 | -1): Pt[] =>
    Array.from({ length: 9 }, (_, i) => {
      const t = (90 - dir * 15 + dir * (i / 8) * 185) * (Math.PI / 180);
      return [c[0] + Math.cos(t) * (rx + R), c[1] + Math.sin(t) * (ry + R)] as Pt;
    });
  const jess = { leaf: 34 * k, amp: 4 * k, wave: 120 * k, node: 44 * k, trumpet: 46 * k };
  s += jessamineVine(side(1), pen, seed + 1, { ...jess, flowers: [3, 8], out: -1, curl: -1 });
  s += jessamineVine(side(-1), pen, seed + 2, { ...jess, flowers: [4, 9], out: 1, curl: 1 });
  // at the foot, the dogwood twig the vines climb from; at the top, a blossom where they meet
  const foot: Pt = [c[0], c[1] + ry + R + 4 * k];
  for (const d of [-1, 1] as const) s += place(dogwoodLeaf(54 * k, pen, seed + 10 + d, d), foot[0], foot[1], d * 62);
  s += place(dogwoodFlower(22 * k, pen, seed + 20), foot[0], foot[1] + 4 * k, r() * 40);
  s += place(dogwoodFlower(26 * k, pen, seed + 21), c[0], c[1] - ry - R + 2 * k, r() * 40);
  return s;
}

/**
 * Points along a spiral round `c`, from radius r0 at angle a0 (degrees; 0 =
 * +x, 90 = +y) winding in to radius r1 over `turn` degrees (positive turns
 * clockwise on screen). Scrolling vines follow these.
 */
export function spiral(c: Pt, r0: number, r1v: number, a0: number, turn: number, n = 18, squash = 1): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const ang = ((a0 + turn * t) * Math.PI) / 180;
    const rr = r0 + (r1v - r0) * Math.pow(t, 0.9);
    return [c[0] + Math.cos(ang) * rr, c[1] + Math.sin(ang) * rr * squash] as Pt;
  });
}

