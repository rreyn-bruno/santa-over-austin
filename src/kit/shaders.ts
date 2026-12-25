import * as THREE from 'three';

/**
 * Uniforms shared by every material in the world.
 *  - uFocus / uBend: the curved-world effect. Ground falls away with distance from
 *    the focus point, so the horizon, stars and moon stay on screen even though
 *    the camera looks down at the city.
 *  - uCut: a see-through tunnel from the camera to the sleigh so towers never hide Santa.
 */
export const shared = {
  uTime: { value: 0 },
  uFocus: { value: new THREE.Vector3() },
  uBend: { value: 0.00125 },
  uBendStart: { value: 45 },
  uCut: { value: new THREE.Vector3(0, 0, -1) }, // sleigh position in view space
  uCutRadius: { value: 0 },
  uGlow: { value: 1 }, // master brightness of lights
  uPixel: { value: 600 }, // point-size scale, set from drawing-buffer height and fov
  uFogColor: { value: new THREE.Color(0x101a30) },
  uFogRange: { value: new THREE.Vector2(170, 430) },
  /** Baked light from every lamp, bulb and lit window (engine/LightMap.ts), its placement, and its strength. */
  uLight: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) as THREE.Texture },
  uLightRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uLocal: { value: 1 },
};
shared.uLight.value.needsUpdate = true;

/** GLSL: call `bendWorld(worldPos)` after computing a world-space vec4. */
export const BEND_PARS = /* glsl */ `
uniform vec3 uFocus; uniform float uBend; uniform float uBendStart;
vec4 bendWorld(vec4 wp){
  float d = max(0.0, distance(wp.xz, uFocus.xz) - uBendStart);
  wp.y -= d * d * uBend;
  return wp;
}`;

/** GLSL fog that fades distant things into the violet horizon. Needs varying vFogD. */
export const FOG_PARS = /* glsl */ `
uniform vec3 uFogColor; uniform vec2 uFogRange; varying float vFogD;
float cityFog(){ return smoothstep(uFogRange.x, uFogRange.y, vFogD); }`;

/**
 * GLSL for the baked local light. `kitLocal(worldPos, worldNormal)` = light arriving there from lamps, bulbs and
 * windows, shaded from the side it really comes from. worldPos is the flat (un-bent) position.
 */
export const LIGHT_PARS = /* glsl */ `
uniform sampler2D uLight; uniform vec4 uLightRect; uniform float uLocal;
float kitLum(vec3 c){ return dot(c, vec3(0.3, 0.6, 0.1)); }
vec3 kitLocal(vec3 p, vec3 n){
  vec2 uv = (p.xz + n.xz * 1.1 - uLightRect.xy) * uLightRect.zw;
  vec4 c = texture2D(uLight, uv);
  float l = kitLum(c.rgb) + 1e-4;
  float lx = kitLum(texture2D(uLight, uv + vec2(1.6 * uLightRect.z, 0.0)).rgb), lz = kitLum(texture2D(uLight, uv + vec2(0.0, 1.6 * uLightRect.w)).rgb);
  float dy = c.a / l - p.y;                                  // how far above us the light sits
  vec3 d = normalize(vec3((lx - l) * 9.0 / (l + 0.02), dy + 0.4, (lz - l) * 9.0 / (l + 0.02)) + 1e-4);
  float wrap = clamp(dot(n, d) * 0.62 + 0.38, 0.20, 1.0);
  float k = l * l / (l + 0.10) / (1.0 + l * 0.55) / l;        // quick to fall away, slow to burn out: pools, not fog
  return c.rgb * k * vec3(1.06, 0.92, 0.74) * wrap * exp(-max(0.0, abs(dy) - 3.0) * 0.19) * uLocal;
}`;

/** JS mirror of bendWorld, for projecting world points to the screen. */
export function bendPoint(v: THREE.Vector3): THREE.Vector3 {
  const f = shared.uFocus.value;
  const d = Math.max(0, Math.hypot(v.x - f.x, v.z - f.z) - shared.uBendStart.value);
  v.y -= d * d * shared.uBend.value;
  return v;
}

