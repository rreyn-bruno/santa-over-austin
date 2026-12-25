import * as THREE from 'three';
import { shared } from '../kit/shaders';

/** Violet-crown night sky: gradient, twinkling stars, a big storybook moon and thin moonlit cloud. Follows the camera. */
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
          vec3 c = mix(uFogColor, vec3(0.13, 0.04, 0.13), smoothstep(-0.02, 0.05, e) * 0.8);
          c = mix(c, vec3(0.024, 0.020, 0.092), smoothstep(0.02, 0.15, e));
          c = mix(c, vec3(0.006, 0.008, 0.040), smoothstep(0.16, 0.65, e));
          // stars on a cube grid
          for (int k = 0; k < 2; k++) {
            float sc = k == 0 ? 90.0 : 170.0;
            vec3 g = floor(d * sc); float r = h3(g + float(k) * 7.0);
            if (r > 0.972) {
              vec3 ctr = normalize(g + 0.5); float dd = length(d - ctr) * sc;
              float tw = 0.65 + 0.35 * sin(uTime * (1.0 + r * 50.0 - 48.0) + r * 900.0);
              c += vec3(0.85, 0.9, 1.0) * smoothstep(0.42, 0.0, dd) * tw * (k == 0 ? 1.5 : 0.7) * smoothstep(0.02, 0.14, e);
            }
          }
          // moon
          float md = acos(clamp(dot(d, uMoon), -1.0, 1.0)); float R = 0.036;
          vec3 mx = normalize(cross(vec3(0,1,0), uMoon)), my = cross(uMoon, mx);
          vec2 mp = vec2(dot(d, mx), dot(d, my)) / R;
          float disc = smoothstep(R, R - 0.002, md);
          float crater = smoothstep(0.55, 0.75, n2(mp * 2.4 + 5.0)) * 0.16 + n2(mp * 6.0) * 0.07;
          c = mix(c, vec3(1.02, 0.90, 0.70) * (1.0 - crater) * (0.9 + 0.1 * mp.y), disc);
          c += vec3(0.75, 0.62, 0.72) * (exp(-md * 16.0) * 0.22 + exp(-md * 4.5) * 0.06) * (1.0 - disc);
          // thin drifting cloud
          float cl = n2(vec2(atan(d.x, -d.z) * 7.0 + uTime * 0.012, e * 34.0)) * n2(vec2(atan(d.x, -d.z) * 17.0 - uTime * 0.01, e * 60.0 + 9.0));
          c += vec3(0.32, 0.20, 0.36) * smoothstep(0.32, 0.75, cl) * smoothstep(0.0, 0.06, e) * smoothstep(0.34, 0.08, e) * 0.28;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 4), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
}
