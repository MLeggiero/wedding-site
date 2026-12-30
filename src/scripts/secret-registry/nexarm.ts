// Hiwonder's NexArm, drawn in code. The joints, link lengths and limits come from
// the maker's own robot description (github.com/Hiwonder/NexArm, MIT); the shapes
// follow the product photos. It waters a seedling on the potting bench.
//
// Arm space, in metres: x points forward, y up, z to the side.
import * as THREE from 'three';
import { cyl, group, mesh, rbox, std } from './robots';

const BLACK = std('#45484a', 0.55, 0.15);
const PLATE = std('#62666a', 0.45, 0.25);
const RAIL = std('#34373a', 0.6, 0.15);
const STEEL = std('#c9ccd0', 0.3, 0.8);
const LABEL = std('#e9e9e4', 0.6);
const CAN = std('#868b5c', 0.42, 0.45);

/** joint origins, from the URDF */
const SHOULDER = 0.1104;
const ELBOW = { x: 0.0348, y: 0.22535 };
const WRIST = { x: 0.027316, y: -0.14239 };
const ROLL = 0.049832; // wrist to the gripper's roll joint
const JAWS = 0.066; // roll joint to the middle of the jaws
const LIMITS = { yaw: [-2.09, 2.09], q2: [-1.57, 1.0], q3: [-3.14, 0.3], q4: [-0.66, 1.57] } as const;

/** A flat plate cut to an outline in the x-y plane, `t` thick, centred on z. */
function plate(points: [number, number][], t: number, z: number, mat: THREE.Material, holes: [number, number][][] = []) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return mesh(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }), mat, [0, 0, z - t / 2]);
}

/** A square plan with cut corners, like the base. */
function chamfered(half: number, cut: number, h: number, y: number, mat: THREE.Material) {
  const a = half;
  const b = half - cut;
  const s = new THREE.Shape([[a, -b], [a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a], [b, -a]].map(([x, z]) => new THREE.Vector2(x, z)));
  const m = mesh(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }), mat, [0, y, 0], [-Math.PI / 2, 0, 0]);
  return m;
}

/** A servo: a dark block with a steel horn on both sides (its shafts run along z). */
function servo(w: number, h: number, d: number) {
  const g = new THREE.Group();
  g.add(mesh(rbox(w, h, d, 0.003), BLACK));
  g.add(mesh(rbox(w * 1.02, 0.0015, d * 1.02, 0.0005), PLATE, [0, h * 0.22, 0]));
  return g;
}
const horn = (z: number, r = 0.0085) => {
  const g = new THREE.Group();
  g.add(mesh(cyl(r, 0.003, 18), PLATE, [0, 0, z], [Math.PI / 2, 0, 0]));
  g.add(mesh(cyl(r * 0.36, 0.004, 12), STEEL, [0, 0, z], [Math.PI / 2, 0, 0]));
  return g;
};

/** The grooved aluminium profile of the two long links, between two points. */
function profile(a: [number, number], b: [number, number], w: number, d: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const g = group([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0]);
  g.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
  g.add(mesh(new THREE.BoxGeometry(w * 0.72, len, d * 0.72), RAIL));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(rbox(w * 0.36, len, d * 0.36, 0.0015), PLATE, [sx * w * 0.32, 0, sz * d * 0.32]));
  return g;
}

/** A little watering can, held by the upright bar of its handle. */
function wateringCan() {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.0045, 0.05, 12), CAN)); // the bar between the jaws
  for (const y of [-0.023, 0.023]) g.add(mesh(cyl(0.0045, 0.03, 12), CAN, [0.014, y, 0], [0, 0, Math.PI / 2]));
  const body = group([0.056, -0.004, 0]);
  body.add(mesh(new THREE.CylinderGeometry(0.029, 0.034, 0.066, 28, 1, true), CAN));
  body.add(mesh(new THREE.CircleGeometry(0.034, 28), CAN, [0, -0.033, 0], [Math.PI / 2, 0, 0]));
  body.add(mesh(new THREE.CircleGeometry(0.029, 28), RAIL, [0, 0.026, 0], [-Math.PI / 2, 0, 0])); // the opening
  for (const [y, r] of [[-0.033, 0.0345], [0.033, 0.0295]] as const) body.add(mesh(new THREE.TorusGeometry(r, 0.002, 8, 32), CAN, [0, y, 0], [Math.PI / 2, 0, 0]));
  g.add(body);
  // the spout rises from the foot of the can to a wide rose
  const from = new THREE.Vector3(0.084, -0.024, 0);
  const to = new THREE.Vector3(0.142, 0.034, 0);
  const dir = to.clone().sub(from);
  const spout = mesh(new THREE.CylinderGeometry(0.0045, 0.0085, dir.length(), 14), CAN);
  spout.position.copy(from).addScaledVector(dir, 0.5);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  spout.quaternion.copy(turn);
  const rose = mesh(new THREE.CylinderGeometry(0.0135, 0.005, 0.012, 18), CAN);
  rose.position.copy(to);
  rose.quaternion.copy(turn);
  g.add(spout, rose);
  const mouth = new THREE.Object3D();
  mouth.position.copy(to).addScaledVector(dir.normalize(), 0.007);
  g.add(mouth);
  return { can: g, mouth };
}

