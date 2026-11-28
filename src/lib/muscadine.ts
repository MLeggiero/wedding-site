// The muscadine (Vitis rotundifolia), the South's own grape, engraved like
// the other plants (lib/engrave.ts): round, coarsely toothed leaves with
// palmate veins, coiled tendrils, and small loose clusters of big round
// berries, all carried on a woody vine that weaves and ends in a curl.
import { Plate, spline, splinePts, place, hatch, ellipsePts, line, quad, add, mul, lerp, rng, tendril, lod, type Pt } from './engrave';
import { measure, along, toward, meander, curl, twigAlong } from './stems';

const deg2rad = (d: number) => (d * Math.PI) / 180;
const dir = (d: number): Pt => [Math.cos(deg2rad(d)), Math.sin(deg2rad(d))];

/**
 * A muscadine leaf on its stalk, from (0,0) toward -y: broad and rounded,
 * with a heart-shaped notch at the base and a short, drawn-out point at the
 * tip, sharp triangular teeth all round (the biggest where the main veins
 * end), five main veins fanning from the top of the stalk, and fine shading
 * along one side. `turn` narrows it, as if turned a little away from us.
 */
export function muscadineLeaf(L: number, pen: number, seed = 1, shade: 1 | -1 = 1, turn = 1, simple = false): string {
  const r = rng(seed);
  const st = L * 0.22; // the stalk
  const B: Pt = [0, -st]; // where the veins fan out
  const tipBend = (r() - 0.5) * 0.1;
  // the outline's reach from the top of the stalk, by angle (0 = the tip): a drawn-out
  // point, broad shoulders, and two round lobes either side of the notch
  const reach: [number, number][] = [
    [0, 1.04],
    [14, 0.83],
    [32, 0.76],
    [60, 0.64],
    [90, 0.54],
    [110, 0.46],
    [130, 0.31],
    [150, 0.17],
    [168, 0.07],
  ];
  const rAt = (a: number) => {
    const x = Math.abs(a);
    let i = 1;
    while (i < reach.length - 1 && reach[i][0] < x) i++;
    const [a0, r0] = reach[i - 1];
    const [a1, r1] = reach[i];
    return r0 + ((r1 - r0) * (x - a0)) / (a1 - a0);
  };
  const jitter = new Map<number, number>();
  const pointAt = (a: number): Pt => {
    if (!jitter.has(a)) jitter.set(a, 1 + (r() - 0.5) * 0.06);
    const rr = L * rAt(a) * (a === 0 ? 1 : jitter.get(a)!);
    const ang = deg2rad(a + tipBend * 40 * (1 - Math.abs(a) / 180));
    return [B[0] + Math.sin(ang) * rr * turn, B[1] - Math.cos(ang) * rr];
  };
  const C: Pt = [0, -st - L * 0.4];
  const notch: Pt = [B[0], B[1] + L * 0.02];
  const apex = pointAt(0);

  /** One side of the outline, from the notch up to the tip, as a measured polyline. */
  const side = (sgn: 1 | -1) => {
    const pts = splinePts([notch, ...[168, 150, 130, 110, 90, 60, 32, 14].map((a) => pointAt(sgn * a)), apex], false, 10);
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = len[len.length - 1];
    /** a point a distance along, with the outward normal and the way toward the tip */
    const at = (d: number): { p: Pt; n: Pt; t: Pt } => {
      let i = 1;
      while (i < len.length - 1 && len[i] < d) i++;
      const u = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
      const a = pts[i - 1];
      const b = pts[i];
      const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const t: Pt = [(b[0] - a[0]) / tl, (b[1] - a[1]) / tl];
      return { p: lerp(a, b, u), n: [-sgn * t[1], sgn * t[0]], t };
    };
    return { total, at };
  };

  /**
   * The teeth along one side, from the notch up toward the tip: valleys on the outline
   * and broad, sharp triangles between them, each point leaning a little toward the tip
   * (and standing out a little more where a main vein ends, as on the real leaf).
   */
  const teeth = (sgn: 1 | -1) => {
    const sd = side(sgn);
    const from = sd.total * 0.09; // none down in the notch
    const to = sd.total * 0.95; // the tip itself is the last and longest point
    const n = simple ? 6 : Math.max(7, Math.round((to - from) / (L * 0.15)));
    const step = (to - from) / n;
    const pts: Pt[] = [sd.at(from).p];
    for (let i = 0; i < n; i++) {
      const d0 = from + i * step;
      const a = sd.at(d0 + step * 0.58);
      const angle = (Math.atan2(a.p[0] - B[0], -(a.p[1] - B[1])) * 180) / Math.PI;
      const atVein = [50, 104].some((v) => Math.abs(Math.abs(angle) - v) < 9);
      const depth = L * (simple ? 0.058 : 0.046 + r() * 0.012) * (atVein ? 1.35 : 1) * (0.8 + 0.2 * Math.sin((Math.PI * (i + 0.5)) / n));
      pts.push(add(add(a.p, mul(a.n, depth)), mul(a.t, step * 0.08)), sd.at(d0 + step).p);
    }
    return { pts, mid: (k: number) => sd.at(sd.total * k).p };
  };
  const right = teeth(1);
  const left = teeth(-1);
  const lineTo = (pts: Pt[]) => pts.map((p) => `L${f2(p)}`).join('');
  // up the right side to the tip, then down the left side to the notch
  const d =
    `M${f2(notch)}Q${f2(lerp(notch, right.pts[0], 0.5))} ${f2(right.pts[0])}` +
    lineTo(right.pts.slice(1)) +
    `L${f2(apex)}` +
    lineTo([...left.pts].reverse()) +
    `Q${f2(lerp(left.pts[0], notch, 0.5))} ${f2(notch)}Z`;

  const pl = new Plate(pen);
  pl.lines(quad([0, L * 0.02], [L * 0.02, -st * 0.5], B), 0.95);
  pl.shape(d);
  // five main veins from the top of the stalk, each with side veins running out to the teeth
  let veins = '';
  let fine = '';
  const mains: [number, number][] = [
    [0, 3],
    [50, 3],
    [-50, 3],
    [104, 2],
    [-104, 2],
  ];
  for (const [a, sides] of mains) {
    const ang = a + tipBend * 30;
    const end = add(B, mul([Math.sin(deg2rad(ang)) * turn, -Math.cos(deg2rad(ang))], L * rAt(a) * (a === 0 ? 0.9 : 0.8)));
    const bow = add(lerp(B, end, 0.5), mul([Math.cos(deg2rad(ang)), Math.sin(deg2rad(ang))], L * 0.025 * (a > 0 ? -1 : 1)));
    veins += quad(B, bow, end);
    for (let k = 1; k <= (simple ? Math.min(sides, 1) : sides); k++) {
      const t = 0.28 + (k / (sides + 1)) * 0.62;
      const from = lerp(lerp(B, bow, t), lerp(bow, end, t), t);
      // branch toward the outer side (both sides on the midrib)
      for (const s of a === 0 ? [1, -1] : [a > 0 ? 1 : -1]) {
        const bd = ang + s * 50;
        const blen = L * (0.2 - t * 0.1);
        const to = add(from, mul([Math.sin(deg2rad(bd)) * turn, -Math.cos(deg2rad(bd))], blen * (Math.abs(a) > 90 ? 0.7 : 1)));
        fine += quad(from, add(lerp(from, to, 0.5), mul([Math.sin(deg2rad(ang)) * turn, -Math.cos(deg2rad(ang))], blen * 0.12)), to);
      }
    }
  }
  pl.lines(veins, 0.55);
  pl.lines(fine, 0.34);
  // shading: short strokes in from the margin on one side, longer toward the base,
  // and on a big leaf a second, shorter run across them where the leaf turns into shadow
  let h = '';
  const shaded = shade > 0 ? right : left;
  const strokes = simple ? 11 : 26;
  const into = lerp(B, C, 0.35);
  for (let i = 0; i < strokes; i++) {
    const t = (i + 0.5) / strokes;
    const p = shaded.mid(0.08 + t * 0.84);
    const inward = lerp(p, into, 0.2 + 0.24 * (1 - t) + r() * 0.05);
    h += line(lerp(p, inward, 0.12), inward);
    if (!simple && L > 60 && t > 0.15 && t < 0.75 && i % 2) {
      const q = lerp(p, into, 0.14);
      const q2 = lerp(shaded.mid(0.08 + t * 0.84 + 0.06), into, 0.22);
      h += line(q, q2);
    }
  }
  pl.shade(h, 0.3);
  return pl.toString();
}

