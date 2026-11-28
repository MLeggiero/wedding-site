// The face of the invitation on the home page, after Ally & Mark's printed
// invitation: a dense engraved frame of native plants round the opening
// lines. Two muscadine vines climb the sides from the ground and arch over
// the top, hung with grapes; a magnolia hangs in the top-left corner and a
// dogwood spray in the top-right, jessamine runs along the top, and ferns,
// an azalea, a trillium, a maypop and mushrooms stand at the foot. Drawn in
// two shapes from one plan: wide for larger screens and tall for phones.
import { place, lod, magnoliaLeaf, magnoliaFlower, magnoliaBudTwig, dogwoodLeaf, christmasFern, sprig, type Pt } from './engrave';
import { PEN, sway, type Arrangement, type Sway } from './flora';
import { jessamineVine, dogwoodSpray, azaleaBranch, maypopVine, trilliumStanding } from './stems';
import { muscadineVine } from './muscadine';
import { ovalWreath, spiral } from './ornament';
import { morel, chanterelle } from './fungi';
import { bumblebee, fritillaryCaterpillar } from './insects';

interface FramePlan {
  w: number;
  h: number;
  /** the side columns' width and the canopy's depth (InvitationFace keeps its words inside these) */
  side: number;
  top: number;
  /** how big the plants are drawn (1 = the wide frame) */
  k: number;
  seed: number;
}

/** Where a vine climbs one side and arches over the top (left side; the right is mirrored). */
function climb(p: FramePlan, reach: number): Pt[] {
  const { w, h, side, top, k } = p;
  const x0 = side * 0.42;
  return [
    [x0 + 4 * k, h + 6],
    [x0 - 10 * k, h - h * 0.17],
    [x0 + 12 * k, h * 0.64],
    [x0 - 8 * k, h * 0.47],
    [x0 + 10 * k, h * 0.31],
    [x0, top * 1.45],
    [x0 + 46 * k, top * 0.66],
    [w * 0.2, top * 0.4],
    [w * reach * 0.8, top * 0.42],
    [w * reach, top * 0.6],
  ];
}

const mirrorPts = (pts: Pt[], w: number): Pt[] => pts.map(([x, y]) => [w - x, y]);

export interface Perch {
  at: [number, number];
  size: number;
  rot: number;
  tilt: [number, number];
}