export interface NexPose {
  /** where the jaws go: how far forward of the base, and how high */
  out: number;
  up: number;
  /** base turn, and how far the gripper tips down from level */
  yaw: number;
  pitch: number;
}
export interface NexArm {
  root: THREE.Group;
  /** the watering can's rose, where the water comes out */
  mouth: THREE.Object3D;
  move: (p: NexPose) => void;
}

export function buildNexArm(): NexArm {
  const root = new THREE.Group();
  // base: a flange, the cut-cornered housing with its screws, and the steel bearing
  root.add(chamfered(0.0555, 0.018, 0.004, 0, PLATE));
  root.add(chamfered(0.049, 0.016, 0.046, 0.004, BLACK));
  root.add(chamfered(0.0505, 0.0165, 0.003, 0.05, PLATE));
  root.add(mesh(cyl(0.043, 0.008, 40), STEEL, [0, 0.057, 0]));
  for (let i = 0; i < 4; i++) {
    const face = group();
    face.rotation.y = (i * Math.PI) / 2;
    for (const x of [-0.026, 0.026]) for (const y of [0.012, 0.043]) face.add(mesh(cyl(0.0024, 0.002, 10), STEEL, [x, y, 0.0493], [Math.PI / 2, 0, 0]));
    for (const x of [-0.007, 0, 0.007]) face.add(mesh(cyl(0.0019, 0.001, 10), RAIL, [x, 0.028, 0.0492], [Math.PI / 2, 0, 0]));
    root.add(face);
  }

  // joint 1: the turntable, with the big shoulder servo standing on it
  const j1 = group([0, 0.061, 0]);
  root.add(j1);
  j1.add(mesh(cyl(0.05, 0.006, 40), PLATE, [0, 0.003, 0]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    j1.add(mesh(cyl(0.0028, 0.002, 10), STEEL, [Math.cos(a) * 0.043, 0.007, Math.sin(a) * 0.043]));
  }
  const s1 = servo(0.05, 0.05, 0.052);
  s1.position.set(0, 0.034, 0);
  j1.add(s1);
  for (const sz of [-1, 1]) for (const [y, w] of [[0.041, 0.016], [0.034, 0.024], [0.029, 0.02]] as const) j1.add(mesh(new THREE.BoxGeometry(w, 0.0022, 0.0006), LABEL, [-0.006, y, sz * 0.0263]));

  // joint 2: the shoulder yoke and the upper arm
  const j2 = group([0, SHOULDER - 0.061, 0]);
  j1.add(j2);
  for (const sz of [-1, 1]) {
    j2.add(plate([[-0.012, -0.012], [0.012, -0.012], [0.017, 0.018], [0.013, 0.036], [-0.013, 0.036], [-0.017, 0.018]], 0.003, sz * 0.031, PLATE));
    j2.add(horn(sz * 0.0335, 0.01));
  }
  j2.add(mesh(new THREE.BoxGeometry(0.026, 0.003, 0.065), PLATE, [0, 0.036, 0]));
  j2.add(profile([0, 0.037], [0, 0.198], 0.024, 0.036));
  for (const sz of [-1, 1]) {
    j2.add(
      plate([[-0.013, 0.178], [0.012, 0.178], [ELBOW.x + 0.011, ELBOW.y - 0.009], [ELBOW.x + 0.009, ELBOW.y + 0.011], [ELBOW.x - 0.01, ELBOW.y + 0.012], [-0.013, 0.205]], 0.003, sz * 0.0215, PLATE, [
        [[-0.006, 0.187], [0.009, 0.187], [0.02, 0.206], [-0.006, 0.202]],
      ]),
    );
  }

  // joint 3: the elbow servo and the forearm
  const j3 = group([ELBOW.x, ELBOW.y, 0]);
  j2.add(j3);
  const tilt = Math.atan2(WRIST.x, -WRIST.y); // the forearm's lean in the zero pose
  const elbow = servo(0.027, 0.045, 0.036);
  elbow.position.set(0.0055, -0.0135, 0);
  elbow.rotation.z = tilt;
  j3.add(elbow, horn(0.0235), horn(-0.0235));
  j3.add(profile([WRIST.x * 0.24, WRIST.y * 0.24], [WRIST.x * 0.82, WRIST.y * 0.82], 0.022, 0.032));

  // joint 4: the wrist servo and the bracket that carries the gripper
  const j4 = group([WRIST.x, WRIST.y, 0]);
  j3.add(j4);
  const wristServo = servo(0.025, 0.04, 0.034);
  wristServo.position.set(WRIST.x * 0.94, WRIST.y * 0.94, 0);
  wristServo.rotation.z = tilt;
  j3.add(wristServo);
  for (const sz of [-1, 1]) {
    j4.add(plate([[-0.009, -0.009], [0.006, -0.011], [0.036, -0.015], [0.036, 0.015], [0.006, 0.011], [-0.009, 0.009]], 0.003, sz * 0.0205, PLATE, [[[0.013, -0.007], [0.03, -0.01], [0.03, 0.006]]]));
    j4.add(horn(sz * 0.0225, 0.0075));
  }
  j4.add(mesh(rbox(0.018, 0.029, 0.038, 0.002), BLACK, [0.029, 0, 0]));
  j4.add(mesh(cyl(0.0125, 0.012, 24), STEEL, [ROLL - 0.006, 0, 0], [0, 0, Math.PI / 2]));

  // joint 5: the parallel gripper, two ribbed jaws on a steel rail
  const j5 = group([ROLL, 0, 0]);
  j4.add(j5);
  j5.add(mesh(rbox(0.02, 0.032, 0.036, 0.003), BLACK, [0.01, 0, 0]));
  j5.add(mesh(rbox(0.014, 0.03, 0.098, 0.002), PLATE, [0.027, 0, 0]));
  j5.add(mesh(new THREE.BoxGeometry(0.004, 0.007, 0.088), STEEL, [0.036, 0, 0]));
  for (const sz of [-1, 1]) {
    const jaw = group([JAWS, 0, sz * 0.0045]);
    const outline: [number, number][] = [[-0.03, 0], [0.018, 0], [0.018, 0.006], [-0.008, 0.026], [-0.03, 0.026]];
    // cut in plan (x forward, z to the side), then stood up
    const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -sz * z)));
    jaw.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), BLACK, [0, -0.015, 0], [-Math.PI / 2, 0, 0]));
    for (let i = 0; i < 4; i++) jaw.add(mesh(new THREE.BoxGeometry(0.0022, 0.0305, 0.002), PLATE, [-0.002 + i * 0.0055, 0, sz * 0.0005]));
    j5.add(jaw);
  }
  const { can, mouth } = wateringCan();
  can.position.set(JAWS + 0.006, 0, 0);
  j5.add(can);

  root.traverse((o) => (o.userData.robot = 'nexarm'));

  // Two-link reach for the shoulder and elbow, with the wrist holding the gripper's
  // tilt. Angles lean forward from upright, as in the robot's own description.
  const L1 = Math.hypot(ELBOW.x, ELBOW.y);
  const L2 = Math.hypot(WRIST.x, WRIST.y);
  const rest1 = Math.atan2(ELBOW.x, ELBOW.y);
  const rest2 = Math.atan2(WRIST.x, WRIST.y);
  const HAND = ROLL + JAWS;
  const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
  const move = ({ out, up, yaw, pitch }: NexPose) => {
    const u = out - HAND * Math.cos(pitch);
    const v = up + HAND * Math.sin(pitch) - SHOULDER;
    const d = clamp(Math.hypot(u, v), [L1 - L2 + 1e-3, L1 + L2 - 1e-3]);
    const lean = Math.atan2(u, v) - Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), [-1, 1]));
    const fore = lean + Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), [-1, 1]));
    const q2 = clamp(lean - rest1, LIMITS.q2);
    const q3 = clamp(fore - rest2 - q2, LIMITS.q3);
    const q4 = clamp(pitch - q2 - q3, LIMITS.q4);
    j1.rotation.y = clamp(yaw, LIMITS.yaw);
    j2.rotation.z = -q2;
    j3.rotation.z = -q3;
    j4.rotation.z = -q4;
  };
  return { root, mouth, move };
}
