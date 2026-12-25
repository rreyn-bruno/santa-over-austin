import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { shared } from '../kit/shaders';
import { Sky } from './Sky';

export type Quality = 0 | 1 | 2;

/** Final look: filmic tone map, gentle violet shadows / warm highlights, vignette. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uVignette: { value: 0.32 }, uFade: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uVignette, uFade, uFlash;
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c += uFlash * vec3(1.0, 0.8, 0.5) * 0.35;
      c = aces(c * 1.08);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(c, c * vec3(0.93, 0.93, 1.10), (1.0 - smoothstep(0.0, 0.45, l)) * 0.6);
      c = mix(vec3(l), c, 1.12);
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * uVignette * 1.7;
      c = mix(c, vec3(0.016, 0.02, 0.07), uFade);
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * 1.5;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Renderer, lights, sky, post-processing and automatic quality scaling. */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 4, 900);
  readonly sky = new Sky();
  readonly moon = new THREE.DirectionalLight(0xa9bcff, 1.15);
  readonly fill = new THREE.DirectionalLight(0x9a7bff, 0.3);
  readonly hemi = new THREE.HemisphereLight(0x5f6fe0, 0x7a4c74, 0.62);
  /** Warm light carried by the sleigh; brightens whatever Santa passes over. */
  readonly lantern = new THREE.PointLight(0xffb65c, 0, 46, 1.3);
  /** Spare light for bursts and special moments. */
  readonly burst = new THREE.PointLight(0xffd58a, 0, 90, 1.2);
  quality: Quality = 2;
  private composer!: EffectComposer; private bloom!: UnrealBloomPass; private grade!: ShaderPass;
  private shadowKey = '';
  private slow = 0; private fast = 0; private settle = 0;
  autoQuality = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // GradeShader does the encoding
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.quality = coarse ? 1 : 2;
    const m = this.moon;
    m.castShadow = true;
    m.shadow.mapSize.setScalar(coarse ? 1536 : 2048);
    const r = 125, sc = m.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 10; sc.far = 420;
    m.shadow.bias = -0.0006; m.shadow.normalBias = 0.35; m.shadow.radius = 3;
    this.fill.position.set(0.5, 0.55, 1);
    this.scene.add(this.sky.mesh, m, m.target, this.fill, this.hemi, this.lantern, this.burst);
    this.setup();
    addEventListener('resize', this.resize);
    addEventListener('orientationchange', this.resize);
  }

  private setup() {
    this.composer?.dispose();
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.quality === 2 ? 4 : this.quality === 1 ? 2 : 0 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.7, 0.85);
    this.bloom.enabled = this.quality > 0;
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.resize();
  }
  setQuality(q: Quality) { if (q !== this.quality) { this.quality = q; this.setup(); } this.settle = 0; }

  resize = () => {
    const w = innerWidth, h = innerHeight, cap = this.quality === 2 ? 2 : this.quality === 1 ? 1.5 : 1.1;
    const pr = Math.min(devicePixelRatio || 1, cap, 2600 / Math.max(w, h) + 0.2);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.bloom.setSize((w * pr) / 2, (h * pr) / 2);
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

  /** Step quality down if frames are consistently slow (and never bounce back up mid-game). */
  private adapt(dt: number) {
    this.settle += dt;
    if (!this.autoQuality || this.settle < 2.5 || document.hidden) return;
    if (dt > 1 / 42) { this.slow += dt; this.fast = 0; } else if ((this.fast += dt) > 0.6) this.slow = 0;
    if (this.slow > 1.6 && this.quality > 0) { this.slow = 0; this.setQuality((this.quality - 1) as Quality); }
  }
}
