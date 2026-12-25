import * as THREE from 'three';
import { BEND_PARS, FOG_PARS, patchMaterial, worldUniforms } from './shaders';

/** The single solid material nearly everything is drawn with. */
export const solidMaterial = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { fx: true });
/** Same look, never cut away: for the sleigh, dogs, and other actors. */
export const actorMaterial = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { fx: true, cut: false, actor: true });

/** Twinkling string-light bulbs, drawn as soft additive points. */
export const bulbMaterial = new THREE.ShaderMaterial({
  uniforms: worldUniforms(),
  vertexShader: /* glsl */ `
    ${BEND_PARS}
    uniform float uTime; uniform float uPixel;
    attribute vec4 aCol; attribute vec2 aInfo; // aCol.a = twinkle amount, aInfo = size, phase
    varying vec3 vCol; varying float vFogD; varying float vI;
    void main(){
      vec4 wp = bendWorld(modelMatrix * vec4(position, 1.0));
      vec4 mv = viewMatrix * wp;
      mv.xyz *= 1.0 - 0.35 / max(1.0, length(mv.xyz)); // nudge toward camera so bulbs sit proud of walls
      vFogD = length(mv.xyz);
      float tw = 0.5 + 0.5 * sin(uTime * (1.4 + fract(aInfo.y * 7.13) * 2.6) + aInfo.y * 6.283);
      vI = mix(1.0, 0.25 + 1.05 * tw, aCol.a);
      vCol = aCol.rgb;
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aInfo.x * uPixel / -mv.z, 1.6, 220.0);
    }`,
  fragmentShader: /* glsl */ `
    ${FOG_PARS}
    uniform float uGlow; varying vec3 vCol; varying float vI;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0) discard;
      float core = smoothstep(0.34, 0.12, r);
      float halo = pow(1.0 - r, 2.6);
      float hot = min(1.0, max(vCol.r, max(vCol.g, vCol.b)) * 1.1); // dim, large glows get no white centre
      vec3 c = vCol * (halo * 0.46 + core * 1.9 * hot) + vec3(1.0, 0.92, 0.8) * core * 0.45 * hot * hot;
      gl_FragColor = vec4(c * vI * uGlow * (1.0 - cityFog() * 0.75), 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

/** Big soft glows (lamps, doorways) and light pooled on the snow. */
export const poolMaterial = new THREE.ShaderMaterial({
  uniforms: worldUniforms(),
  vertexShader: /* glsl */ `
    ${BEND_PARS}
    attribute vec3 aCol; varying vec3 vCol; varying vec2 vUv; varying float vFogD;
    void main(){
      vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(position, 1.0));
      vFogD = length(mv.xyz); vUv = uv; vCol = aCol;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    ${FOG_PARS}
    uniform float uGlow; varying vec3 vCol; varying vec2 vUv;
    void main(){
      float r = length(vUv - 0.5) * 2.0;
      float a = pow(max(0.0, 1.0 - r), 1.8) * 0.30; // only the haze: the light map does the real lighting
      gl_FragColor = vec4(vCol * a * uGlow * (1.0 - cityFog()), 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});

/** Painted signs and murals. One material per atlas page. */
export function makeSignMaterial(tex: THREE.Texture): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.45, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1 });
  patchMaterial(m, { key: 'sign' });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    // vertex colour carries glow strength rather than a tint
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vColor.r * 1.6 * uGlow;');
  };
  return m;
}