function frame(p: FramePlan, perchNear: Pt): Arrangement & { perch: Perch } {
  const { w, h, side, top, k, seed: s } = p;
  const pen = PEN;
  const leaf = 86 * k;
  const sways: Sway[] = [
    // ferns and sprigs at the foot, swaying from where they stand
    sway(christmasFern(300 * k, pen, s + 1, 0.24), side * 0.72, h, 14, 320 * k, 1.4),
    sway(christmasFern(230 * k, pen, s + 2, -0.2), side * 0.25, h, -10, 250 * k, 1.8),
    sway(christmasFern(280 * k, pen, s + 3, -0.24), w - side * 0.7, h, -16, 300 * k, 1.5),
    sway(sprig(170 * k, pen, s + 4, 6), w - side * 0.22, h, 12, 190 * k, 2),
    // magnolia leaves fanning from the top-left corner
    ...[100, 128, 156, 184].map((a, i) => sway(magnoliaLeaf((150 + i * 10) * k, pen, s + 10 + i, i % 2 ? 1 : -1), 40 * k, 40 * k, a, 210 * k, 1.6)),
  ];
  // the page's one butterfly rests on the old vine's broad leaf nearest `perchNear`, near the top-left corner
  let perch: Perch = { at: perchNear, size: 130 * k, rot: -16, tilt: [26, -14] };
  let best = Infinity;
  const onLeaf = (m: Pt, L: number) => {
    const d = Math.hypot(m[0] - perchNear[0], m[1] - perchNear[1]);
    if (L > leaf * 0.55 && m[0] > leaf * 0.5 && m[1] > leaf * 0.5 && d < best) {
      best = d;
      perch = { at: [Math.round(m[0]), Math.round(m[1])], size: Math.round(130 * k), rot: -16, tilt: [26, -14] };
    }
  };
  // on the phone frame the leaves are always small: draw them with fewer teeth and veins
  const simple = k < 0.7;
  const vine = (pts: Pt[], sd: number, curlDir: 1 | -1, first: 1 | -1, grapes: number[], watch = false) =>
    muscadineVine(pts, pen, sd, { leaf, node: 66 * k, wood: 4.4 * k + 0.4, cluster: 62 * k, grapes, first, curl: curlDir, amp: 9 * k, wave: 180 * k, simple, onLeaf: watch ? onLeaf : undefined });
  // a younger shoot twining up beside each old vine, and curling in toward the words
  const shoot = (pts: Pt[], sd: number, curlDir: 1 | -1, first: 1 | -1, grapes: number[]) =>
    muscadineVine(pts, pen, sd, { leaf: leaf * 0.8, node: 54 * k, wood: 2.6 * k + 0.3, cluster: 52 * k, grapes, first, curl: curlDir, amp: 14 * k, wave: 150 * k, simple });
  const shootPts: Pt[] = [
    [side * 0.6, h + 6],
    [side * 0.78, h * 0.84],
    [side * 0.5, h * 0.7],
    [side * 0.8, h * 0.57],
    [side * 0.96, h * 0.49],
    [side * 0.92, h * 0.42],
  ];

  // a young vine coming up at the foot, between the words and the ground, sending a shoot each way
  const sprout = (dir: 1 | -1) =>
    muscadineVine(
      [[w / 2, h + 4], [w / 2 + dir * 26 * k, h - 44 * k], [w / 2 + dir * 100 * k, h - 74 * k], [w / 2 + dir * 180 * k, h - 54 * k], [w / 2 + dir * 236 * k, h - 84 * k]],
      pen,
      s + 80 + dir,
      { leaf: leaf * 0.6, node: 52 * k, wood: 2.4 * k + 0.3, first: dir, curl: dir > 0 ? -1 : 1, amp: 5 * k, wave: 120 * k, simple },
    );
  const left = climb(p, 0.4);
  const right = mirrorPts(climb(p, 0.38), w);
  let maypopFlower: Pt | undefined;
  let maypopLeaf: { b: Pt; d: number; L: number } | undefined;
  const parts = [
    // jessamine along the top, its trumpets hanging into the canopy
    jessamineVine([[w * 0.16, top * 0.22], [w * 0.3, top * 0.3], [w * 0.44, top * 0.18], [w * 0.56, top * 0.3]], pen, s + 20, { flowers: [2, 5, 8], out: 1, curl: 1, leaf: 40 * k, node: 50 * k, amp: 6 * k, trumpet: 54 * k }),
    jessamineVine([[w * 0.86, top * 0.16], [w * 0.72, top * 0.28], [w * 0.6, top * 0.2], [w * 0.5, top * 0.36]], pen, s + 21, { flowers: [3, 6], out: -1, curl: -1, leaf: 40 * k, node: 50 * k, amp: 6 * k, trumpet: 54 * k }),
    // the younger shoots, behind the old vines
    shoot(shootPts, s + 32, -1, -1, [3, 6]),
    shoot(mirrorPts(shootPts, w), s + 33, 1, 1, [2, 5]),
    // the two old muscadines, hung with grapes up the sides and along the top
    vine(left, s + 30, 1, 1, [2, 6, 9, 13, 16], true),
    vine(right, s + 31, -1, -1, [3, 7, 10, 14, 17]),
    sprout(-1),
    sprout(1),
    // the top-right corner: a dogwood spray reaching in from beyond the page
    dogwoodSpray([[w + 8, 2], [w - 56 * k, 26 * k], [w - 128 * k, 78 * k], [w - 214 * k, 112 * k], [w - 280 * k, 122 * k]], pen, s + 40, { leaves: [0.12, 0.42, 0.74], leaf: 88 * k, flower: 46 * k, side: [{ t: 0.56, side: 1 }] }),
    // the top-left corner: a magnolia in bloom, with a bud on its twig
    place(magnoliaBudTwig(70 * k, 110 * k, pen, s + 50, 0.1), 60 * k, 64 * k, 140),
    place(magnoliaLeaf(130 * k, pen, s + 51), 52 * k, 58 * k, 72),
    place(magnoliaFlower(92 * k, pen, s + 52), 64 * k, 66 * k),
    // at the foot of the left side: a flame azalea and a trillium, and morels
    azaleaBranch([[side * 1.05, h], [side * 1.12, h - 80 * k], [side * 1.28, h - 150 * k]], 74 * k, pen, s + 60),
    place(trilliumStanding(150 * k, pen, s + 61), side * 1.75, h),
    place(lod(morel(64 * k, pen, s + 62, 0.03), morel(64 * k, pen, s + 62, 0.03, true)), side * 2.15, h - 4),
    place(lod(morel(44 * k, pen, s + 63, -0.05), morel(44 * k, pen, s + 63, -0.05, true)), side * 2.32, h + 1),
    // at the foot of the right side: a maypop climbing toward the light, and chanterelles
    maypopVine([[w - side * 1.15, h], [w - side * 1.1, h - 90 * k], [w - side * 1.32, h - 170 * k], [w - side * 1.62, h - 220 * k]], pen, s + 70, {
      flowers: [1],
      flower: 44 * k,
      leaf: 86 * k,
      node: 80 * k,
      first: -1,
      onFlower: (c) => (maypopFlower = c),
      onLeaf: (b, d, L) => (maypopLeaf ??= { b, d, L }),
    }),
    place(lod(chanterelle(56 * k, pen, s + 71, 0.03), chanterelle(56 * k, pen, s + 71, 0.03, true)), w - side * 2.05, h - 4),
    place(lod(chanterelle(40 * k, pen, s + 72, -0.04), chanterelle(40 * k, pen, s + 72, -0.04, true)), w - side * 2.24, h + 1),
    place(dogwoodLeaf(70 * k, pen, s + 73, 1), w - side * 1.9, h, 64),
  ];
  // on the wide frame, a bumblebee comes in to the maypop flower and a gulf fritillary
  // caterpillar feeds on its first leaf (the maypop is its host plant); on a phone they would be specks
  if (!simple && maypopFlower) {
    const [fx, fy] = maypopFlower as Pt;
    parts.push(place(lod(bumblebee(42, pen, s + 74), bumblebee(42, pen, s + 74, true)), fx - 34, fy - 30, 24, 1, true));
  }
  if (!simple && maypopLeaf) {
    const { b, d, L } = maypopLeaf as { b: Pt; d: number; L: number };
    const at = (t: number): Pt => [b[0] + Math.cos((d * Math.PI) / 180) * L * t, b[1] + Math.sin((d * Math.PI) / 180) * L * t];
    const [cx, cy] = at(0.5);
    parts.push(place(lod(fritillaryCaterpillar(48, pen, s + 75), fritillaryCaterpillar(48, pen, s + 75, true)), cx, cy, d + 180));
  }
  // the phone frame is always shown small, where shading is left out anyway: leave it out of the file
  const markup = simple ? parts.join('').replace(/<path class="s"[^>]*\/>/g, '') : parts.join('');
  return { w, h, view: [0, 0, w, h], markup, sway: sways, stretch: true, perch };
}

