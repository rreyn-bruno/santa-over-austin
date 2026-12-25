import * as THREE from 'three';
import { shared } from '../kit/shaders';

/** A clear winter night: deep blue, small sharp stars, a real moon and thin moonlit cloud. Follows the camera. */
export class Sky {
  readonly mesh: THREE.Mesh;
  readonly uniforms = {
    uTime: shared.uTime,
    uHorizon: { value: -0.12 },
    uMoon: { value: new THREE.Vector3(-0.5, 0.16, -1).normalize() },
    uFogColor: shared.uFogColor,
  };
  constructor() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: this.uniforms,
      vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform float uTime, uHorizon; uniform vec3 uMoon, uFogColor;
        float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h3(vec3(i,1.)),h3(vec3(i+vec2(1,0),1.)),f.x), mix(h3(vec3(i+vec2(0,1),1.)),h3(vec3(i+vec2(1,1),1.)),f.x), f.y); }
        void main(){
          vec3 d = normalize(vD);
          float e = d.y - uHorizon;
          // haze lit from below by the town, clearing to a deep winter blue
          vec3 c = mix(uFogColor, vec3(0.036, 0.045, 0.078), smoothstep(-0.02, 0.05, e) * 0.7);
          c = mix(c, vec3(0.011, 0.027, 0.078), smoothstep(0.02, 0.17, e));
          c = mix(c, vec3(0.003, 0.008, 0.030), smoothstep(0.15, 0.62, e));
          // stars on a cube grid
          for (int k = 0; k < 2; k++) {
            float sc = k == 0 ? 90.0 : 170.0;
            vec3 g = floor(d * sc); float r = h3(g + float(k) * 7.0);
            if (r > 0.972) {
              vec3 ctr = normalize(g + 0.5); float dd = length(d - ctr) * sc;
              float tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 50.0 - 48.0) + r * 900.0);
              c += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.88, 0.72), step(0.992, r)) * smoothstep(0.30, 0.0, dd) * tw * (k == 0 ? 1.1 : 0.45) * smoothstep(0.02, 0.14, e);
            }
          }
          // moon
          float md = acos(clamp(dot(d, uMoon), -1.0, 1.0)); float R = 0.021;
          vec3 mx = normalize(cross(vec3(0,1,0), uMoon)), my = cross(uMoon, mx);
          vec2 mp = vec2(dot(d, mx), dot(d, my)) / R;
          float disc = smoothstep(R, R - 0.0014, md), limb = sqrt(max(0.0, 1.0 - dot(mp, mp)));
          float maria = smoothstep(0.42, 0.70, n2(mp * 1.6 + 5.0) * 0.65 + n2(mp * 4.1 + 2.0) * 0.35), pits = n2(mp * 9.0) * 0.6 + n2(mp * 19.0) * 0.4;
          c = mix(c, vec3(0.76, 0.76, 0.72) * (0.66 + 0.34 * limb) * (1.0 - maria * 0.50) * (0.86 + 0.22 * pits), disc);
          c += vec3(0.36, 0.44, 0.58) * (exp(-md * 26.0) * 0.20 + exp(-md * 7.0) * 0.045) * (1.0 - disc);
          // thin drifting cloud, brightest near the moon
          float az = atan(d.x, -d.z), cl = n2(vec2(az * 5.0 + uTime * 0.010, e * 26.0)) * 0.55 + n2(vec2(az * 13.0 - uTime * 0.012, e * 60.0 + 9.0)) * 0.30 + n2(vec2(az * 31.0, e * 140.0)) * 0.15;
          c += vec3(0.050, 0.078, 0.140) * smoothstep(0.50, 0.92, cl) * smoothstep(0.0, 0.05, e) * smoothstep(0.42, 0.10, e) * (0.22 + 1.1 * exp(-md * 5.0)) * (1.0 - disc * 0.7);
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
}
