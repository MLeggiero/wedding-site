// The photo frames' artwork on the inner pages: a fine double-ruled arch
// around the photo with engraved native plants. Drawn in one 1000×1300
// coordinate system as two layers (plants behind the photo; the frame and
// plants in front) that are written out as SVG files at build time (see
// lib/art.ts) and stacked around the photo by HeroFrame.astro.
import { place, magnoliaLeaf, magnoliaFlower, magnoliaBudTwig, dogwoodFlower, christmasFern, type Pt } from './engrave';
import { PEN, sway, type Arrangement } from './flora';
import { jessamineVine, azaleaBranch, dogwoodSpray } from './stems';

export const HERO_WINDOW = { left: 220, right: 780, top: 220, spring: 500, bottom: 1000, r: 280 };
export const HERO_BOX = { w: 1000, h: 1300 };
const W = HERO_WINDOW;
const arch = (off: number) =>
  `M${W.left - off},${W.bottom + off} V${W.spring} A${W.r + off},${W.r + off} 0 0 1 ${W.right + off},${W.spring} V${W.bottom + off} Z`;

/** The frame: two fine rules around the window. */
const rules = (p: number) => `<path d="${arch(10)}" fill="none" stroke-width="${p * 1.1}"/>` + `<path d="${arch(22)}" fill="none" stroke-width="${p * 0.55}"/>`;
/** A little dogwood at the keystone (drawn over the vine that runs across the top). */
const keystone = (p: number) => place(dogwoodFlower(26, p, 901), 500, W.top - 16);

/** Points on a circle round the arch's centre, at the given angles (degrees; 270 = the top). */
const onArch = (radius: number, ...degs: number[]): Pt[] =>
  degs.map((d) => [500 + Math.cos((d * Math.PI) / 180) * radius, W.spring + Math.sin((d * Math.PI) / 180) * radius]);

const VIEW: [number, number, number, number] = [-80, -40, 1160, 1420];

// --- the inner pages' lighter frame: a magnolia at the top-left with a
// jessamine vine over the arch, and a spray of azalea and dogwood at the foot
// of the right side with a fern climbing behind it
const archBackSway = (p: number) => [
  sway(christmasFern(340, p, 601, 0.16), 814, 1012, 4, 352, 1.1),
  ...[-30, -66, -102, -138].map((a, i) => sway(magnoliaLeaf(170 - i * 8, p, 602 + i, i % 2 ? 1 : -1), 240, 340, a, 194, 1.8)),
  ...[104, 146].map((a, i) => sway(magnoliaLeaf(140 - i * 12, p, 608 + i, i % 2 ? -1 : 1), 796, 1006, a, 168, 1.8)),
];

const archFrontArt = (p: number) =>
  [
    rules(p),
    jessamineVine(onArch(328, 216, 240, 264, 288, 312, 328), p, 611, { flowers: [2, 6], out: -1, curl: -1, leaf: 36, amp: 6, wave: 150 }),
    keystone(p),
    place(magnoliaBudTwig(78, 118, p, 614, 0.1), 236, 346, -14),
    place(magnoliaFlower(90, p, 613), 236, 346),
    dogwoodSpray([[810, 1022], [736, 1062], [648, 1078], [580, 1068]], p, 615, { leaves: [0.34, 0.68], leaf: 68, flower: 40 }),
    azaleaBranch([[810, 1018], [852, 1000], [898, 962]], 68, p, 617),
    place(magnoliaLeaf(112, p, 619, -1), 810, 1020, 128),
  ].join('');

/** The arch frame's view is symmetric about the window, so HeroFrame can mirror it. */
export function archBack(): Arrangement {
  return { w: 1000, h: 1300, view: VIEW, markup: '', sway: archBackSway(PEN) };
}
export function archFront(): Arrangement {
  return { w: 1000, h: 1300, view: VIEW, markup: archFrontArt(PEN) };
}
