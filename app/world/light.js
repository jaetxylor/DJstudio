import { Color, Vector3 } from 'three';
export const HEADS = 8;
export const WALL = { width: 15, height: 6.6, y: 5.2, z: -10.4 };
/** One set of lights for every material, changed once per frame. */
export const shared = {
 uTime: { value: 0 }, uBeat: { value: 0 }, uKick: { value: 0 },
 /** Position in SCENES. uSky is the light of the open sky, uAir how thick the haze is. */
 uScene: { value: 0 }, uSky: { value: new Color('#1b2140') }, uAir: { value: 1 },
 /** Strength of the show buttons: neon and wash, big screen, floor smoke. */
 uLights: { value: 1 }, uScreen: { value: 1 }, uSmoke: { value: 0 },
 uA: { value: new Color('#ff2d8a') }, uB: { value: new Color('#22c8ff') }, uLed: { value: new Color() },
 uSpotP: { value: Array.from({ length: HEADS }, () => new Vector3()) },
 uSpotD: { value: Array.from({ length: HEADS }, () => new Vector3(0, -1, 0)) },
 uSpotC: { value: Array.from({ length: HEADS }, () => new Color()) },
};
export const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
 return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }`;
export const LIGHT = /* glsl */ `
  uniform vec3 uA, uB, uLed, uSpotP[${HEADS}], uSpotD[${HEADS}], uSpotC[${HEADS}];
  uniform vec3 uSky;
  uniform float uTime, uBeat, uKick, uScene, uAir, uLights, uSmoke;
  vec3 lamp(vec3 L, vec3 light, vec3 N, vec3 V, vec3 alb, float rough, float wrap) {
 float d = max((dot(N, L) + wrap) / (1. + wrap), 0.), g = exp2(1. + 8. * (1. - rough));
 float s = pow(max(dot(N, normalize(L + V)), 0.), g) * (g + 2.) * .012 * step(0., dot(N, L));
 return light * (alb * d + s);
  }
  vec3 shade(vec3 P, vec3 N, vec3 V, vec3 alb, float rough) {
 vec3 c = alb * (uA + uB) * (.018 + .014 * N.y) + alb * uSky * (.55 + .45 * N.y) * (uScene < .5 ? smoothstep(12., 17., P.z) : 1.);
 vec3 q = vec3(clamp(P.x, -6.5, 6.5), clamp(P.y, 2.5, 7.5), ${WALL.z.toFixed(1)}) - P;
 float d2 = dot(q, q); vec3 L = q / sqrt(d2);
 c += lamp(L, uLed * 2.6 * max(-L.z, 0.) * 40. / (40. + d2), N, V, alb, rough, .35);
 q = vec3(-9., 7.5, 3.) - P; d2 = dot(q, q);
 c += lamp(q / sqrt(d2), uA * uLights * 34. / (24. + d2), N, V, alb, rough, .25);
 q = vec3(9., 7.5, 3.) - P; d2 = dot(q, q);
 c += lamp(q / sqrt(d2), uB * uLights * 34. / (24. + d2), N, V, alb, rough, .25);
 c += lamp(normalize(vec3(0., 6., 13.) - P), vec3(.34, .3, .32), N, V, alb, rough, .4);
 for (int i = 0; i < ${HEADS}; i++) {
   q = uSpotP[i] - P; d2 = dot(q, q); L = q / sqrt(d2);
   c += lamp(L, uSpotC[i] * smoothstep(.955, .99, dot(-L, uSpotD[i])) * 260. / (40. + d2), N, V, alb, rough, .1);
 }
 return c;
  }
  vec3 haze(vec3 c, vec3 P) {
 float d = distance(P, cameraPosition), side = smoothstep(-10., 10., P.x);
 return mix(c, mix(uA, uB, side) * .05 * uLights + uLed * .05 * smoothstep(8., -10., P.z), 1. - exp(-d * .026 * uAir));
  }`;
