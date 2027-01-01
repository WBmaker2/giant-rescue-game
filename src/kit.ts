import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Blender 로 만든 모델 모음 */
export class Kit {
  private src = new Map<string, THREE.Object3D>();
  async load() { const g = await new GLTFLoader().loadAsync('assets/kit.glb'); g.scene.children.forEach((c) => this.src.set(c.name, c)); }
  clone(name: string) { const o = this.src.get(name); if (!o) throw new Error(`모델 없음: ${name}`); const c = o.clone(true); c.position.set(0, 0, 0); return c; }
}
/** 움직이지 않는 모델들을 재질별로 하나로 합쳐 빠르게 그립니다. */
export function bake(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const by = new Map<string, { m: THREE.Material; g: THREE.BufferGeometry[] }>();
  root.traverse((o) => {
    const h = o as THREE.Mesh; if (!h.isMesh) return;
    const m = h.material as THREE.Material, g = h.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(h.matrixWorld);
    if (h.matrixWorld.determinant() < 0 && g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }
    const e = by.get(m.name) ?? { m, g: [] }; e.g.push(g); by.set(m.name, e);
  });
  const out = new THREE.Group();
  for (const { m, g } of by.values()) { const h = new THREE.Mesh(mergeGeometries(g), m); h.castShadow = h.receiveShadow = true; out.add(h); }
  return out;
}