const r1 = (v: number) => (Math.round(v * 10) / 10).toString();
const f2 = (p: Pt) => `${r1(p[0])},${r1(p[1])}`;
/** A circle as path data (two arcs), far shorter than a curve through points round it. */
const circle = (c: Pt, rad: number) => `M${r1(c[0] - rad)},${r1(c[1])}a${r1(rad)},${r1(rad)} 0 1 0 ${r1(2 * rad)},0a${r1(rad)},${r1(rad)} 0 1 0 ${r1(-2 * rad)},0Z`;

/**
 * A small, loose muscadine cluster hanging from (0,0) toward +y: a stalk and
 * a handful of big round berries, each with a glint of light and a crescent
 * of shade on its lower side.
 */
export function grapeCluster(R: number, pen: number, seed = 1, count = 11): string {
  // shown small, a bunch is a few plain berries, so it never turns into a speckle
  return lod(cluster(R, pen, seed, count), cluster(R, pen, seed, 6, true));
}

function cluster(R: number, pen: number, seed: number, count: number, small = false): string {
  const r = rng(seed);
  const br = R * (small ? 0.24 : 0.19);
  // rows of berries: broad shoulders near the stalk, tapering to a point
  const shapes: Record<number, number[]> = { 6: [3, 2, 1], 7: [3, 3, 1], 8: [3, 3, 2], 9: [3, 3, 2, 1], 10: [3, 4, 2, 1], 11: [3, 4, 3, 1], 12: [3, 4, 3, 2], 13: [3, 4, 3, 2, 1] };
  const rows = shapes[Math.max(6, Math.min(13, count))];
  const berries: { c: Pt; r: number; z: number }[] = [];
  const top = R * 0.3;
  rows.forEach((n, row) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * br * 1.5 + (r() - 0.5) * br * 0.3 + (row % 2 ? br * 0.12 : -br * 0.06);
      const y = top + br + row * br * 1.3 + (r() - 0.5) * br * 0.26;
      // the berries at the front of the bunch are drawn last, over those behind
      berries.push({ c: [x, y], r: br * (0.92 + r() * 0.16), z: r() * 0.9 + (n > 1 && (i === 0 || i === n - 1) ? 0 : 0.6) + row * 0.3 });
    }
  });
  berries.sort((a, b) => a.z - b.z);
  const pl = new Plate(pen);
  // the stalk, with a short branch into the cluster
  pl.lines(spline([[0, 0], [R * 0.04, top * 0.45], [0, top + br * 0.4]]), 0.85);
  for (const b of berries) {
    const poly = ellipsePts(b.c, b.r, b.r, 0, 20);
    pl.shape(circle(b.c, b.r), 0.85);
    if (small) continue;
    // the shade: a crescent of hatching on the lower right
    const lit = ellipsePts(add(b.c, [-b.r * 0.34, -b.r * 0.36]), b.r * 0.92, b.r * 0.92, 0, 20);
    pl.shade(hatch([poly], { angle: -50 + (r() - 0.5) * 10, gap: b.r * 0.17, holes: [lit], seed: Math.round(b.z * 1000) }), 0.34);
    // a glint near the top left
    const g = add(b.c, [-b.r * 0.42, -b.r * 0.34]);
    pl.lines(quad(add(g, [-b.r * 0.06, b.r * 0.2]), add(g, [-b.r * 0.02, -b.r * 0.06]), add(g, [b.r * 0.2, -b.r * 0.1])), 0.4);
  }
  return pl.toString();
}