/** Uniform bundle to spread into any custom ShaderMaterial. */
export const worldUniforms = () => ({
  uTime: shared.uTime, uFocus: shared.uFocus, uBend: shared.uBend, uBendStart: shared.uBendStart,
  uFogColor: shared.uFogColor, uFogRange: shared.uFogRange, uGlow: shared.uGlow, uPixel: shared.uPixel,
  uLight: shared.uLight, uLightRect: shared.uLightRect, uLocal: shared.uLocal,
});

/**
 * What a surface is made of. Stored per vertex (aFx.a) so a whole landmark is still one mesh and one draw call.
 * `window` is special: it is a lit or dark pane with a room behind it (see Builder.pane / Builder.windows).
 */
export const SURF = { plaster: 0, brick: 1, stone: 2, siding: 3, shingle: 4, wood: 5, metal: 6, window: 7, gloss: 8, foliage: 9, bark: 10, cloth: 11, fur: 12, plain: 13, needles: 14 } as const;
export type Surf = keyof typeof SURF;

const NOISE = /* glsl */ `
float kitHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float kitDither(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float kitN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(kitHash(i), kitHash(i + vec2(1, 0)), f.x), mix(kitHash(i + vec2(0, 1)), kitHash(i + vec2(1, 1)), f.x), f.y); }`;

/** Night surroundings as seen in glass and polished metal: dark sky, town glow low down. */
const ENV = /* glsl */ `
vec3 kitEnv(vec3 r){ return mix(vec3(0.082, 0.062, 0.048), vec3(0.020, 0.032, 0.062), smoothstep(-0.12, 0.30, r.y)) + vec3(0.9, 1.0, 1.2) * 0.9 * pow(max(0.0, dot(r, vec3(-0.62, 0.75, -0.21))), 260.0); }`;