const built = new Map<'wide' | 'tall', ReturnType<typeof frame>>();
function build(v: 'wide' | 'tall') {
  let a = built.get(v);
  if (!a) {
    a =
      v === 'wide'
        ? frame({ w: 1400, h: 880, side: 250, top: 170, k: 1, seed: 900 }, [360, 130])
        : frame({ w: 700, h: 1040, side: 74, top: 150, k: 0.56, seed: 940 }, [190, 96]);
    built.set(v, a);
  }
  return a;
}
/** The wide frame, for tablets and desktops. */
export const inviteWide = (): Arrangement => build('wide');
/** The tall frame, for phones. */
export const inviteTall = (): Arrangement => build('tall');
/** Where the page's one butterfly rests on each frame. */
export const invitePerch = (v: 'wide' | 'tall') => build(v).perch;

// ------------------------------------------------------------------ the keepsake: a photo in an oval wreath

export interface Medallion extends Arrangement {
  /** the oval window for the photo: centre and radii, in the drawing's units */
  window: { cx: number; cy: number; rx: number; ry: number };
}

/**
 * The photo's panel, after the invitation's reply card: the photo in an oval
 * wreathed in jessamine and, on wider screens, a muscadine on each side that
 * comes up beside the oval and scrolls out into two great curls, one above
 * the other, hung with grapes. On a phone the wreath stands alone.
 */