export interface MuscadineOpts {
  /** how far the vine weaves to each side, and over what length */
  amp?: number;
  wave?: number;
  /** distance between leaves */
  node?: number;
  /** length of the first leaves (they get smaller toward the tip) */
  leaf?: number;
  /** half-width of the woody vine at its base */
  wood?: number;
  /** the nodes that carry a grape cluster (opposite their leaf), and how big */
  grapes?: number[];
  cluster?: number;
  /** the side the first leaf grows on (they alternate) */
  first?: 1 | -1;
  /** nodes whose leaf is left off, to keep a space open */
  bare?: number[];
  /** which way the tip curls over */
  curl?: 1 | -1;
  /** turn the leaves this many degrees toward their side (0 = 58°) */
  splay?: number;
  /** draw the leaves with fewer teeth and veins (for a drawing that is always shown small) */
  simple?: boolean;
  /** told where each full-grown leaf lies (its middle, size and heading), to find a perch for a butterfly */
  onLeaf?: (middle: Pt, L: number, deg: number) => void;
  /**
   * A box [x0, y0, x1, y1] the vine keeps to: near its edge a leaf turns in along the
   * vine or grows smaller (as a vine does against a wall), a tendril turns in, and a
   * bunch of grapes that would hang out of it is left off.
   */
  within?: [number, number, number, number];
}

