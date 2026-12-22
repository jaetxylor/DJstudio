import { NOISE } from './light.js';
/** Everything beyond the walkable world, painted on a far sphere. Below the horizon it repeats upside down, which the glossy floor and the sea use as their reflection. */
export const SKY = {
 vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
 fragmentShader: /* glsl */ `uniform float uScene, uTime; varying vec3 vD; ${NOISE}
 float cloud(vec2 p) { return noise(p) * .5 + noise(p * 2.1 + 3.) * .27 + noise(p * 4.3 + 7.) * .15 + noise(p * 9.1) * .08; }
 float stars(vec3 d, float much) { vec2 p = vec2(atan(d.x, d.z) * 40., asin(clamp(d.y, -1., 1.)) * 42.), i = floor(p), f = fract(p) - .5; float h = hash(i);
   vec2 o = vec2(hash(i + 7.), hash(i + 13.)) - .5; return step(1. - much, h) * smoothstep(.09, .0, length(f - o * .7)) * (.4 + 1.6 * hash(i + 3.)); }
 vec3 city(vec3 d, float y, float az) {
   vec3 c = mix(vec3(.075, .032, .05), vec3(.004, .005, .014), smoothstep(0., .35, y)) + stars(d, .05) * smoothstep(.15, .5, y) * .5;
   c = mix(c, vec3(.035, .018, .03), smoothstep(.45, .8, cloud(vec2(az * 3. + uTime * .004, y * 9.))) * .5 * smoothstep(.5, .1, y));
   for (int l = 0; l < 4; l++) { float f = float(l), x = az * (13. - f * 2.) + f * 5.3, n = floor(x), k = hash(vec2(n, f + 2.)), u = fract(x);
  float h = .045 + (.09 + f * .03) * k * k + .05 * step(.93, k), side = step(.05 + .12 * hash(vec2(n, 9.)), u) * step(u, .96);
  if (y < h && side > .5) { vec2 w = vec2(u * (22. - f * 2.5), y * (520. - f * 80.)); float lit = step(.6 + .25 * hash(vec2(n, 4.)), hash(floor(w) + n * 7. + f * 31.)) * step(.22, fract(w.x)) * step(.35, fract(w.y));
    vec3 lamp = mix(vec3(1., .72, .42), vec3(.6, .8, 1.), step(.6, hash(vec2(n, 21.))));
    c = mix(vec3(.028, .016, .026), vec3(.005, .005, .009), f / 3.) + lamp * lit * (.05 + f * .07) + lamp * .16 * smoothstep(.0035, .0, abs(y - h)) * step(.7, k); } }
   return c; }
 vec3 dusk(vec3 d, float y, float az) {
   float sun = max(dot(normalize(vec3(d.x, y, d.z)), normalize(vec3(.45, .045, 1.))), 0.);
   vec3 c = mix(vec3(.95, .33, .12), vec3(.32, .1, .22), smoothstep(0., .16, y)); c = mix(c, vec3(.035, .03, .1), smoothstep(.1, .6, y));
   c *= .16 + .42 * pow(sun, 2.5); c += vec3(1., .42, .14) * (pow(sun, 60.) * .16 + smoothstep(.9990, .9993, sun) * .9);
   float k = smoothstep(.45, .75, cloud(vec2(az * 2.5 + uTime * .003, y * 14.))) * smoothstep(.55, .08, y); c = mix(c, c * .5 + vec3(.13, .035, .04) * pow(sun, 3.), k);
   return c + stars(d, .07) * smoothstep(.25, .6, y); }
 vec3 woods(vec3 d, float y, float az) {
   vec3 c = mix(vec3(.05, .085, .11), vec3(.006, .012, .032), smoothstep(0., .6, y)) + stars(d, .12) * smoothstep(.12, .4, y);
   vec3 m = normalize(vec3(-.5, .42, .75)); float a = dot(d, m); c += vec3(.75, .85, 1.) * (smoothstep(.9990, .9993, a) * (1.2 + noise(d.xy * 60.) * .5) + pow(max(a, 0.), 200.) * .25);
   for (int l = 0; l < 3; l++) { float f = float(l), x = az * (22. - f * 6.) + f * 3., tip = abs(fract(x) - .5) * 2., h = .06 + f * .035 + .07 * hash(vec2(floor(x), f)) * (1. - tip) + .035 * (1. - tip);
  c = mix(c, vec3(.028, .05, .058) / (1. + f * 1.6), step(y, h)); }
   return c; }
 vec3 space(vec3 d, float az) {
   vec2 p = vec2(az * 1.2, d.y * 2.6); float n = cloud(p * 1.6 + 4.), m = cloud(p * 2.7 + n * 2.);
   vec3 c = vec3(.004, .004, .012) + vec3(.34, .08, .42) * pow(n, 3.) * m * 1.5 + vec3(.05, .24, .42) * pow(1. - n, 3.) * m * m * 2.2;
   c += stars(d, .3) * 1.2 + stars(d.zxy, .16) * .7;
   vec3 q = normalize(vec3(-.62, .3, .75)), u = normalize(cross(q, vec3(0, 1, 0))), v = cross(u, q); vec2 s = vec2(dot(d, u), dot(d, v)) / .27; float r = length(s);
   if (dot(d, q) > 0.) { vec2 g = mat2(.94, -.34, .34, .94) * s; float e = length(g * vec2(1., 4.2)), ring = smoothstep(1.3, 1.36, e) * smoothstep(2.05, 1.95, e) * (.35 + .65 * noise(vec2(e * 26., 1.)));
  if (r < 1.) { vec3 k = vec3(s, sqrt(1. - r * r)); float sun = max(dot(k, normalize(vec3(-.7, .45, .5))), 0.), band = noise(vec2(g.y * 7. + noise(g * 4.) * .7, 2.));
    c = mix(vec3(.75, .42, .25), vec3(.95, .74, .5), band) * (sun + .015) + vec3(.2, .3, .6) * pow(r, 8.) * sun; }
  else c += vec3(.35, .3, .5) * exp((1. - r) * 14.) * .25;
  if (r > 1. || g.y < 0.) c = mix(c, vec3(.7, .58, .48), ring * .75); }
   return c; }
 void main() { vec3 d = normalize(vD); float y = abs(d.y), az = atan(d.x, d.z);
   vec3 c = uScene < .5 && d.y < 0. ? vec3(0.) : uScene < 1.5 ? city(d, y, az) : uScene < 2.5 ? dusk(d, y, az) : uScene < 3.5 ? woods(d, y, az) : space(d, az);
   if (d.y < 0. && uScene < 3.5) c *= .4;
   gl_FragColor = vec4(c, 1.); }`,
};
