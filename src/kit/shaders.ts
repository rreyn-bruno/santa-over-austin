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
  uFogColor: { value: new THREE.Color(0x211a52) },
  uFogRange: { value: new THREE.Vector2(170, 430) },
};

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
});

/**
 * Teach a built-in three.js material about the curved world, haze and cut-away.
 * `fx: true` also enables the kit's per-vertex glow / snow attribute (aFx).
 */
export function patchMaterial<T extends THREE.Material>(mat: T, o: { fx?: boolean; cut?: boolean; key?: string } = {}): T {
  const fx = !!o.fx, cut = o.cut !== false;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, worldUniforms(), { uCut: shared.uCut, uCutRadius: shared.uCutRadius });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${BEND_PARS}
        varying float vFogD; varying vec3 vWPos; varying vec3 vCutP; varying float vUp;
        ${fx ? 'attribute vec4 aFx; varying vec4 vFx;' : ''}`)
      .replace('#include <project_vertex>', /* glsl */ `
        vec4 kitP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          kitP = instanceMatrix * kitP;
        #endif
        vec4 kitW = modelMatrix * kitP;
        vWPos = kitW.xyz;
        vec3 kitN = objectNormalWorldHelper;
        vUp = kitN.y;
        kitW = bendWorld(kitW);
        vec4 mvPosition = viewMatrix * kitW;
        vCutP = mvPosition.xyz;
        vFogD = length(mvPosition.xyz);
        ${fx ? 'vFx = aFx;' : ''}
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
        ${FOG_PARS}
        uniform float uTime; uniform float uGlow; uniform vec3 uCut; uniform float uCutRadius;
        varying vec3 vWPos; varying vec3 vCutP; varying float vUp;
        ${fx ? 'varying vec4 vFx;' : ''}
        float kitHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float kitDither(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`)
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
        float snowy = vFx.y * smoothstep(0.35, 0.8, vUp + (kitHash(floor(vWPos.xz * 3.0)) - 0.5) * 0.12);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.88), snowy * 0.94);
        // soft contact shading near the ground
        diffuseColor.rgb *= mix(mix(0.72, 1.0, smoothstep(-0.5, 5.0, vWPos.y)), 1.0, snowy);` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${fx ? /* glsl */ `
        float flick = 1.0 + 0.16 * sin(uTime * (0.6 + vFx.z * 2.4) + vFx.z * 60.0) * step(0.004, vFx.z);
        totalEmissiveRadiance += vColor.rgb * vFx.x * 1.9 * uGlow * flick;
        // glitter in the snow
        vec2 gp = floor(vWPos.xz * 5.0); float gh = kitHash(gp);
        totalEmissiveRadiance += snowy * step(0.985, gh) * pow(max(0.0, sin(uTime * (1.0 + gh * 40.0) * 0.12 + gh * 400.0)), 14.0) * vec3(0.8, 0.9, 1.2) * smoothstep(150.0, 40.0, vFogD);` : ''}`)
      .replace('#include <opaque_fragment>', /* glsl */ `#include <opaque_fragment>
        { float ff = cityFog(); gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor + ${fx ? 'totalEmissiveRadiance * 0.35' : 'vec3(0.0)'}, ff); }`);
  };
  mat.customProgramCacheKey = () => `kit-${fx ? 1 : 0}${cut ? 1 : 0}${o.key ?? ''}`;
  return mat;
}