/**
 * The ground a leaf covers, to keep it inside a box: a circle that holds the
 * whole blade at any angle (measured: a leaf reaches 1.26 of its length from
 * the vine and 0.64 to each side).
 */
function leafReach(pt: Pt, a: number, L: number): Pt[] {
  const f = dir(a);
  const n: Pt = [-f[1], f[0]];
  const c = add(pt, mul(f, L * 0.62));
  // and the two round lobes either side of the stalk, which stand out wider near the vine
  const lobes = [0.04, 0.14, 0.26].flatMap((along) => [1, -1].map((s) => add(pt, add(mul(f, L * along), mul(n, s * L * 0.58)))));
  return [...Array.from({ length: 16 }, (_, i) => add(c, mul(dir(i * 22.5), L * 0.67))), ...lobes];
}

/**
 * A muscadine vine growing along a path from its first point: a woody stem
 * that weaves and tapers, leaves on long stalks on alternate sides, a coiled
 * tendril or a hanging grape cluster opposite each leaf, and a curled tip
 * with two small new leaves.
 */
export function muscadineVine(ctrl: Pt[], pen: number, seed = 1, o: MuscadineOpts = {}): string {
  const r = rng(seed);
  const pts = curl(meander(ctrl, o.amp ?? 8, o.wave ?? 170, r() * 6), (o.leaf ?? 92) * 0.11, 250, o.curl ?? 1);
  const path = measure(pts, 6);
  const node = o.node ?? 84;
  const L0 = o.leaf ?? 92;
  const wood = o.wood ?? 4.2;
  // woody for most of its length, a plain line through the curl
  const woodyLen = path.total - L0 * 0.8;
  const woody = measure(
    Array.from({ length: 12 }, (_, i) => along(path, (i / 11) * woodyLen).pt),
    4,
  );
  let stem = twigAlong(woody, wood, wood * 0.32, pen, seed);
  const restPts: Pt[] = [];
  for (let d2 = woodyLen - 4; d2 <= path.total; d2 += 4) restPts.push(along(path, d2).pt);
  stem += new Plate(pen).lines(spline(restPts), 0.75).toString();
  let tendrils = '';
  let grapes = '';
  let leaves = '';
  let side = o.first ?? 1;
  let k = 0;
  const end = path.total - L0 * 0.65;
  const inside = (pts: Pt[]) => !o.within || pts.every(([x, y]) => x >= o.within![0] && x <= o.within![2] && y >= o.within![1] && y <= o.within![3]);
  /** the leaf's heading and size, turned in toward the vine or made smaller until it fits the box (null: leave it off) */
  const fit = (pt: Pt, a: number, deg: number, L: number): [number, number] | null => {
    for (const shrink of [1, 0.86, 0.74, 0.62]) {
      for (let turnIn = 0; turnIn <= 40; turnIn += 8) {
        // turn the leaf in toward the way the vine is growing
        const toward2 = a + Math.sign(((deg - a + 540) % 360) - 180) * turnIn;
        if (inside(leafReach(pt, toward2, L * shrink))) return [toward2, L * shrink];
      }
    }
    return null;
  };
  for (let dd = node * 0.55; dd < end; dd += node * (0.88 + r() * 0.24), k++, side = -side as 1 | -1) {
    const { pt, deg } = along(path, dd);
    const t = dd / end;
    if (!o.bare?.includes(k)) {
      const L1 = L0 * (1 - 0.38 * t) * (0.78 + r() * 0.36);
      const a1 = deg + side * (54 + (o.splay ?? 0) + (r() - 0.5) * 34);
      // some leaves are turned a little away from us, so they look narrower; some show their other side
      const narrow = r() < 0.45 ? 0.68 + r() * 0.24 : 1;
      const flip = r() < 0.3;
      const fits = fit(pt, a1, deg, L1);
      if (fits) {
        const [a, L] = fits;
        leaves += place(muscadineLeaf(L, pen, seed * 13 + k, side, narrow, o.simple), pt[0], pt[1], toward(a), 1, flip);
        o.onLeaf?.(add(pt, mul(dir(a), L * 0.7)), L, a);
      }
    }
    // the bunch leaves the vine opposite the leaf on a short stalk, then hangs
    const out = deg - side * 70;
    const ped = L0 * (0.18 + r() * 0.08);
    const p1 = add(pt, mul(dir(out), ped));
    const p2 = add(p1, [0, ped * 0.6]);
    const C = o.cluster ?? 64;
    const bunchFits = inside([add(p2, [-C * 0.62, C * 0.35]), add(p2, [C * 0.62, C * 0.35]), add(p2, [0, C * 1.65]), add(p2, [-C * 0.55, C * 1.1]), add(p2, [C * 0.55, C * 1.1])]);
    const tl = L0 * (0.55 + r() * 0.2);
    const turns = 1.8 + r() * 0.6;
    const tilt = r();
    const ang = (r() - 0.5) * 16;
    if (o.grapes?.includes(k) && bunchFits) {
      grapes += new Plate(pen).lines(spline([pt, lerp(pt, p1, 0.6), p1, p2]), 0.8).toString();
      grapes += place(grapeCluster(C, pen, seed * 7 + k, 9 + Math.round(tilt * 4)), p2[0], p2[1], ang);
    } else {
      // a tendril reaching out opposite the leaf (turned in along the vine if it would leave the box)
      let td = deg - side * (38 + tilt * 18);
      for (let i = 0; i < 6 && !inside([add(pt, mul(dir(td), tl * 0.85))]); i++) td += side * 12;
      if (inside([add(pt, mul(dir(td), tl * 0.85))])) tendrils += place(tendril(tl, turns, pen, seed + k * 5), pt[0], pt[1], td, 1, side > 0);
    }
  }
  // two small new leaves just short of the curl
  const tip = along(path, path.total - L0 * 0.45);
  for (const s of [1, -1] as const) leaves += place(muscadineLeaf(L0 * 0.26, pen, seed + 90 + s, s, 1, true), tip.pt[0], tip.pt[1], toward(tip.deg + s * 50));
  return stem + tendrils + leaves + grapes;
}
