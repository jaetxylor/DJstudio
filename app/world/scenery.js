import { CatmullRomCurve3, ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TubeGeometry, Vector3 } from 'three';
import { at, Parts } from './venue.js';
import { SPOTS } from './map.js';
const random = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
/** A sagging line of warm bulbs. */
function bulbs(p, a, b) {
 const line = new CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(new Vector3(0, -0.9, 0)), b]);
 p.add(new TubeGeometry(line, 16, 0.012, 4), at([0, 0, 0]), '#16161a');
 for (const q of line.getSpacedPoints(Math.round(a.distanceTo(b) / 0.9)).slice(1, -1))
  p.light(new SphereGeometry(0.045, 8, 6), at([q.x, q.y - 0.07, q.z]), 2, 1.1);
}
function lanterns(p, from, to) {
 const posts = [];
 for (let z = from; z <= to; z += 6.2)
  for (const s of [-1, 1]) {
   p.add(new CylinderGeometry(0.05, 0.07, 3.9, 8), at([s * 12.6, 1.95, z]), '#26262b', 0.4);
   posts.push(new Vector3(s * 12.6, 3.85, z));
  }
 for (let i = 0; i + 1 < posts.length; i += 2) {
  bulbs(p, posts[i], posts[i + 1]);
  if (i + 3 < posts.length)
   bulbs(p, posts[i], posts[i + 3]);
 }
}
/** Deck, glass rail, plants and seats: the club's own terrace and the rooftop share them. */
function terrace(p, from) {
 const long = 34.7 - from;
 for (const s of [-1, 1]) {
  p.box([0.08, 0.08, long], [s * 13.7, 1.15, from + long / 2], '#9a9ca4', 0.2);
  p.bar([0.04, 0.04, long], [s * 13.7, 0.06, from + long / 2], s < 0 ? 0 : 1, 2, 0.6);
  for (let z = from + 0.3; z < 34.7; z += 1.9)
   p.box([0.05, 1.15, 0.05], [s * 13.7, 0.58, z], '#7b7d85', 0.25);
 }
 p.box([27.4, 0.08, 0.08], [0, 1.15, 34.7], '#9a9ca4', 0.2);
 p.bar([27.4, 0.04, 0.04], [0, 0.06, 34.7], 0, 2, 0.6);
 for (let x = -13.7; x < 14; x += 1.957)
  p.box([0.05, 1.15, 0.05], [x, 0.58, 34.7], '#7b7d85', 0.25);
 SPOTS.planters.forEach(([x, z], i) => {
  p.soft([1.4, 0.7, 1.4], [x, 0.35, z], '#2b2c31', 0.6);
  p.bar([1.42, 0.03, 1.42], [x, 0.08, z], 2, 1.2);
  for (let k = 0; k < 26; k++) { // Long leaves that lean outwards.
   const a = k * 2.4, lean = 0.25 + random(k + i * 31) * 0.6, h = 1 + random(k * 3 + i) * 0.7;
   p.add(new ConeGeometry(0.07, h, 4).scale(1, 1, 0.25).translate(0, h / 2, 0), at([x + Math.cos(a) * 0.2, 0.65, z + Math.sin(a) * 0.2], [Math.sin(a) * lean, 0, -Math.cos(a) * lean]), k % 3 ? '#1f5a30' : '#2f7a3c', 0.5);
  }
 });
 SPOTS.lounges.forEach(([x, z]) => {
  const out = Math.sign(x);
  p.soft([0.85, 0.42, 1.8], [x + out * 1.1, 0.25, z], '#5a5662', 0.8);
  p.soft([0.25, 0.9, 1.8], [x + out * 1.5, 0.5, z], '#4a4652', 0.8);
  p.soft([0.85, 0.42, 0.85], [x - out * 1.1, 0.25, z], '#5a5662', 0.8);
  p.add(new CylinderGeometry(0.45, 0.45, 0.05, 24), at([x, 0.42, z]), '#15151a', 0.15);
  p.add(new CylinderGeometry(0.06, 0.2, 0.4, 10), at([x, 0.2, z]), '#70727a', 0.25);
  p.light(new CylinderGeometry(0.06, 0.08, 0.18, 12), at([x, 0.54, z]), 2, 2.8);
 });
 lanterns(p, Math.max(from + 1.6, 11.6), 34);
}
function fire(p) {
 for (const [x, z] of SPOTS.fire) {
  for (let i = 0; i < 11; i++) {
   const a = i * 0.571;
   p.add(new IcosahedronGeometry(0.2, 1), at([x + Math.cos(a) * 0.72, 0.1, z + Math.sin(a) * 0.72], [i, i * 2, 0]), '#4c4a4c', 0.9);
  }
  for (let i = 0; i < 5; i++)
   p.add(new CylinderGeometry(0.06, 0.07, 0.95, 7), at([x, 0.22, z], [1.15, i * 1.257, 0]), '#3a2415', 0.95);
  for (let i = 0; i < 9; i++)
   p.light(new ConeGeometry(0.1, 0.55 + random(i) * 0.5, 6), at([x + (random(i + 9) - 0.5) * 0.5, 0.5, z + (random(i + 19) - 0.5) * 0.5]), 2, 3.2);
  for (let i = 0; i < 6; i++) {
   const a = i * 1.047 + 0.3;
   p.add(new CylinderGeometry(0.2, 0.22, 1.5, 10), at([x + Math.cos(a) * 2.4, 0.2, z + Math.sin(a) * 2.4], [Math.PI / 2, 0, a]), '#4b3220', 0.95);
  }
 }
}
function palm(p, x, z, n) {
 const h = 4.6 + random(n) * 1.8, a = random(n + 5) * 6.28, lean = 0.7;
 const top = new Vector3(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
 p.add(new TubeGeometry(new CatmullRomCurve3([new Vector3(x, -0.1, z), new Vector3(x + Math.cos(a) * 0.1, h * 0.5, z + Math.sin(a) * 0.1), top]), 14, 0.13, 8), at([0, 0, 0]), '#6a5238', 0.95);
 for (let k = 0; k < 13; k++) { // A frond is a bent rib with leaflets on both sides.
  const turn = k * 0.4833 + n, reach = 2 + random(k + n * 7) * 0.6, drop = 0.5 + random(k * 5 + n) * 0.9, dir = new Vector3(Math.cos(turn), 0, Math.sin(turn));
  const rib = new CatmullRomCurve3([top, top.clone().addScaledVector(dir, reach * 0.5).add(new Vector3(0, 0.45, 0)), top.clone().addScaledVector(dir, reach).add(new Vector3(0, -drop, 0))]);
  p.add(new TubeGeometry(rib, 8, 0.02, 4), at([0, 0, 0]), '#3f6a2e', 0.7);
  for (let i = 2; i < 15; i++) {
   const q = rib.getPoint(i / 15), size = 0.8 * Math.sin((i / 15) * 2.6 + 0.4);
   for (const s of [-1, 1])
    p.add(new ConeGeometry(0.1, size, 3).scale(1, 1, 0.2).translate(0, -size / 2, 0), at([q.x, q.y, q.z], [0, -turn, 0]).multiply(at([0, 0, 0], [s * 1.0, 0, 0.5])), i % 2 ? '#2f6b34' : '#3d8040', 0.6);
  }
 }
 for (let i = 0; i < 4; i++)
  p.add(new SphereGeometry(0.13, 8, 6), at([top.x + Math.cos(i * 1.6) * 0.18, h - 0.15, top.z + Math.sin(i * 1.6) * 0.18]), '#5a3d1f', 0.8);
}
function pine(p, x, z, n, near) {
 const h = 7 + random(n) * 5, layers = near ? 17 : 5;
 p.add(new CylinderGeometry(0.09, 0.3, h, near ? 9 : 5), at([x, h / 2, z]), '#3b2a1c', 0.95);
 for (let k = 0; k < layers; k++) {
  const t = k / layers, y = 2.6 + t * (h - 2.6), r = (1 - t) * 1.9 + 0.35;
  if (!near) {
   p.add(new ConeGeometry(r, 2.2, 7), at([x, y, z], [0, k + n, 0]), k % 2 ? '#12301f' : '#173a24', 0.95);
   continue;
  }
  for (let i = 0; i < 16; i++) {
   const a = i * 0.3927 + k * 0.9, long = r * (0.75 + random(i + k * 17 + n) * 0.4), droop = 1.75 + random(i * 3 + k) * 0.25;
   p.add(new ConeGeometry(0.17, long, 4).scale(1, 1, 0.4).translate(0, long / 2, 0), at([x, y + random(i + k) * 0.3, z], [Math.sin(a) * droop, 0, -Math.cos(a) * droop]), ['#1a4229', '#143420', '#24502f'][i % 3], 0.95);
  }
 }
}
const builders = {
 club: (p) => terrace(p, 15.4),
 rooftop: (p) => terrace(p, -11),
 beach: (p) => {
  SPOTS.palms.forEach(([x, z], i) => palm(p, x, z, i + 1));
  fire(p);
  lanterns(p, 11.6, 34);
  for (let i = 0; i < 60; i++)
   p.add(new IcosahedronGeometry(0.05 + random(i) * 0.22, 1).scale(1, 0.6, 1), at([(random(i + 70) - 0.5) * 30, 0.02, random(i + 140) * 38 - 4]), '#8a8078', 0.9);
 },
 forest: (p) => {
  SPOTS.trees.forEach(([x, z], i) => pine(p, x, z, i + 1, true));
  fire(p);
  lanterns(p, 11.6, 34);
  for (let i = 0; i < 130; i++) {
   const a = i * 2.39996, r = 20 + random(i) * 26, x = Math.cos(a) * r, z = 12 + Math.sin(a) * r * 1.15;
   if (Math.abs(x) > 14.5 || z > 36 || z < -14)
    pine(p, x, z, i + 40, false);
  }
  for (let i = 0; i < 1500; i++) {
   const x = (random(i) - 0.5) * 32, z = random(i + 2000) * 44 - 5;
   if (z < 8 && Math.abs(x) < 8)
    continue;
   p.add(new ConeGeometry(0.03, 0.2 + random(i + 9) * 0.25, 3), at([x, 0.1, z], [(random(i + 3) - 0.5) * 0.7, i, 0]), i % 3 ? '#2b5a2c' : '#1f4524', 0.9);
  }
  for (let i = 0; i < 90; i++)
   p.light(new SphereGeometry(0.025, 5, 4), at([(random(i + 11) - 0.5) * 30, 0.5 + random(i + 31) * 3, 9 + random(i + 51) * 26]), 2, 4);
 },
 space: (p) => {
  for (const s of [-1, 1]) {
   p.bar([0.1, 0.1, 47], [s * 13.9, 0.05, 11.4], s < 0 ? 0 : 1, 2.6, 1);
   p.box([0.5, 1.2, 47], [s * 13.9, -0.65, 11.4], '#3a3d46', 0.3);
  }
  p.bar([27.8, 0.1, 0.1], [0, 0.05, 34.9], 0, 2.6, 1);
  p.box([28.2, 1.2, 0.5], [0, -0.65, 34.9], '#3a3d46', 0.3);
  SPOTS.crystals.forEach(([x, z], i) => {
   p.add(new CylinderGeometry(0.75, 0.95, 0.35, 6), at([x, 0.17, z]), '#4a4e59', 0.3);
   for (let k = 0; k < 6; k++) {
    const h = 0.8 + random(k + i * 9) * 1.6, a = k * 1.05;
    p.light(new OctahedronGeometry(0.18).scale(1, h / 0.36, 1), at([x + Math.cos(a) * 0.32, 0.3 + h * 0.45, z + Math.sin(a) * 0.32], [Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3]), (i + k) % 2, 0.8);
   }
  });
  for (let i = 0; i < 70; i++) {
   const a = i * 2.39996, r = 24 + random(i) * 40;
   p.add(new IcosahedronGeometry(0.4 + random(i + 5) ** 3 * 3.5, 1), at([Math.cos(a) * r, (random(i + 77) - 0.45) * 30, 12 + Math.sin(a) * r], [i, i * 3, 0]), '#5d5a63', 0.95);
  }
 },
};
export function scenery(scene) { const p = new Parts(); builders[scene](p); return p.build(true); }
