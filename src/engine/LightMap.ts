import * as THREE from 'three';
import { actorMaterial, bulbMaterial, poolMaterial, solidMaterial } from '../kit/materials';
import { shared } from '../kit/shaders';

/**
 * Real local light for the whole city in one texture. Every lamp, string of bulbs and lit window is drawn once, from
 * above, into a map of the ground: rgb = how much light reaches that spot, a = luminance * height of what lights it.
 * Materials read it back to light snow, walls and trees from the correct side (see `kitLocal` in kit/shaders).
 * Returns a function that draws the same map again, for when the browser throws away graphics memory (phones do).
 */
const X0 = -600, X1 = 640, Z0 = -560, Z1 = 488;

class Lights {
  a = new Float32Array(8 * 4096); n = 0;
  add(x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number, k: number) {
    if (this.n + 8 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    this.a.set([x, y, z, r, cr * k, cg * k, cb * k, 0], this.n); this.n += 8;
  }
}

export function bakeLights(renderer: THREE.WebGLRenderer, root: THREE.Object3D, texel = 1): () => void {
  const L = new Lights(), v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), m3 = new THREE.Matrix3();
  root.updateMatrixWorld(true);
  const visit = (o: THREE.Object3D) => {
    if (!o.visible) return; // e.g. the tower's victory lights, which come on later
    const mesh = o as THREE.Mesh; // moving things are left out: their light would stay behind
    if (mesh.material === actorMaterial || o.userData.actor) return;
    const g = mesh.geometry as THREE.BufferGeometry | undefined;
    if (g && mesh.material === poolMaterial) {
      const p = g.attributes.position, c = g.attributes.aCol;
      for (let i = 0; i < p.count; i += 6) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, i + k).applyMatrix4(o.matrixWorld);
        const w = v[0].distanceTo(v[1]) / 2, d = v[1].distanceTo(v[2]) / 2, flat = Math.abs(v[0].y - v[2].y) < 0.5;
        L.add((v[0].x + v[2].x) / 2, (v[0].y + v[2].y) / 2 + (flat ? 3.2 : 0), (v[0].z + v[2].z) / 2, Math.max(w, d) * 1.45, c.getX(i), c.getY(i), c.getZ(i), flat ? 1.5 : 0.7);
      }
    } else if (g && mesh.material === bulbMaterial) {
      const p = g.attributes.position, c = g.attributes.aCol, s = g.attributes.aInfo;
      for (let i = 0; i < p.count; i++) {
        const size = s.getX(i); if (size > 2.5) continue; // big haloes always come with a pool of their own
        v[0].fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        L.add(v[0].x, v[0].y, v[0].z, 4.2, c.getX(i), c.getY(i), c.getZ(i), 0.085 * size);
      }
    } else if (g && mesh.material === solidMaterial) {
      // lit windows and doors spill onto whatever is in front of them
      const p = g.attributes.position, nn = g.attributes.normal, c = g.attributes.color, f = g.attributes.aFx;
      m3.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < p.count; i += 3) {
        const glow = f.getX(i); if (glow < 0.2) continue;
        n.fromBufferAttribute(nn, i).applyMatrix3(m3).normalize(); if (Math.abs(n.y) > 0.4) continue;
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, i + k).applyMatrix4(o.matrixWorld);
        const y = (v[0].y + v[1].y + v[2].y) / 3; if (y > 16) continue;
        const x = (v[0].x + v[1].x + v[2].x) / 3, z = (v[0].z + v[1].z + v[2].z) / 3;
        const area = v[1].sub(v[0]).cross(v[2].sub(v[0])).length() / 2;
        L.add(x + n.x * 2.4, y, z + n.z * 2.4, 5.5, c.getX(i), c.getY(i), c.getZ(i), Math.min(0.8, glow * area * 0.13));
      }
    }
    for (const k of o.children) visit(k);
  };
  visit(root);

  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  const buf = new THREE.InstancedInterleavedBuffer(L.a.slice(0, L.n), 8);
  quad.setAttribute('aAt', new THREE.InterleavedBufferAttribute(buf, 4, 0));
  quad.setAttribute('aRgb', new THREE.InterleavedBufferAttribute(buf, 3, 4));
  quad.instanceCount = L.n / 8;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 aAt; attribute vec3 aRgb; varying vec2 q; varying vec3 c; varying float h;
      void main(){ q = position.xy; c = aRgb; h = aAt.y; vec2 p = aAt.xz + q * aAt.w;
        gl_Position = vec4((p - vec2(${X0}.0, ${Z0}.0)) / vec2(${X1 - X0}.0, ${Z1 - Z0}.0) * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 q; varying vec3 c; varying float h;
      void main(){ float k = max(0.0, 1.0 - dot(q, q)); k = k * k * (0.35 + 0.65 * k); gl_FragColor = vec4(c, dot(c, vec3(0.3, 0.6, 0.1)) * h) * k; }`,
  });
  const mesh = new THREE.Mesh(quad, mat); mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  const rt = new THREE.WebGLRenderTarget(Math.round((X1 - X0) / texel), Math.round((Z1 - Z0) / texel), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const draw = () => {
    const old = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, new THREE.Camera());
    renderer.setRenderTarget(old); renderer.setClearColor(col, al);
    quad.dispose(); mat.dispose(); // frees the graphics copies; both upload again if this is ever redrawn
  };
  draw();
  shared.uLight.value = rt.texture;
  shared.uLightRect.value.set(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0));
  return draw;
}
