import { AdditiveBlending, BoxGeometry, BufferAttribute, CanvasTexture, Color, CustomBlending, CylinderGeometry, DoubleSide, Euler, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Matrix4, Mesh, OneFactor, OrthographicCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial, SrcAlphaFactor, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, WebGLRenderTarget, CatmullRomCurve3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HEADS, LIGHT, NOISE, WALL, shared } from './light.js';
// One original room. The ideas come from Singapore superclubs: a huge screen behind the DJ, a light rig that hangs
// over the floor, balconies wrapped in light, a slide and a wheel. No venue's name, logo or artwork is used.
export const STAGE = 1.15;
export const at = (p, r = [0, 0, 0]) => new Matrix4().compose(new Vector3(...p), new Quaternion().setFromEuler(new Euler(...r)), new Vector3(1, 1, 1));
/** Collects parts, so the whole room is two draw calls: things that are lit, and things that glow. */
export class Parts {
 solid = [];
 glow = [];
 push(list, g, m, data) {
  const part = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m);
  const n = part.getAttribute('position').count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++)
   a.set(data, i * 4);
  part.setAttribute('aMat', new BufferAttribute(a, 4));
  list.push(part);
 }
 add(g, m, colour, rough = 0.7) { const c = new Color(colour); this.push(this.solid, g, m, [c.r, c.g, c.b, rough]); }
 /** tone: 0 first colour, 1 second colour, 2 warm white. run: how much the light chases along the part. */
 light(g, m, tone, power = 2, run = 0) { this.push(this.glow, g, m, [tone, power, run, 0]); }
 box(size, p, colour, rough = 0.7, r) { this.add(new BoxGeometry(...size), at(p, r), colour, rough); }
 soft(size, p, colour, rough = 0.6, r) { this.add(new RoundedBoxGeometry(...size, 2, Math.min(...size) * 0.22), at(p, r), colour, rough); }
 bar(size, p, tone, power = 2, run = 0, r) { this.light(new BoxGeometry(...size), at(p, r), tone, power, run); }
 /** A square lattice girder, the kind that carries stage lights. */
 truss(a, b, w = 0.32) {
  const length = a.distanceTo(b), m = new Matrix4().lookAt(a, b, Math.abs(b.y - a.y) > length * 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).setPosition(a.clone().lerp(b, 0.5));
  const rod = (g, p, r) => this.add(g, m.clone().multiply(at(p, r)), '#3a3d44', 0.35);
  const chord = new CylinderGeometry(0.025, 0.025, length, 5), h = w / 2;
  for (const [x, y] of [[-h, -h], [h, -h], [-h, h], [h, h]])
   rod(chord, [x, y, 0], [Math.PI / 2, 0, 0]);
  const n = Math.round(length / 0.5), step = length / n, angle = Math.atan2(step, w), brace = new CylinderGeometry(0.012, 0.012, Math.hypot(w, step), 4);
  for (let i = 0; i < n; i++) {
   const z = -length / 2 + (i + 0.5) * step, s = i % 2 ? 1 : -1;
   rod(brace, [h, 0, z], [s * angle, 0, 0]);
   rod(brace, [-h, 0, z], [s * angle, 0, 0]);
   rod(brace, [0, -h, z], [Math.PI / 2, 0, s * (Math.PI / 2 - angle)]);
  }
 }
 build(mirror = false) {
  const group = new Group();
  if (this.solid.length)
   group.add(new Mesh(mergeGeometries(this.solid), solidMaterial));
  if (this.glow.length) {
   const g = mergeGeometries(this.glow);
   group.add(new Mesh(g, glowMaterial(0)));
   if (mirror)
    group.add(new Mesh(g, glowMaterial(1)));
  }
  for (const m of group.children)
   m.frustumCulled = false;
  return group;
 }
}
const solidMaterial = new ShaderMaterial({
 uniforms: shared, side: DoubleSide,
 vertexShader: `attribute vec4 aMat; varying vec3 vP, vN; varying vec4 vM;
 void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; vM = aMat; gl_Position = projectionMatrix * viewMatrix * p; }`,
 fragmentShader: `${LIGHT}${NOISE} varying vec3 vP, vN; varying vec4 vM;
 void main() {
   vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N, V) < 0.) N = -N;
   vec2 s = abs(N.x) > .7 ? vP.zy : abs(N.y) > .7 ? vP.xz : vP.xy;
   float wear = noise(s * 1.7) * .5 + noise(s * 9.) * .3 + noise(s * 41.) * .2;
   gl_FragColor = vec4(haze(shade(vP, N, V, vM.rgb * (.65 + .7 * wear), clamp(vM.a + (wear - .5) * .3, .1, 1.)), vP), 1.);
 }`,
});
const glowMaterial = (mirror) => new ShaderMaterial({
 uniforms: { ...shared, uMirror: { value: mirror } }, side: DoubleSide,
 vertexShader: `uniform float uMirror; attribute vec4 aMat; varying vec3 vP; varying vec4 vM;
 void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vM = aMat; if (uMirror > .5) p.y = -p.y; gl_Position = projectionMatrix * viewMatrix * p; }`,
 fragmentShader: `${LIGHT} uniform float uMirror; varying vec3 vP; varying vec4 vM;
 void main() {
   if (uMirror > .5 && uScene < .5 && (vP.z - 15.) * (cameraPosition.z - 15.) < 0.) discard; // The back wall hides these.
   vec3 c = vM.x > 1.5 ? vec3(1., .62, .3) : mix(uA, uB, vM.x) * (.04 + uLights);
   float chase = .5 + .5 * sin((vP.z + vP.y * .7 + abs(vP.x) * .5) * .9 + uBeat * 1.5708);
   c = c * vM.y * mix(1., .18 + 1.1 * chase * chase, vM.z) + vM.y * .06;
   gl_FragColor = vec4(haze(c, vP) * (uMirror > .5 ? .35 : 1.), 1.);
 }`,
});
/** What the big screen shows. Drawn to a small texture that also feeds the booth panel and the floor reflection. */
class Screen {
 target = new WebGLRenderTarget(960, 422, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, samples: 4 });
 canvas = Object.assign(document.createElement('canvas'), { width: 1440, height: 634 });
 text = new CanvasTexture(this.canvas);
 scene = new Scene();
 camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
 shown = '';
 material = new ShaderMaterial({
  uniforms: { ...shared, uText: { value: this.text } }, depthTest: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D uText; uniform vec3 uA, uB; uniform float uTime, uBeat, uKick, uScreen; varying vec2 vUv; ${NOISE}
   vec3 tunnel(vec2 p) { float r = length(p * vec2(1., 1.25)), a = atan(p.y, p.x), z = .55 / (r + .05) + uBeat * .25;
  float ring = smoothstep(.12, .0, abs(fract(z) - .5)), spoke = smoothstep(.96, 1., cos(a * 12. + z * .6));
  return (mix(uA, uB, .5 + .5 * sin(z * 1.6)) * (ring + spoke * .5)) * smoothstep(.04, .5, r); }
   vec3 bars(vec2 p) { float n = floor((p.x + 2.3) * 11.), h = .1 + .75 * noise(vec2(n * .43, uBeat * .8)) * (.75 + .25 * uKick);
  float y = abs(p.y), cell = step(.18, fract((p.x + 2.3) * 11.)) * step(.25, fract(y * 17.));
  return mix(uB, uA, y / .8) * cell * step(y, h) * 1.1; }
   vec3 silk(vec2 p) { float v = 0.; for (int i = 0; i < 5; i++) { float f = float(i);
    float y = p.y + .55 * (noise(vec2(p.x * 1.1 + f * 3.1, uTime * .16 + f)) - .5) * 2.; v += .016 / (abs(y - (f - 2.) * .13) + .012); }
  return mix(uA, uB, clamp(.5 + p.x * .3 + p.y * .4, 0., 1.)) * min(v * .55, 1.4); }
   vec3 city(vec2 p) { float c = 0.; vec3 o = mix(uA * .5, uB * .12, smoothstep(-.6, .9, p.y)) * .7;
  for (int l = 0; l < 3; l++) { float f = float(l), x = p.x * (5. - f) + uTime * .05 * (f + 1.) + f * 17., n = floor(x), h = -.55 + (.95 - f * .24) * hash(vec2(n, f + 2.));
    vec2 w = vec2(fract(x) * 6., p.y * (26. - f * 5.)); float in_ = step(p.y, h) * step(.06, fract(x));
    float lit = step(.62, hash(floor(w) + n * 7. + f)) * step(.3, fract(w.x)) * step(.35, fract(w.y));
    o = mix(o, mix(uB, vec3(1., .75, .45), hash(floor(w) + 3.)) * lit * (.35 + f * .25), in_); }
  return o; }
   vec3 show(float n, vec2 p) { n = mod(n, 4.); return n < .5 ? tunnel(p) : n < 1.5 ? bars(p) : n < 2.5 ? city(p) : silk(p); }
   void main() { vec2 p = (vUv * 2. - 1.) * vec2(2.27, 1.); float k = uBeat / 32., f = floor(k);
  vec3 c = mix(show(f, p), show(f + 1., p), smoothstep(.94, 1., k - f));
  vec4 t = texture2D(uText, vUv);
  gl_FragColor = vec4(mix(c * .68 * (1. - .55 * smoothstep(1.1, .2, length(p * vec2(.6, 1.5)))), t.rgb * .62, t.a) * uScreen, 1.); }`,
 });
 constructor() { this.text.colorSpace = SRGBColorSpace; this.scene.add(new Mesh(new PlaneGeometry(2, 2), this.material)); this.write('', '', []); }
 render(renderer) { renderer.setRenderTarget(this.target); renderer.render(this.scene, this.camera); renderer.setRenderTarget(null); }
 write(title, artist, covers) {
  const key = title + artist + covers[0];
  if (key === this.shown)
   return;
  this.shown = key;
  const c = this.canvas.getContext('2d'), { width: w, height: h } = this.canvas;
  const draw = (cover) => {
   if (this.shown !== key)
    return;
   c.clearRect(0, 0, w, h);
   const size = 330, left = cover ? 120 + size + 60 : 120, room = w - left - 100;
   c.textBaseline = 'alphabetic';
   c.fillStyle = '#fff';
   c.shadowColor = '#000';
   c.shadowBlur = 40;
   if (cover) {
    c.fillRect(114, (h - size) / 2 - 6, size + 12, size + 12);
    c.drawImage(cover, 120, (h - size) / 2, size, size);
   }
   c.textAlign = cover ? 'left' : 'center';
   const x = cover ? left : w / 2, font = (px, weight) => { c.font = `${weight} ${px}px 'Space Grotesk Variable', sans-serif`; };
   // Two lines at most; shrinks until the title fits.
   let lines = [], px = 120;
   for (; px > 48; px -= 8) {
    font(px, 700);
    lines = [''];
    for (const word of (title || 'Phase').split(/\s+/)) {
     const last = lines.at(-1), next = last ? `${last} ${word}` : word;
     if (c.measureText(next).width > room && last)
      lines.push(word);
     else
      lines[lines.length - 1] = next;
    }
    if (lines.length < 3 && lines.every((l) => c.measureText(l).width <= room))
     break;
   }
   lines = lines.slice(0, 2);
   const top = h / 2 - (lines.length - 1) * px * 0.5 + (artist ? 0 : px * 0.35);
   lines.forEach((l, i) => c.fillText(l, x, top + i * px, room));
   font(54, 500);
   c.fillStyle = '#e8e2f4';
   c.fillText(artist, x, top + (lines.length - 1) * px + 84, room);
   this.text.needsUpdate = true;
  };
  draw();
  void document.fonts.load("700 60px 'Space Grotesk Variable'").then(() => draw());
  const next = (i) => {
   if (!covers[i])
    return;
   const image = new Image();
   image.crossOrigin = 'anonymous';
   image.onload = () => draw(image);
   image.onerror = () => next(i + 1);
   image.src = covers[i];
  };
  next(0);
 }
}
const panel = (screen, w, h, crop, pitch, power) => new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
 uniforms: { ...shared, uWall: { value: screen.target.texture } },
 vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
 // Real screens are tiles of separate lamps: fine dots near, plain picture far away, thin seams between tiles.
 fragmentShader: `${LIGHT} uniform sampler2D uWall; varying vec2 vUv; varying vec3 vP;
 void main() {
   vec2 m = vUv * vec2(${w.toFixed(2)}, ${h.toFixed(2)}), dot_ = fract(m / ${pitch.toFixed(3)}) - .5;
   float blur = clamp(fwidth(m.x) / ${pitch.toFixed(3)} * 1.6, 0., 1.);
   vec3 c = pow(texture2D(uWall, vec2(${crop[0]}, ${crop[1]}) + vUv * vec2(${crop[2]}, ${crop[3]})).rgb, vec3(1.15)) * ${power.toFixed(2)};
   c *= mix(smoothstep(.5, .2, length(dot_)) * 2.2, 1., blur);
   vec2 seam = abs(fract(m / 1.0) - .5); c *= 1. - .22 * step(.494, max(seam.x, seam.y));
   gl_FragColor = vec4(haze(c + .006, vP), 1.);
 }`,
}));
const v3 = (x, y, z) => new Vector3(x, y, z);
export class Venue extends Group {
 screen = new Screen();
 hall = new Group();
 frame = new Group();
 rig = new Group();
 lift = 0;
 wheel = new Group();
 cabins = [];
 heads = [];
 beams;
 headAt = [];
 constructor() {
  super();
  const p = new Parts(), hall = new Parts(), black = '#0b0b0e', wall = '#17171c', metal = '#26272d';
  // Shell: ribs with light tubes between them, ducts and girders under a black ceiling.
  hall.box([30, 0.2, 30], [0, 11.4, 2], '#08080a');
  hall.box([30, 12, 0.3], [0, 6, -11.6], '#0d0d11');
  for (const s of [-1, 1])
   hall.box([12.4, 12, 0.3], [s * 8.8, 6, 15], wall); // Back wall, with a wide door to the terrace.
  hall.box([5.2, 8.5, 0.3], [0, 7.75, 15], wall);
  hall.bar([5.2, 0.07, 0.36], [0, 3.47, 15], 1, 2.4);
  for (const s of [-1, 1])
   hall.bar([0.07, 3.5, 0.36], [s * 2.57, 1.75, 15], s < 0 ? 0 : 1, 2.4);
  for (const s of [-1, 1]) {
   hall.box([0.3, 12, 30], [s * 13.6, 6, 2], wall, 0.8);
   for (let i = 0; i < 11; i++) {
    hall.box([0.5, 12, 0.35], [s * 13.3, 6, -10 + i * 2.4], metal, 0.45);
    if (i < 10)
     hall.bar([0.05, 5.2, 0.07], [s * 13.4, 8, -8.8 + i * 2.4], s < 0 ? 0 : 1, 1.7, 1);
   }
   hall.add(new CylinderGeometry(0.42, 0.42, 26, 14), at([s * 6.6, 10.4, 2], [Math.PI / 2, 0, 0]), '#2c2e33', 0.35);
   hall.truss(v3(s * 7.9, 9.3, -9), v3(s * 7.9, 9.3, 12));
   p.truss(v3(s * 8.05, 0, -9.2), v3(s * 8.05, 9.4, -9.2), 0.4);
   hall.truss(v3(s * 3, 9.8, -9), v3(s * 3, 9.8, 12), 0.26);
  }
  for (const z of [-4, 2, 8])
   hall.truss(v3(-13, 9.6, z), v3(13, 9.6, z), 0.4);
  p.truss(v3(-8.05, 9.4, -9.2), v3(8.05, 9.4, -9.2), 0.4);
  // Screen frame, stage and booth.
  const { width: W, height: H, y: Y, z: Z } = WALL;
  p.box([W + 0.5, H + 0.5, 0.35], [0, Y, Z - 0.25], black, 0.4);
  for (const s of [-1, 1])
   p.bar([0.06, H + 0.5, 0.06], [s * (W / 2 + 0.24), Y, Z], s < 0 ? 0 : 1, 2.2);
  p.box([W + 1.6, STAGE, 4.2], [0, STAGE / 2, -8.7], '#121216', 0.35);
  p.bar([W + 1.6, 0.05, 0.05], [0, STAGE - 0.02, -6.58], 1, 2.4, 0.7);
  for (let i = 0; i < 3; i++)
   for (const s of [-1, 1])
    p.box([1.5, 0.28 * (i + 1), 0.32], [s * 5.6, 0.14 * (i + 1), -6.42 + (2 - i) * 0.32], '#1b1b21', 0.5);
  const top = STAGE + 1.02;
  p.soft([5.2, 0.09, 1.05], [0, top, -7.35], '#141418', 0.25);
  p.box([5, 0.95, 0.8], [0, STAGE + 0.5, -7.4], black, 0.4);
  p.bar([5.24, 0.035, 0.035], [0, top - 0.06, -6.81], 0, 2.6);
  for (const x of [-1.35, -0.72, 0.72, 1.35]) { // Players, each with a platter and a small display.
   p.soft([0.5, 0.11, 0.62], [x, top + 0.1, -7.36], '#1d1e22', 0.3);
   p.add(new CylinderGeometry(0.17, 0.17, 0.03, 26), at([x, top + 0.17, -7.3]), '#0c0c0e', 0.2);
   p.light(new TorusGeometry(0.172, 0.006, 6, 30), at([x, top + 0.18, -7.3], [Math.PI / 2, 0, 0]), 1, 2.4);
   p.bar([0.3, 0.1, 0.01], [x, top + 0.23, -7.6], 1, 0.9, 0, [-0.7, 0, 0]);
  }
  p.soft([0.58, 0.14, 0.62], [0, top + 0.1, -7.36], '#232429', 0.35);
  for (let i = 0; i < 20; i++)
   p.bar([0.022, 0.012, 0.022], [-0.22 + (i % 5) * 0.11, top + 0.18, -7.58 + Math.floor(i / 5) * 0.11], i % 3 === 0 ? 2 : i % 2, 2);
  // Sound: stacks on the floor beside the stage and curved arrays from the roof.
  for (const s of [-1, 1]) {
   for (let i = 0; i < 4; i++)
    for (const k of [0, 1]) {
     const x = s * (6.75 + k * 1.12), y = 0.52 + i * 1.0, z = -5.75;
     p.soft([1.08, 0.96, 0.95], [x, y, z], '#101013', 0.55);
     p.add(new CylinderGeometry(0.4, 0.3, 0.1, 28, 1, true), at([x, y, z + 0.44], [Math.PI / 2, 0, 0]), '#26262b', 0.4);
     p.add(new CylinderGeometry(0.3, 0.12, 0.12, 24), at([x, y, z + 0.4], [Math.PI / 2, 0, 0]), '#17171a', 0.35);
     p.add(new TorusGeometry(0.41, 0.018, 6, 32), at([x, y, z + 0.49]), '#5c5e66', 0.25);
    }
   for (let i = 0; i < 9; i++)
    p.soft([1.25, 0.3, 0.6], [s * 6.1, 8.4 - i * 0.31, -5.4 - Math.max(0, i - 3) ** 2 * 0.02], '#141418', 0.45, [0.05 * Math.max(0, i - 2), 0, 0]);
  }
  // Balconies: light along the edge, glass and rail, sofas on top, a bar on the left and booths on the right below.
  for (const s of [-1, 1]) {
   hall.box([5, 0.35, 17.6], [s * 11.1, 4.1, 5], '#15151a', 0.6);
   hall.box([0.12, 0.62, 17.6], [s * 8.62, 4.1, 5], black, 0.3);
   for (const y of [3.9, 4.1, 4.3])
    hall.bar([0.05, 0.07, 17.6], [s * 8.55, y, 5], s < 0 ? 0 : 1, y === 4.1 ? 2.8 : 1.3, 1);
   hall.bar([5, 0.06, 0.06], [s * 11.1, 4.1, -3.83], s < 0 ? 0 : 1, 2.4, 1);
   hall.add(new CylinderGeometry(0.03, 0.03, 17.6, 8), at([s * 8.65, 5.35, 5], [Math.PI / 2, 0, 0]), '#8a8c94', 0.2);
   for (let i = 0; i < 12; i++)
    hall.box([0.03, 0.95, 0.05], [s * 8.65, 4.85, -3.6 + i * 1.56], '#70727a', 0.25);
   for (let i = 0; i < 4; i++) {
    hall.box([0.34, 4, 0.34], [s * 9.3, 2, -3 + i * 4.6], '#1c1c22', 0.4);
    hall.bar([0.04, 3.6, 0.04], [s * 9.11, 2, -2.82 + i * 4.6], s < 0 ? 0 : 1, 1.5, 0.6);
   }
  }
  hall.soft([0.9, 1.12, 9], [-10.4, 0.56, 3.4], '#1a1216', 0.3);
  hall.soft([1.15, 0.07, 9.2], [-10.35, 1.15, 3.4], '#3a2c2a', 0.15);
  hall.bar([0.04, 0.05, 9], [-9.93, 1.02, 3.4], 2, 1.6);
  for (let k = 0; k < 3; k++) {
   hall.box([0.35, 0.04, 9], [-13.1, 1.3 + k * 0.62, 3.4], '#2a2024', 0.3);
   hall.bar([0.03, 0.03, 9], [-13.2, 1.27 + k * 0.62, 3.4], 2, 1.5);
   for (let i = 0; i < 44; i++) {
    const r = (i * 7919 + k * 31) % 17, h = 0.26 + r * 0.008;
    hall.add(new CylinderGeometry(0.035, 0.045, h, 7), at([-13.05, 1.33 + k * 0.62 + h / 2, -0.95 + i * 0.2]), ['#a35a1e', '#3f7a52', '#c9b48a', '#7f2430', '#5a84a8'][r % 5], 0.12);
   }
  }
  for (let i = 0; i < 6; i++) {
   hall.add(new CylinderGeometry(0.2, 0.2, 0.08, 14), at([-9.5, 0.76, -0.2 + i * 1.45]), '#4b1f2c', 0.5);
   hall.add(new CylinderGeometry(0.025, 0.12, 0.74, 8), at([-9.5, 0.37, -0.2 + i * 1.45]), '#777a82', 0.2);
  }
  for (let i = 0; i < 3; i++) {
   const z = -1.4 + i * 3.9;
   hall.soft([0.75, 0.42, 3], [12.2, 0.28, z], '#4a1428', 0.45);
   hall.soft([0.28, 1.05, 3.1], [12.7, 0.62, z], '#3b0f20', 0.45);
   for (const s of [-1, 1])
    hall.soft([1.9, 0.42, 0.7], [11.3, 0.28, z + s * 1.45], '#4a1428', 0.45);
   hall.add(new CylinderGeometry(0.48, 0.48, 0.05, 24), at([11, 0.55, z]), '#101014', 0.12);
   hall.add(new CylinderGeometry(0.05, 0.05, 0.5, 8), at([11, 0.28, z]), '#777a82', 0.2);
   hall.light(new CylinderGeometry(0.05, 0.07, 0.16, 12), at([11, 0.66, z]), 2, 2.6);
  }
  // The slide: a lit tube that coils down on the left of the screen.
  const coil = new CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => v3(-10.7 + Math.cos(i * 0.47) * 1.55, 8.8 - i * 0.2, -7.6 + Math.sin(i * 0.47) * 1.55)));
  hall.add(new TubeGeometry(coil, 160, 0.42, 12), new Matrix4(), '#3b3e48', 0.18);
  hall.add(new CylinderGeometry(0.16, 0.16, 11, 12), at([-10.7, 5.5, -7.6]), metal, 0.3);
  for (const [k, tone] of [[0.43, 0], [-0.43, 1]])
   hall.light(new TubeGeometry(new CatmullRomCurve3(coil.points.map((q) => { const out = v3(q.x + 10.7, 0, q.z + 7.6).normalize(); return q.clone().addScaledVector(out, 0.2).add(v3(0, k * 0.88, 0)); })), 160, 0.03, 5), new Matrix4(), tone, 2.6, 0.8);
  this.add(p.build(true));
  this.hall.add(hall.build(true));
  this.add(this.hall);
  // Outside there is no roof, so the lights hang from a stage frame of their own.
  const frame = new Parts();
  for (const s of [-1, 1]) {
   frame.truss(v3(s * 7.9, 0, 7), v3(s * 7.9, 9.4, 7), 0.4);
   frame.truss(v3(s * 7.9, 9.4, -9.2), v3(s * 7.9, 9.4, 7), 0.4);
  }
  for (const z of [-0.6, 7])
   frame.truss(v3(-7.9, 9.4, z), v3(7.9, 9.4, z), 0.4);
  this.frame.add(frame.build());
  this.frame.visible = false;
  this.add(this.frame);
  // The wheel, right of the screen: cabins hang upright while it turns.
  const w = new Parts(), R = 3.1;
  for (const z of [-0.35, 0.35]) {
   w.add(new TorusGeometry(R, 0.05, 8, 72), at([0, 0, z]), '#6d7079', 0.25);
   w.light(new TorusGeometry(R + 0.07, 0.03, 6, 90), at([0, 0, z]), z < 0 ? 1 : 0, 2.6, 0.7);
   for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    w.add(new CylinderGeometry(0.025, 0.025, R, 6), at([Math.cos(a) * R / 2, Math.sin(a) * R / 2, z], [0, 0, a - Math.PI / 2]), '#6d7079', 0.25);
    w.bar([R * 0.8, 0.025, 0.025], [Math.cos(a) * R * 0.52, Math.sin(a) * R * 0.52, z * 1.12], i % 2, 1.7, 0.9, [0, 0, a]);
   }
  }
  w.add(new CylinderGeometry(0.22, 0.22, 1, 18), at([0, 0, 0], [Math.PI / 2, 0, 0]), '#8a8c94', 0.2);
  this.wheel.add(w.build(true));
  this.wheel.position.set(10.6, 4.35, -7.7);
  this.wheel.rotation.y = -0.35;
  this.hall.add(this.wheel);
  const cabin = new Parts();
  cabin.soft([0.8, 0.42, 0.62], [0, -0.62, 0], '#51525c', 0.25);
  cabin.soft([0.84, 0.08, 0.66], [0, -0.05, 0], '#51525c', 0.25);
  cabin.bar([0.7, 0.03, 0.5], [0, -0.1, 0], 2, 2.2);
  for (const x of [-0.37, 0.37])
   for (const z of [-0.28, 0.28])
    cabin.box([0.03, 0.5, 0.03], [x, -0.3, z], '#8a8c94', 0.25);
  for (let i = 0; i < 8; i++) {
   const c = i ? this.cabins[0].clone() : cabin.build();
   const a = (i * Math.PI) / 4;
   c.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
   this.cabins.push(c);
   this.wheel.add(c);
  }
  // The light rig over the floor: three rings of light that tilt and breathe.
  const r = new Parts();
  for (const [radius, y, tone] of [[4.4, 0, 0], [3.1, 0.35, 1], [1.8, 0.7, 0]]) {
   r.add(new TorusGeometry(radius, 0.13, 8, 80), at([0, y, 0], [Math.PI / 2, 0, 0]), '#202127', 0.35);
   r.light(new TorusGeometry(radius, 0.05, 6, 100), at([0, y - 0.13, 0], [Math.PI / 2, 0, 0]), tone, 3, 0.55);
   r.light(new TorusGeometry(radius + 0.13, 0.03, 6, 100), at([0, y, 0], [Math.PI / 2, 0, 0]), 1 - tone, 1.8, 0.8);
  }
  for (let i = 0; i < 8; i++) {
   const a = (i * Math.PI) / 4;
   r.box([2.9, 0.09, 0.09], [Math.cos(a) * 3.05, 0.35, Math.sin(a) * 3.05], '#33353c', 0.3, [0, -a, -0.27]);
   r.add(new CylinderGeometry(0.012, 0.012, 4, 4), at([Math.cos(a) * 4.4, 2, Math.sin(a) * 4.4]), '#55575f', 0.4);
  }
  this.rig.add(r.build(true));
  this.add(this.rig);
  const lamp = new Parts();
  lamp.soft([0.3, 0.3, 0.34], [0, 0, -0.08], '#15151a', 0.35);
  lamp.add(new CylinderGeometry(0.15, 0.13, 0.3, 16), at([0, 0, 0.16], [Math.PI / 2, 0, 0]), '#1d1e24', 0.3);
  lamp.light(new CylinderGeometry(0.115, 0.115, 0.02, 16), at([0, 0, 0.32], [Math.PI / 2, 0, 0]), 0.5, 5);
  const lampBody = lamp.build();
  for (let i = 0; i < HEADS + 4; i++) {
   const head = lampBody.clone();
   this.heads.push(head);
   this.add(head);
   const a = ((i + 0.5) * Math.PI) / 4;
   this.headAt.push(i < HEADS ? v3(Math.cos(a) * 4.4, -0.32, Math.sin(a) * 4.4) : v3([-6.9, -3.3, 3.3, 6.9][i - HEADS], STAGE + 0.25, -9.6));
  }
  const main = panel(this.screen, W, H, [0, 0, 1, 1], 0.05, 2.1);
  main.position.set(0, Y, Z);
  this.add(main);
  const front = panel(this.screen, 5, 0.92, [0.1, 0.02, 0.8, 0.2], 0.03, 1.9);
  front.position.set(0, STAGE + 0.48, -6.985);
  this.add(front);
  const floor = new Mesh(new PlaneGeometry(220, 220).rotateX(-Math.PI / 2), new ShaderMaterial({
   uniforms: { ...shared, uWall: { value: this.screen.target.texture } }, transparent: true, depthWrite: false,
   blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor, // colour + mirrored room * alpha
   vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
   fragmentShader: `${LIGHT}${NOISE} uniform sampler2D uWall; varying vec3 vP;
  void main() {
    bool deck = uScene < 1.5 || uScene > 3.5; float out_ = max(max(abs(vP.x) - 14., vP.z - 35.), -13. - vP.z);
    if (deck && out_ > 0.) discard;
    float wear = noise(vP.xz * 1.3) * .6 + noise(vP.xz * 7.) * .4;
    vec3 N = normalize(vec3((noise(vP.xz * 5.) - .5) * .035, 1., (noise(vP.xz * 5. + 40.) - .5) * .035)), V = normalize(cameraPosition - vP);
    vec2 tile = abs(fract(vP.xz / 1.2) - .5); float seam = smoothstep(.492, .498, max(tile.x, tile.y));
    vec3 c = shade(vP, N, V, vec3(.05, .048, .055) * (.6 + .8 * wear) * (1. - .6 * seam), .5 + .2 * wear);
    float wet = 1.;
    if (uScene < .5 && vP.z > 15.) { vec2 b = vec2(vP.x * 5., vP.z * .4 + floor(vP.x * 5.) * .37); // Timber boards on the terrace.
   c = shade(vP, N, V, vec3(.13, .075, .045) * (.55 + .7 * noise(vec2(b.x * 7., vP.z * 3.))) * smoothstep(.0, .06, fract(b.x)) * smoothstep(.0, .012, fract(b.y)), .6); wet = .25; }
    if (uScene > 1.5 && uScene < 2.5) { // Sand down to a calm sea.
   float shore = out_ + 1.5 * noise(vP.xz * .35) + .25 * sin(uTime * .5 + vP.x * .2), g = noise(vP.xz * 60.) * .4 + noise(vP.xz * 4.) * .6;
   vec3 n = normalize(vec3(noise(vP.xz * 3.) - noise(vP.xz * 3. + .3), .5, noise(vP.xz * 3. + 9.) - noise(vP.xz * 3. + 9.3)));
   vec2 w = vP.xz * .8 + uTime * vec2(.3, .5); vec3 wn = normalize(vec3(noise(w) - noise(w + .4), 3., noise(w + 7.) - noise(w + 7.4)));
   wn = normalize(mix(vec3(0, 1, 0), wn, 1. / (1. + length(cameraPosition.xz - vP.xz) * .06)));
   float sea = smoothstep(.6, 1.6, shore), foam = smoothstep(.35, .0, abs(shore - .9)) * noise(vP.xz * 6. + uTime);
   c = mix(shade(vP, n, V, vec3(.36, .27, .18) * (.6 + .6 * g) * mix(1., .45, smoothstep(-1., .6, shore)), .9), shade(vP, wn, V, vec3(.01, .05, .07), .15), sea) + foam * uSky * .8; N = mix(N, wn, sea); wet = sea * 1.6; }
    if (uScene > 2.5 && uScene < 3.5) { float g = noise(vP.xz * 2.) * .6 + noise(vP.xz * 23.) * .4; vec3 n = normalize(vec3(noise(vP.xz * 9.) - .5, 1.1, noise(vP.xz * 9. + 5.) - .5));
   c = shade(vP, n, V, mix(vec3(.05, .09, .03), vec3(.12, .08, .045), smoothstep(.35, .7, noise(vP.xz * .5))) * (.4 + g), .95); wet = 0.; }
    if (uScene > 3.5) { vec2 q = abs(fract(vP.xz / 2.4) - .5); float line = smoothstep(.485, .495, max(q.x, q.y)); c += line * mix(uA, uB, .5 + .5 * sin(vP.z * .4 - uBeat * .8)) * .45 * uLights; }
    float fresnel = .16 + .84 * pow(1. - max(V.y, 0.), 4.), shine = min(1., wet * fresnel * (1. - .45 * wear) * (1. - .7 * seam));
    vec3 R = reflect(-V, N); float t = (${Z.toFixed(1)} - vP.z) / min(R.z, -.001); vec3 hit = vP + R * t;
    vec2 uv = vec2(hit.x / ${W.toFixed(1)} + .5, (hit.y - ${(Y - H / 2).toFixed(2)}) / ${H.toFixed(1)}), edge = smoothstep(vec2(-.06), vec2(.05), uv) * smoothstep(vec2(1.06), vec2(.95), uv);
    c += textureLod(uWall, clamp(uv, 0., 1.), 2.2 + t * .12).rgb * edge.x * edge.y * step(R.z, 0.) * shine * 1.5;
    gl_FragColor = vec4(haze(c, vP), shine * .9);
  }`,
  }));
  floor.renderOrder = 1;
  this.add(floor);
  // Beams and lasers: soft strips that turn to face the camera, so the haze looks lit from inside.
  const quad = new InstancedBufferGeometry().copy(new PlaneGeometry(2, 1, 1, 1).translate(0, 0.5, 0));
  quad.instanceCount = HEADS + 4 + 28;
  for (const [name, n] of [['iFrom', 3], ['iTo', 3], ['iColour', 3], ['iWide', 2]])
   quad.setAttribute(name, new InstancedBufferAttribute(new Float32Array(quad.instanceCount * n), n));
  this.beams = new Mesh(quad, new ShaderMaterial({
   uniforms: shared, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
   vertexShader: `attribute vec3 iFrom, iTo, iColour; attribute vec2 iWide; varying vec2 vUv; varying vec3 vP, vC; varying float vThin;
  void main() { vUv = position.xy; vC = iColour; vThin = step(iWide.y, .05); vec3 p = mix(iFrom, iTo, vUv.y);
    vec3 side = normalize(cross(iTo - iFrom, cameraPosition - p)); float w = mix(iWide.x, iWide.y, vUv.y);
    if (vThin > .5) w = max(w, distance(p, cameraPosition) * .0011);
    vP = p + side * vUv.x * w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
   fragmentShader: `uniform float uTime, uSmoke; varying vec2 vUv; varying vec3 vP, vC; varying float vThin; ${NOISE}
  void main() { float x = vUv.x, a = exp(-x * x * 3.6) * max(1. - x * x, 0.);
    float smoke = .7 + uSmoke * 1.6 * noise(vP.xy * .9 + vec2(uTime * .14, vP.z * .7)) * noise(vP.zy * 1.9 - vec2(uTime * .2, 0.)) * 1.7;
    float fall = vThin > .5 ? .7 : pow(max(1. - vUv.y, 0.), 1.7) + .05 * (1. - vUv.y);
    gl_FragColor = vec4(vC * a * fall * smoke, 1.); }`,
  }));
  this.beams.frustumCulled = false;
  this.beams.renderOrder = 5;
  this.add(this.beams);
  // Floor smoke: a few soft sheets close to the ground, so it rolls around people's legs.
  this.smoke = new Group();
  const sheet = new PlaneGeometry(44, 44).rotateX(-Math.PI / 2), fog = new ShaderMaterial({
   uniforms: shared, transparent: true, depthWrite: false, side: DoubleSide,
   vertexShader: 'varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
   fragmentShader: `uniform vec3 uA, uB, uSky, uLed; uniform float uTime, uSmoke, uLights; varying vec3 vP; ${NOISE}
  void main() { vec2 p = vP.xz * .32 + vec2(uTime * .09, vP.y * 2.3 - uTime * .05);
    float n = noise(p + noise(p * 1.9 - uTime * .06) * 1.3) * .65 + noise(p * 3.1 + uTime * .08) * .35;
    float a = smoothstep(.15 + vP.y * .3, .7, n) * smoothstep(21., 9., length(vP.xz)) * (1. - vP.y * .6) * smoothstep(.4, 2.5, distance(vP, cameraPosition));
    vec3 c = vec3(.13) + uSky * .6 + mix(uA, uB, smoothstep(-8., 8., vP.x)) * .22 * uLights + uLed * .3;
    gl_FragColor = vec4(c, a * .5 * uSmoke); }`,
  });
  for (const y of [0.08, 0.22, 0.38, 0.56, 0.76, 1]) {
   const m = new Mesh(sheet, fog);
   m.position.y = y;
   m.renderOrder = 3;
   this.smoke.add(m);
  }
  this.add(this.smoke);
 }
 update(time, beat, lights, lasers) {
  this.smoke.visible = shared.uSmoke.value > .01;
  const A = shared.uA.value, B = shared.uB.value, g = this.beams.geometry, a = (n) => g.getAttribute(n);
  this.rig.position.set(0, 6.75 + this.lift + Math.sin(time * 0.21) * 0.45, -0.6);
  this.rig.rotation.set(Math.sin(time * 0.17) * 0.11, time * 0.05, Math.cos(time * 0.13) * 0.11);
  this.rig.updateMatrixWorld();
  this.wheel.rotation.z = time * 0.09;
  for (const c of this.cabins)
   c.rotation.z = -this.wheel.rotation.z;
  const from = new Vector3(), aim = new Vector3(), look = Math.floor(beat / 16) % 3, t = beat * Math.PI / 8;
  const put = (i, to, c, power, w0, w1) => {
   a('iFrom').setXYZ(i, from.x, from.y, from.z);
   a('iTo').setXYZ(i, to.x, to.y, to.z);
   a('iColour').setXYZ(i, c.r * power, c.g * power, c.b * power);
   a('iWide').setXY(i, w0, w1);
  };
  this.heads.forEach((head, i) => {
   const up = i >= HEADS, colour = i % 2 ? B : A;
   from.copy(this.headAt[i]);
   if (!up)
    from.applyMatrix4(this.rig.matrixWorld);
   const angle = ((i + 0.5) * Math.PI) / 4 + time * 0.05;
   if (up)
    aim.set((i - HEADS - 1.5) * 1.6 + Math.sin(t * 0.5 + i) * 5, 11, 1 + Math.cos(t * 0.5 + i * 2) * 4);
   else if (look === 0)
    aim.set(Math.cos(angle + t * 0.35) * 5.2, 0, -0.6 + Math.sin(angle + t * 0.35) * 4.4); // a slow turning crown
   else if (look === 1)
    aim.set(Math.sin(t * 0.6 + i * 0.8) * 6.5, 0, -0.4 + Math.cos(i * 2.4) * 4); // a wave from side to side
   else
    aim.set(Math.cos(angle) * (3.5 + 3 * Math.sin(t * 0.5)), 0, -0.6 + Math.sin(angle) * (3.5 + 3 * Math.sin(t * 0.5))); // open and close
   // Lamps turn at a real motor's speed, so a new look never jumps.
   const held = (head.userData.aim ??= aim.clone());
   held.lerp(aim, 0.035);
   head.position.copy(from);
   head.lookAt(held);
   const d = aim.subVectors(held, from), long = d.length();
   d.normalize();
   if (!up) {
    shared.uSpotP.value[i].copy(from);
    shared.uSpotD.value[i].copy(d);
    shared.uSpotC.value[i].copy(colour).multiplyScalar(1.4 * lights);
   }
   from.addScaledVector(d, 0.33);
   put(i, from.clone().addScaledVector(d, long), colour, (up ? 0.7 : 0.55) * lights, 0.11, up ? 0.85 : 1.05);
  });
  // Two laser fans cross in front of the screen. They start above the DJ and only climb, so they never reach a face.
  for (let i = 0; i < 28; i++) {
   const s = i < 14 ? -1 : 1, n = (i % 14) / 13;
   from.set(s * 7.2, 3.9, -8.6);
   aim.set(-s, 0.02 + n * (0.42 + 0.16 * Math.sin(t * 0.5 + s)), 0.22 + 0.16 * Math.sin(t * 0.25 + s)).setLength(20);
   put(HEADS + 4 + i, aim.add(from), s < 0 ? B : A, 2.2 * lasers, 0.016, 0.03);
  }
  for (const n of ['iFrom', 'iTo', 'iColour', 'iWide'])
   a(n).needsUpdate = true;
 }
}
