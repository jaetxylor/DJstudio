export const SCENES = ['club', 'rooftop', 'beach', 'forest', 'space'];
/** Walkable area in metres. The DJ stands at z = -8. */
export const WORLD = { x: [-13, 13], z: [-6, 34] };
// Room coordinates run from -1 to 1. New guests start at z = 0, which is the dance floor, so the two halves differ in length.
const FLOOR = 2;
export const toWorld = ({ x, z }) => ({ x: x * WORLD.x[1], z: FLOOR + z * (z < 0 ? FLOOR - WORLD.z[0] : WORLD.z[1] - FLOOR) });
export const toRoom = ({ x, z }) => ({ x: x / WORLD.x[1], z: (z - FLOOR) / (z < FLOOR ? FLOOR - WORLD.z[0] : WORLD.z[1] - FLOOR) });
/** Things people can walk around. The drawing code and the walls below both read these. */
export const SPOTS = {
 planters: [[-11.5, 18.5], [11.5, 18.5], [-11.5, 25], [11.5, 25], [-11.5, 31.5], [11.5, 31.5]],
 lounges: [[-6, 21], [6, 21], [-6, 28.5], [6, 28.5]],
 palms: [[-10, 3], [10.5, 5], [-8.5, 13], [9, 15], [-11, 21], [5.5, 25], [-4.5, 29], [11, 30]],
 trees: [[-10.5, 2], [10, 1], [-8.5, 10], [9.5, 11], [-11, 17], [4.5, 18], [-4, 22], [11, 22], [-9, 28], [7, 30]],
 fire: [[0, 24]],
 crystals: [[-10, 4], [10.5, 8], [-8, 16], [8.5, 19], [-10.5, 26], [4, 28], [11, 31]],
};
const round = (spots, r, top) => spots.map(([x, z]) => [x - r, x + r, z - r, z + r, top]);
const both = ([x0, x1, z0, z1, top, bottom]) => [[x0, x1, z0, z1, top, bottom], [-x1, -x0, z0, z1, top, bottom]];
const stage = [[-8.5, 8.5, -12, -5.5, 1.2], [-2.7, 2.7, -8, -6.8, 2.2], ...both([6.2, 8.5, -6.3, -5.2, 4.1])];
const terrace = [...round(SPOTS.planters, 0.75, 1.1), ...SPOTS.lounges.map(([x, z]) => [x - 1.6, x + 1.6, z - 0.9, z + 0.9, 0.9])];
const outdoors = [...stage, ...both([7.65, 8.15, 6.75, 7.25, 9])];
const BLOCKS = {
 club: [
  ...stage, ...terrace, ...both([13.3, 14, -12, 15, 12]), ...both([2.6, 14, 14.8, 15.2, 12]), [-2.6, 2.6, 14.8, 15.2, 12, 3.5], [-14, 14, -12, 15.2, 12, 11],
  ...both([8.5, 13.6, -3.9, 13.9, 5.4, 3.85]), ...[0, 1, 2, 3].flatMap((i) => both([9.1, 9.5, -3.2 + i * 4.6, -2.8 + i * 4.6, 4])),
  [-13.4, -12.9, -1.2, 8, 3.2], [-10.95, -9.75, -1.25, 8.05, 1.2], ...[-1.4, 2.5, 6.4].map((z) => [10.3, 13, z - 1.85, z + 1.85, 1.1]), [-12.4, -9, -9.4, -5.8, 9],
 ],
 rooftop: [...outdoors, ...terrace],
 beach: [...outdoors, ...round(SPOTS.palms, 0.25, 5), ...round(SPOTS.fire, 0.8, 0.6)],
 forest: [...outdoors, ...round(SPOTS.trees, 0.4, 9), ...round(SPOTS.fire, 0.8, 0.6)],
 space: [...outdoors, ...round(SPOTS.crystals, 0.7, 2.5)],
};
const inside = (b, x, z, r) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r;
/** True when a point in the air is inside something. Used by the camera. */
export const solid = (scene, p) => p.y < 0.25 || BLOCKS[scene].some((b) => p.y < b[4] && p.y > (b[5] ?? 0) && inside(b, p.x, p.z, 0.15));
const BODY = 0.3;
const free = (scene, x, z) => x >= WORLD.x[0] && x <= WORLD.x[1] && z >= WORLD.z[0] && z <= WORLD.z[1] && !BLOCKS[scene].some((b) => (b[5] ?? 0) < 1.9 && inside(b, x, z, BODY));
/** One step on foot. Sliding along a wall is allowed; walking into it is not. */
export function step(scene, from, dx, dz) {
 let { x, z } = from;
 // Someone who starts inside a thing (the DJ just changed the background) may always walk out.
 const stuck = !free(scene, x, z), ok = (x, z) => free(scene, x, z) || (stuck && x > WORLD.x[0] && x < WORLD.x[1] && z > WORLD.z[0] && z < WORLD.z[1]);
 if (ok(x + dx, z))
  x += dx;
 if (ok(x, z + dz))
  z += dz;
 return { x, z };
}