function medallion(wide: boolean): Medallion {
  const pen = PEN;
  const w = wide ? 1400 : 700;
  const h = wide ? 600 : 800;
  const cx = w / 2;
  const cy = wide ? 296 : 390;
  const rx = wide ? 196 : 252;
  const ry = wide ? 246 : 316;
  const k = wide ? 1 : 0.62;
  const parts: string[] = [];
  const s = wide ? 960 : 980;
  const leaf = 72 * k;
  const opts = (first: 1 | -1, curlDir: 1 | -1, grapes: number[]) =>
    ({ leaf, node: 42 * k, wood: 3.2 * k + 0.3, cluster: 54 * k, grapes, first, curl: curlDir, amp: 4 * k, wave: 140 * k, splay: -6 }) as const;
  if (wide) {
    for (const dir of [-1, 1] as const) {
      const X = (x: number) => cx + dir * (cx - x); // mirror the left side's plan to the right
      const root: Pt = [X(486), h + 6];
      // the lower vine runs out along the foot and winds up into a curl
      const lower: Pt[] = [root, [X(420), h - 52], [X(330), h - 86], ...spiral([X(244), 372], 124, 36, 90, dir < 0 ? 330 : -330, 16)];
      // the upper vine climbs beside the oval and turns out over the top into a curl
      const upper: Pt[] = [root, [X(446), h - 120], [X(430), 330], [X(422), 214], ...spiral([X(312), 178], 110, 30, dir < 0 ? 0 : 180, dir < 0 ? -330 : 330, 16)];
      // and a jessamine climbing from the outer foot into the top corner, as spring comes on
      const outer: Pt[] = [[X(92), h + 6], [X(70), h - 140], [X(96), h - 300], [X(150), h - 440], [X(236), h - 520], [X(330), h - 548]];
      parts.push(
        jessamineVine(outer, pen, s + 30 + dir, { flowers: [2, 5, 8, 11], out: dir < 0 ? -1 : 1, curl: dir < 0 ? 1 : -1, leaf: 40 * k, node: 46 * k, amp: 8 * k, wave: 150 * k, trumpet: 50 * k }),
        muscadineVine(lower, pen, s + 10 + dir, opts(-1, dir < 0 ? 1 : -1, [2, 5, 8])),
        muscadineVine(upper, pen, s + 20 + dir, opts(1, dir < 0 ? -1 : 1, [3, 7, 10])),
      );
    }
  }
  parts.push(ovalWreath([cx, cy], rx, ry, pen, s + 40, k));
  return { w, h, view: [0, 0, w, h], markup: parts.join(''), window: { cx, cy, rx, ry } };
}

const medallions = new Map<boolean, Medallion>();
const medallionOf = (wide: boolean) => {
  let m = medallions.get(wide);
  if (!m) medallions.set(wide, (m = medallion(wide)));
  return m;
};
export const keepsakeWide = (): Arrangement => medallionOf(true);
export const keepsakeTall = (): Arrangement => medallionOf(false);
/** The photo's oval window in each panel, in the drawing's units, with the drawing's size. */
export const keepsakeWindow = (v: 'wide' | 'tall') => {
  const m = medallionOf(v === 'wide');
  return { ...m.window, w: m.w, h: m.h };
};