/** Colour and relief for each SURF, from the point's place on its own model so nothing swims when it moves. */
const SURFACE = /* glsl */ `
  int sid = int(vFx.w * 17.0 + 0.5);
  float kitH = 0.0, gloss = 0.0, px = max(length(dFdx(vSP)), length(dFdy(vSP)));
  vec3 sn = normalize(vSN); bool flatTop = abs(sn.y) > 0.8;
  vec2 q = flatTop ? vSP.xz : vec2(dot(vSP.xz, normalize(vec2(-sn.z, sn.x) + 1e-5)), vSP.y / max(0.3, sqrt(1.0 - sn.y * sn.y)));
  float n1 = kitN(q * 0.55 + 3.7), n2 = kitN(q * 2.3), nf = kitN(q * 9.0) * (1.0 - smoothstep(0.05, 0.16, px));
  vec3 base = diffuseColor.rgb;
  #define FADE(s) (1.0 - smoothstep(0.22, 0.65, px / (s)))
  if (sid == 1 || sid == 2 || sid == 4) {
    vec2 sz = sid == 1 ? vec2(0.84, 0.30) : sid == 2 ? vec2(1.9, 0.92) : vec2(0.62, 0.46);
    float row = floor(q.y / sz.y), u = q.x / sz.x + 0.5 * mod(row, 2.0) + (sid == 4 ? kitHash(vec2(row, 2.0)) * 0.6 : 0.0), v = fract(q.y / sz.y), f = FADE(sz.y);
    float hh = kitHash(vec2(floor(u), row)); vec2 e = min(vec2(fract(u), v), 1.0 - vec2(fract(u), v)) * sz;
    float w = sid == 1 ? 0.035 : sid == 2 ? 0.045 : 0.03, joint = 1.0 - smoothstep(w * 0.4, w * 1.3 + px * 0.5, sid == 4 ? min(e.x, v * sz.y) : min(e.x, e.y));
    base *= mix(1.0, sid == 1 ? 0.70 + 0.55 * hh : 0.86 + 0.26 * hh, f);
    base = mix(base, sid == 1 ? vec3(0.30, 0.27, 0.25) : base * 0.5, joint * f * (sid == 2 ? 0.55 : 0.75));
    kitH = (-joint * 0.05 + hh * 0.012 + (sid == 4 ? (1.0 - v) * 0.05 : 0.0)) * (1.0 - smoothstep(0.05, 0.16, px / sz.y)); // relief fades before colour, or it breaks into dashes
  } else if (sid == 3) {
    float v = fract(q.y / 0.44), f = FADE(0.44); base *= mix(1.0, 0.62 + 0.42 * smoothstep(0.0, 0.16 + px, v), f); kitH = (1.0 - v) * 0.05 * (1.0 - smoothstep(0.03, 0.09, px / 0.44)); base *= 0.94 + 0.1 * kitN(vec2(q.x * 0.8, floor(q.y / 0.44) * 7.0));
  } else if (sid == 5 || sid == 10) {
    float g = sid == 5 ? kitN(q * vec2(1.4, 13.0)) * 0.6 + kitN(q.yx * vec2(1.4, 13.0)) * 0.4 : kitN(q * vec2(7.0, 1.3)); base *= 0.66 + 0.62 * g; kitH = g * 0.05 * FADE(0.3);
  } else if (sid == 9 || sid == 14) {
    float c = kitN(vSP.xy * 1.5 + vSP.z) * 0.5 + kitN(vSP.zy * 1.7 - vSP.x * 0.6 + 5.0) * 0.5, d = kitN(vSP.xy * 5.2 + vSP.zx * 2.0) * 0.55 + kitN(vSP.zy * 6.1 - vSP.xz) * 0.45;
    float k = c * 0.55 + mix(0.5, d, FADE(0.35)) * 0.45; base *= 0.30 + 1.35 * k * k * 1.6; kitH = (c * 0.35 + d * 0.16) * FADE(0.6);
  } else if (sid == 11 || sid == 12) {
    float g = kitN(q * (sid == 12 ? vec2(16.0, 5.0) : vec2(11.0))) * FADE(0.16); base *= 0.84 + 0.3 * mix(0.5, g, FADE(0.16)); kitH = g * 0.02;
  } else if (sid == 6 || sid == 8) { gloss = sid == 6 ? 0.55 : 1.0; base *= 0.8 + 0.2 * n1; }
  else if (sid == 0) { base *= 0.80 + 0.16 * n1 + 0.12 * n2 + 0.08 * nf; kitH = (n2 * 0.02 + nf * 0.008) * FADE(0.5); }`;

/** A window with a room behind it: ceiling light, curtains, glazing bars, now and then a little tree. */
const PANE = /* glsl */ `
vec3 kitPane(vec2 p, vec3 tint, float glow, out float bars){
  float seed = kitHash(vec2(floor(glow * 255.0 + 0.5), floor(tint.g * 255.0 + 0.5) + 3.0)), s2 = fract(seed * 17.31), s3 = fract(seed * 71.7), pw = max(fwidth(p.x), fwidth(p.y));
  float fx = min(p.x, 1.0 - p.x), fy = min(p.y, 1.0 - p.y), far = smoothstep(0.05, 0.20, pw);
  bars = max(1.0 - smoothstep(0.045, 0.075 + pw, min(fx, fy)), 1.0 - smoothstep(0.012, 0.035 + pw, min(abs(p.x - 0.5), abs(p.y - 0.56))));
  bars *= 1.0 - far * 0.75;
  vec2 c = p - vec2(0.3 + 0.4 * s2, 0.86); float room = 0.30 + 1.15 * exp(-(c.x * c.x * 3.2 + c.y * c.y * 2.6));
  vec3 col = tint * mix(room, 0.82, far);
  float cur = smoothstep(0.30, 0.25, fx + 0.10 * p.y * s3) * step(0.42, s3); // drawn-back curtains
  col = mix(col, tint * vec3(0.80, 0.62, 0.48) * (0.42 + 0.20 * sin(p.x * 70.0)), cur * (1.0 - far) * 0.8);
  if (seed < 0.055 && glow > 0.22) { // a tree in the window
    float t = 0.70 - p.y, w = abs(p.x - 0.5), in1 = step(w, t * 0.42 * (0.75 + 0.25 * fract(t * 6.0))) * step(0.08, p.y) * step(0.0, t);
    vec2 g = floor(p * vec2(15.0, 17.0)); float lt = step(0.70, kitHash(g + seed));
    col = mix(col, mix(vec3(0.02, 0.09, 0.05), vec3(1.7, 1.05, 0.45), lt), in1 * (1.0 - far));
  }
  return col * (1.0 - bars * 0.9);
}`;

