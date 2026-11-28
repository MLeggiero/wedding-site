// The muscadine (Vitis rotundifolia), the South's own grape, engraved like
// the other plants (lib/engrave.ts): round, coarsely toothed leaves with
// palmate veins, coiled tendrils, and small loose clusters of big round
// berries, all carried on a woody vine that weaves and ends in a curl.
import { Plate, spline, splinePts, place, hatch, ellipsePts, line, quad, add, mul, lerp, rng, tendril, lod, type Pt } from './engrave';
import { measure, along, toward, meander, curl, twigAlong } from './stems';

const deg2rad = (d: number) => (d * Math.PI) / 180;
const dir = (d: number): Pt => [Math.cos(deg2rad(d)), Math.sin(deg2rad(d))];

/**
 * A muscadine leaf on its stalk, from (0,0) toward -y: nearly round with a
 * heart-shaped notch at the base, broad teeth all round, five main veins
 * fanning from the top of the stalk, and fine shading along one side.
 */
export function muscadineLeaf(L: number, pen: number, seed = 1, shade: 1 | -1 = 1, turn = 1, simple = false): string {
  const r = rng(seed);
  const st = L * 0.22; // the stalk
  const B: Pt = [0, -st]; // where the veins fan out
  const tipBend = (r() - 0.5) * 0.1;
  // the outline's reach from the top of the stalk, by angle (0 = the tip): a short point,
  // broad shoulders, and two round lobes either side of the notch
  const reach: [number, number][] = [
    [0, 0.95],
    [30, 0.8],
    [60, 0.63],
    [90, 0.53],
    [110, 0.45],
    [130, 0.3],
    [150, 0.16],
    [168, 0.06],
  ];
  const rAt = (a: number) => {
    const x = Math.abs(a);
    let i = 1;
    while (i < reach.length - 1 && reach[i][0] < x) i++;
    const [a0, r0] = reach[i - 1];
    const [a1, r1] = reach[i];
    return r0 + ((r1 - r0) * (x - a0)) / (a1 - a0);
  };
  const ctrl: Pt[] = [];
  for (const a of [168, 150, 130, 110, 90, 60, 30, 0, -30, -60, -90, -110, -130, -150, -168]) {
    const rr = L * rAt(a) * (1 + (r() - 0.5) * 0.06);
    const ang = deg2rad(a + tipBend * 40 * (1 - Math.abs(a) / 180));
    ctrl.push([B[0] + Math.sin(ang) * rr * turn, B[1] - Math.cos(ang) * rr]);
  }
  const C: Pt = [0, -st - L * 0.4];
  const notch: Pt = [B[0], B[1] + L * 0.02];
  const smooth = splinePts([notch, ...ctrl, notch], false, 10);
  // walk the outline and cut broad teeth into it, each leaning toward the tip
  const len = [0];
  for (let i = 1; i < smooth.length; i++) len.push(len[i - 1] + Math.hypot(smooth[i][0] - smooth[i - 1][0], smooth[i][1] - smooth[i - 1][1]));
  const total = len[len.length - 1];
  const at = (d: number): { p: Pt; n: Pt } => {
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const u = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
    const a = smooth[i - 1];
    const b = smooth[i];
    const p = lerp(a, b, u);
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // outward normal (the outline runs anticlockwise on screen, up the right side first)
    return { p, n: [-(b[1] - a[1]) / tl, (b[0] - a[0]) / tl] };
  };
  const skip = total * 0.07; // no teeth down in the notch
  const nTeeth = simple ? 11 : Math.max(10, Math.round((total - 2 * skip) / (L * 0.2)));
  const step = (total - 2 * skip) / nTeeth;
  const half = total / 2;
  let d = `M${f2(notch)}`;
  const first = at(skip);
  d += `Q${f2(lerp(notch, first.p, 0.5))} ${f2(first.p)}`;
  for (let i = 0; i < nTeeth; i++) {
    const d0 = skip + i * step;
    const d1 = d0 + step;
    // the point of the tooth sits toward the leaf's tip end of its run
    const toward = (d0 + d1) / 2 < half ? 0.68 : 0.32;
    const tipAt = at(d0 + step * toward);
    const depth = L * (0.03 + r() * 0.012) * (0.75 + 0.25 * Math.sin((Math.PI * (d0 + step / 2)) / total));
    const tip = add(tipAt.p, mul(tipAt.n, depth));
    const v1 = at(d1).p;
    const bulge = at(d0 + step * (toward < 0.5 ? 0.66 : 0.34));
    if (toward > 0.5) {
      // a long, gently rounded edge up to the point, then a short one back
      d += `Q${f2(add(lerp(at(d0).p, tip, 0.5), mul(tipAt.n, depth * 0.25)))} ${f2(tip)}L${f2(v1)}`;
    } else {
      d += `L${f2(tip)}Q${f2(add(lerp(tip, v1, 0.5), mul(bulge.n, depth * 0.25)))} ${f2(v1)}`;
    }
  }
  const last = at(total - skip).p;
  d += `Q${f2(lerp(last, notch, 0.5))} ${f2(notch)}Z`;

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
  const strokes = Math.round(nTeeth * (simple ? 1.8 : 3));
  const into = lerp(B, C, 0.35);
  for (let i = 0; i < strokes; i++) {
    const t = (i + 0.5) / strokes;
    const dd = shade > 0 ? skip + t * (half - skip) : total - skip - t * (half - skip);
    const { p } = at(dd);
    const inward = lerp(p, into, 0.18 + 0.24 * (1 - t) + r() * 0.05);
    h += line(lerp(p, inward, 0.08), inward);
    if (!simple && L > 60 && t > 0.15 && t < 0.75 && i % 2) {
      const q = lerp(p, into, 0.1);
      const along2 = at(dd + (shade > 0 ? 1 : -1) * L * 0.07).p;
      const q2 = lerp(along2, into, 0.2);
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
  for (let dd = node * 0.55; dd < end; dd += node * (0.88 + r() * 0.24), k++, side = -side as 1 | -1) {
    const { pt, deg } = along(path, dd);
    const t = dd / end;
    if (!o.bare?.includes(k)) {
      const L = L0 * (1 - 0.38 * t) * (0.78 + r() * 0.36);
      const a = deg + side * (54 + (o.splay ?? 0) + (r() - 0.5) * 34);
      // some leaves are turned a little away from us, so they look narrower; some show their other side
      leaves += place(muscadineLeaf(L, pen, seed * 13 + k, side, r() < 0.45 ? 0.68 + r() * 0.24 : 1, o.simple), pt[0], pt[1], toward(a), 1, r() < 0.3);
      o.onLeaf?.(add(pt, mul(dir(a), L * 0.7)), L, a);
    }
    if (o.grapes?.includes(k)) {
      // the bunch leaves the vine opposite the leaf on a short stalk, then hangs
      const out = deg - side * 70;
      const ped = L0 * (0.18 + r() * 0.08);
      const p1 = add(pt, mul(dir(out), ped));
      const p2 = add(p1, [0, ped * 0.6]);
      grapes += new Plate(pen).lines(spline([pt, lerp(pt, p1, 0.6), p1, p2]), 0.8).toString();
      grapes += place(grapeCluster(o.cluster ?? 64, pen, seed * 7 + k, 9 + Math.round(r() * 4)), p2[0], p2[1], (r() - 0.5) * 16);
    } else {
      tendrils += place(tendril(L0 * (0.55 + r() * 0.2), 1.8 + r() * 0.6, pen, seed + k * 5), pt[0], pt[1], deg - side * (38 + r() * 18), 1, side > 0);
    }
  }
  // two small new leaves just short of the curl
  const tip = along(path, path.total - L0 * 0.45);
  for (const s of [1, -1] as const) leaves += place(muscadineLeaf(L0 * 0.26, pen, seed + 90 + s, s, 1, true), tip.pt[0], tip.pt[1], toward(tip.deg + s * 50));
  return stem + tendrils + leaves + grapes;
}
