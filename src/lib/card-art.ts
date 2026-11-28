// The printed reply card's oval: the same engraved oval wreath as the photo on
// the home page (two fine rules, jessamine climbing each side from a dogwood
// twig, a dogwood blossom where the vines meet at the top), sized to hold the
// party's QR code with a clear margin all round.
import { ovalWreath } from './ornament';
import { PEN, type Arrangement } from './flora';

const W = 420;
const H = 452; // the twig at the oval's foot ends a little above this
/** the oval window, in the drawing's units */
export const REPLY_WINDOW = { cx: W / 2, cy: 246, rx: 150, ry: 172, w: W, h: H } as const;

export function replyOval(): Arrangement {
  const { cx, cy, rx, ry } = REPLY_WINDOW;
  return { w: W, h: H, view: [0, 0, W, H], markup: ovalWreath([cx, cy], rx, ry, PEN, 1203, 0.62) };
}