/**
 * Teach a built-in three.js material about the curved world, haze, cut-away and baked local light.
 * `fx: true` also enables the kit's per-vertex glow / snow / surface attribute (aFx).
 * `actor: true` keeps full colour (Santa, dogs, cars) where buildings are gently weathered.
 */
export function patchMaterial<T extends THREE.Material>(mat: T, o: { fx?: boolean; cut?: boolean; actor?: boolean; key?: string } = {}): T {
  const fx = !!o.fx, cut = o.cut !== false;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, worldUniforms(), { uCut: shared.uCut, uCutRadius: shared.uCutRadius });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${BEND_PARS}
        varying float vFogD; varying vec3 vWPos; varying vec3 vCutP; varying float vUp;
        ${fx ? 'attribute vec4 aFx; varying vec4 vFx; varying vec3 vSP; varying vec3 vSN;' : ''}`)
      .replace('#include <project_vertex>', /* glsl */ `
        vec4 kitP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          kitP = instanceMatrix * kitP;
        #endif
        vec4 kitW = modelMatrix * kitP;
        vWPos = kitW.xyz;
        vec3 kitN0 = objectNormalWorldHelper;
        vUp = kitN0.y;
        kitW = bendWorld(kitW);
        vec4 mvPosition = viewMatrix * kitW;
        vCutP = mvPosition.xyz;
        vFogD = length(mvPosition.xyz);
        ${fx ? 'vFx = aFx; vSP = position; vSN = normal;' : ''}
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vec3 objectNormalWorldHelper = vec3(0.0, 1.0, 0.0);
        #ifndef FLAT_SHADED
        {
          vec3 nn = vec3(normal);
          #ifdef USE_INSTANCING
            nn = mat3(instanceMatrix) * nn;
          #endif
          objectNormalWorldHelper = normalize(mat3(modelMatrix) * nn);
        }
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${FOG_PARS} ${LIGHT_PARS} ${NOISE}
        uniform float uTime; uniform float uGlow; uniform vec3 uCut; uniform float uCutRadius;
        varying vec3 vWPos; varying vec3 vCutP; varying float vUp;
        ${fx ? `varying vec4 vFx; varying vec3 vSP; varying vec3 vSN; ${ENV} ${PANE}
        vec3 kitBump(vec3 N, vec3 p, float h){
          vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
          vec3 k = abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); float kk = dot(k, k);
          return kk > 1e-12 ? k * inversesqrt(kk) : N; } // a surface seen exactly edge-on has no slope to work with` : ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${cut ? /* glsl */ `
        if (uCutRadius > 0.0) {
          float tt = dot(vCutP, uCut) / dot(uCut, uCut);
          if (tt > 0.0 && tt < 0.94) {
            float dd = length(vCutP - uCut * tt);
            float keep = smoothstep(uCutRadius * 0.55, uCutRadius, dd + max(0.0, tt - 0.82) * uCutRadius * 5.0);
            if (kitDither(gl_FragCoord.xy) > keep + 0.12) discard;
          }
        }` : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${fx ? /* glsl */ `
        ${SURFACE}
        ${o.actor ? '' : 'base = mix(vec3(kitLum(base)), base, 0.80) * 0.88; // paint that has seen some weather'}
        bool pane = sid == 7;
        vec2 sq = mat2(0.80, 0.60, -0.60, 0.80) * vWPos.xz; float sn1 = kitN(sq * 0.9) * 0.55 + kitN(sq.yx * 2.3 + 4.0) * 0.3 + kitN(sq * 5.9) * 0.15 * FADE(0.4);
        float snowy = pane ? 0.0 : vFx.y * smoothstep(0.35, 0.72, vUp + (sn1 - 0.5) * 0.42);
        vec3 snowC = mix(vec3(0.48, 0.55, 0.70), vec3(0.82, 0.87, 0.95), kitN(vWPos.xz * 0.35) * 0.55 + sn1 * 0.45);
        diffuseColor.rgb = pane ? vec3(0.018, 0.024, 0.036) : mix(base, snowC, snowy * 0.96);
        kitH = mix(kitH, sn1 * 0.16 * FADE(0.7), snowy); gloss = pane ? 1.0 : gloss * (1.0 - snowy);
        // soft contact shading near the ground
        diffuseColor.rgb *= mix(mix(0.66, 1.0, smoothstep(-0.5, 4.0, vWPos.y)), 1.0, snowy);` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (!(dot(normal, normal) > 0.25)) normal = vec3(0.0, 0.0, 1.0); // needle-thin faces can interpolate to no direction at all
        ${fx ? 'if (kitH != 0.0 && sid != 11 && sid != 12) normal = kitBump(normal, vCutP, kitH * (1.0 - smoothstep(60.0, 170.0, vFogD)));' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${fx ? /* glsl */ `
        if (pane) {
          float bars; vec3 pc = kitPane(vFx.yz, vColor.rgb, vFx.x, bars);
          totalEmissiveRadiance += pc * vFx.x * 2.1 * uGlow;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.40, 0.37), bars * 0.8); gloss *= 1.0 - bars;
        } else {
          float flick = 1.0 + 0.16 * sin(uTime * (0.6 + vFx.z * 2.4) + vFx.z * 60.0) * step(0.004, vFx.z);
          // faint self-light is nearly switched off: real light does that job now
          totalEmissiveRadiance += vColor.rgb * vFx.x * mix(0.30, 1.75, smoothstep(0.10, 0.30, vFx.x)) * uGlow * flick;
        }
        if (gloss > 0.0) {
          vec3 wn = inverseTransformDirection(normal, viewMatrix), vd = normalize(vWPos - cameraPosition);
          float fr = 0.05 + 0.95 * pow(1.0 - clamp(-dot(wn, vd), 0.0, 1.0), 4.0);
          totalEmissiveRadiance += kitEnv(reflect(vd, wn)) * mix(fr, 0.5, sid == 6 ? 0.5 : 0.0) * gloss * 1.6;
        }
        // glitter in the snow
        vec2 gp0 = floor(vWPos.xz * 5.0); float gh = kitHash(gp0);
        totalEmissiveRadiance += snowy * smoothstep(0.32, 0.12, length(fract(vWPos.xz * 5.0) - 0.5)) * step(0.988, gh) * pow(max(0.0, sin(uTime * (1.0 + gh * 40.0) * 0.12 + gh * 400.0)), 14.0) * vec3(0.7, 0.8, 1.0) * 0.8 * smoothstep(150.0, 40.0, vFogD);` : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * kitLocal(vWPos, inverseTransformDirection(normal, viewMatrix));`)
      .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        { float ff = cityFog(); gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor + ${fx ? 'totalEmissiveRadiance * 0.35' : 'vec3(0.0)'}, ff);
          if (!(dot(gl_FragColor.rgb, vec3(1.0)) < 1e6)) gl_FragColor.rgb = uFogColor; }`);
  };
  mat.customProgramCacheKey = () => `kit-${fx ? 1 : 0}${cut ? 1 : 0}${o.actor ? 1 : 0}${o.key ?? ''}`;
  return mat;
}
