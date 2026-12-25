import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { shared } from '../kit/shaders';
import { Sky } from './Sky';

export type Quality = 0 | 1 | 2;

/** Final look: contact shadows, filmic tone map, cool quiet shadows / candle-warm highlights, soft vignette. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, tAO: { value: null as THREE.Texture | null }, uAO: { value: 0 }, uTexel: { value: new THREE.Vector2() }, uVignette: { value: 0.52 }, uFade: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDiffuse, tAO; uniform vec2 uTexel; uniform float uAO, uVignette, uFade, uFlash;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec3 c = clamp(texture2D(tDiffuse, vUv).rgb, 0.0, 1000.0);
      if (uAO > 0.0) {
        float a = 0.25 * (texture2D(tAO, vUv + uTexel * vec2(-1.0, -1.0)).r + texture2D(tAO, vUv + uTexel * vec2(1.0, -1.0)).r + texture2D(tAO, vUv + uTexel * vec2(-1.0, 1.0)).r + texture2D(tAO, vUv + uTexel).r);
        c *= mix(1.0, a, uAO * (1.0 - smoothstep(0.35, 1.1, max(c.r, max(c.g, c.b))))); // things that shine are never dirtied
      }
      c += uFlash * vec3(1.0, 0.8, 0.5) * 0.35;
      c = aces(c * 1.12);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, vec3(l) * vec3(0.66, 0.95, 1.50), (1.0 - smoothstep(0.0, 0.16, l)) * 0.38);
      c = mix(c, c * vec3(1.05, 1.0, 0.92), smoothstep(0.25, 0.9, l));
      vec2 q = vUv - vec2(0.5, 0.48); c *= 1.0 - smoothstep(0.10, 0.95, dot(q, q) * 1.9) * uVignette;
      c = mix(c, vec3(0.006, 0.010, 0.024), uFade);
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * 1.5;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Soft contact shadows where things meet, worked out from the depth buffer at half size. */
class AmbientOcclusion extends Pass {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  private mat: THREE.ShaderMaterial; private quad: FullScreenQuad;
  constructor(private cam: THREE.PerspectiveCamera, taps: number) {
    super(); this.needsSwap = false;
    this.mat = new THREE.ShaderMaterial({
      defines: { TAPS: taps }, uniforms: { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector2() }, uScale: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform highp sampler2D tDepth; uniform mat4 uInv; uniform vec2 uSize; uniform float uScale;
        vec3 at(vec2 uv){ vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
        void main(){
          vec3 P = at(vUv); float z = -P.z; if (z > 420.0) { gl_FragColor = vec4(1.0); return; }
          vec2 e = 1.0 / uSize; vec3 r = at(vUv + vec2(e.x, 0.0)) - P, l = P - at(vUv - vec2(e.x, 0.0)), u = at(vUv + vec2(0.0, e.y)) - P, d = P - at(vUv - vec2(0.0, e.y));
          vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d) + vec3(0.0, 0.0, 1e-7));
          float R = 2.6, pxr = clamp(R * uScale / z, 3.0, 70.0), sum = 0.0;
          vec2 g = mod(floor(gl_FragCoord.xy), 4.0); float rot = (g.x * 4.0 + g.y + mod(g.x + g.y, 2.0) * 7.0) / 16.0 * 6.2832;
          for (int i = 0; i < TAPS; i++) {
            float k = (float(i) + 0.5) / float(TAPS), a = rot + k * 17.0; vec2 o = vec2(cos(a), sin(a)) * k * pxr;
            vec3 v = at(vUv + o * e) - P; float vv = dot(v, v);
            sum += max(0.0, dot(v, N) - 0.012 * z * 0.1 - 0.03) / (vv + 0.25) * step(vv, R * R * 3.0);
          }
          float ao = max(0.0, 1.0 - sum * 2.1 / float(TAPS));
          gl_FragColor = vec4(vec3(mix(ao, 1.0, smoothstep(220.0, 420.0, z))), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  override setSize(w: number, h: number) { this.target.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); }
  override render(r: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const u = this.mat.uniforms, t = this.target;
    u.tDepth.value = read.depthTexture; u.uInv.value.copy(this.cam.projectionMatrixInverse); u.uSize.value.set(t.width, t.height);
    u.uScale.value = t.height / 2 / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    r.setRenderTarget(t); this.quad.render(r);
  }
  override dispose() { this.target.dispose(); this.mat.dispose(); this.quad.dispose(); }
}

/** Steps down from the best picture a device should try: effects tier, and the most pixels drawn per CSS pixel. */
type Step = readonly [q: Quality, sharp: number];
const TOUCH: readonly Step[] = [[1, 2.5], [1, 2], [1, 1.5], [0, 1.5], [0, 1.1]];
const DESK: readonly Step[] = [[2, 2], [2, 1.5], [1, 1.5], [0, 1.25], [0, 1]];

/** Renderer, lights, sky, post-processing and automatic quality scaling. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 4, 900);
  readonly sky = new Sky();
  readonly moon = new THREE.DirectionalLight(0x86aaf0, 0.66);
  readonly fill = new THREE.DirectionalLight(0x7d8cb4, 0.42); // low bounce off the snow, so walls facing the player keep their colour
  readonly hemi = new THREE.HemisphereLight(0x4163a2, 0x2b3148, 0.68);
  /** Warm light carried by the sleigh; brightens whatever Santa passes over. */
  readonly lantern = new THREE.PointLight(0xffd0a0, 0, 46, 1.3);
  /** Spare light for bursts and special moments. */
  readonly burst = new THREE.PointLight(0xffd58a, 0, 90, 1.2);
  quality: Quality = 2;
  private composer!: EffectComposer; private bloom!: UnrealBloomPass; private ao?: AmbientOcclusion; private grade!: ShaderPass;
  private shadowKey = '';
  private steps: readonly Step[]; private step = 0; private settle = 0;
  private sum = 0; private n = 0; private limit = 1 / 42;
  /** Step to return to if halving the work changes nothing: 30 fps is then a cap (iPhone Low Power Mode), not a struggle. */ private probe = -1; private probed = false;
  autoQuality = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // GradeShader does the encoding
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.steps = coarse ? TOUCH : DESK; this.quality = this.steps[0][0];
    const m = this.moon;
    m.castShadow = true;
    m.shadow.mapSize.setScalar(coarse ? 1536 : 2048);
    const r = 125, sc = m.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 10; sc.far = 420;
    m.shadow.bias = -0.0006; m.shadow.normalBias = 0.35; m.shadow.radius = 3;
    this.fill.position.set(0.5, 0.13, 1);
    this.scene.add(this.sky.mesh, m, m.target, this.fill, this.hemi, this.lantern, this.burst);
    this.setup();
    addEventListener('resize', this.resize);
    addEventListener('orientationchange', this.resize);
  }

  private setup() {
    this.composer?.passes.forEach((p) => p.dispose()); this.composer?.dispose(); this.ao = undefined;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.quality === 2 ? 4 : this.step < this.steps.length - 1 ? 2 : 0 });
    if (this.quality > 0) rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (this.quality > 0) this.composer.addPass((this.ao = new AmbientOcclusion(this.camera, this.quality === 2 ? 12 : 7)));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.75, 0.8);
    this.bloom.enabled = this.quality > 0;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.grade.uniforms.tAO.value = this.ao?.target.texture ?? null; this.grade.uniforms.uAO.value = this.ao ? 0.85 : 0;
    this.resize();
  }
  setQuality(q: Quality) { this.go(Math.max(0, this.steps.findIndex((s) => s[0] === q)), q); }
  private go(step: number, q = this.steps[step][0]) {
    const again = q !== this.quality || step === this.steps.length - 1; this.step = step; this.quality = q;
    if (again) this.setup(); else this.resize();
    this.settle = this.sum = this.n = 0;
  }

  resize = () => {
    const w = innerWidth, h = innerHeight, cap = this.steps[this.step][1];
    const pr = Math.min(devicePixelRatio || 1, cap, 2600 / Math.max(w, h) + 0.2);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.bloom.setSize((w * pr) / 2, (h * pr) / 2);
    if (this.ao) this.grade.uniforms.uTexel.value.set(1 / this.ao.target.width, 1 / this.ao.target.height);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  };
  set fade(v: number) { this.grade.uniforms.uFade.value = v; }
  set flash(v: number) { this.grade.uniforms.uFlash.value = v; }

  /** focus = point the shadow map and curved world are centred on. */
  render(focus: THREE.Vector3, dt: number) {
    const cam = this.camera;
    shared.uPixel.value = (this.renderer.domElement.height / 2) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    this.placeSky(focus);
    // moonlight from the upper left; the shadow map only re-renders when the view moves a step
    const st = 10, sx = Math.round(focus.x / st) * st, sz = Math.round(focus.z / st) * st, key = `${sx},${sz}`;
    if (key !== this.shadowKey) { this.shadowKey = key; this.renderer.shadowMap.needsUpdate = true; }
    this.moon.target.position.set(sx, 0, sz - 20);
    this.moon.position.set(sx - 135, 165, sz - 20 - 45);
    this.composer.render();
    this.adapt(dt);
  }
  /** Work out where the curved world's horizon falls for this camera, and hang the stars and moon just above it. */
  private placeSky(focus: THREE.Vector3) {
    const cam = this.camera, k = shared.uBend.value, D = Math.hypot(cam.position.x - focus.x, cam.position.z - focus.z);
    const q = 4 * k * (shared.uBendStart.value + D), H = Math.max(1, cam.position.y);
    const horizon = -Math.atan((-q + Math.sqrt(q * q + 16 * k * H)) / 2);
    cam.getWorldDirection(this.dir);
    const az = Math.atan2(this.dir.x, -this.dir.z) + this.moonOffset.x, el = horizon + this.moonOffset.y;
    this.sky.uniforms.uHorizon.value = Math.sin(horizon);
    this.sky.uniforms.uMoon.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  }
  /** Moon placement relative to view direction (x, radians right) and horizon (y, radians up). */
  readonly moonOffset = new THREE.Vector2(-0.3, 0.085);
  private dir = new THREE.Vector3();
  refreshShadows() { this.renderer.shadowMap.needsUpdate = true; }

  /** Step down while frames are consistently slow (and never bounce back up mid-game). */
  private adapt(dt: number) {
    this.settle += dt;
    if (!this.autoQuality || this.settle < 2 || document.hidden) return;
    this.sum += dt; this.n++;
    if (this.sum < 1.5) return;
    const mean = this.sum / this.n, slow = mean > this.limit, capped = mean > 0.031 && mean < 0.0362, last = this.steps.length - 1; this.sum = this.n = 0;
    if (this.probe >= 0) {
      const from = this.probe; this.probe = -1;
      if (capped) { this.limit = 1 / 25; this.go(from); } else if (!slow) this.go(Math.min(last, from + 1));
      else if (this.step < last) this.go(this.step + 1);
    } else if (slow && this.step < last) {
      if (capped && !this.probed) { this.probed = true; this.probe = this.step; this.go(Math.min(last, this.step + 2)); } else this.go(this.step + 1);
    }
  }
}
