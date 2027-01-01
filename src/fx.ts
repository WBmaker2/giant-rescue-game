/** 물, 불, 연기. 모두 작은 방울 모양 입자를 코드로 만들어 장난감 느낌을 냅니다. */
import * as THREE from 'three';

interface P { p: THREE.Vector3; v: THREE.Vector3; life: number; age: number; s0: number; s1: number; a: THREE.Color; b: THREE.Color; g: number; floor: number; end?: (at: THREE.Vector3) => void }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

class Blobs {
  mesh: THREE.InstancedMesh; private list: P[] = [];
  constructor(mat: THREE.Material, private max: number, detail = 1) {
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, detail), mat, max);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, C.set(0xffffff));
  }
  add(p: P) { if (this.list.length >= this.max) this.list.shift(); this.list.push(p); }
  clear() { this.list = []; }
  update(dt: number) {
    let n = 0; const keep: P[] = [];
    for (const q of this.list) {
      q.age += dt; q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt);
      if (q.age >= q.life || q.p.y < q.floor) { q.end?.(q.p); continue; }
      keep.push(q); const t = q.age / q.life, s = (q.s0 + (q.s1 - q.s0) * t) * Math.min(1, t * 8) * (t > 0.75 ? (1 - t) * 4 : 1);
      this.mesh.setMatrixAt(n, M.compose(q.p, Q, S.setScalar(Math.max(0.001, s)))); this.mesh.setColorAt(n, C.copy(q.a).lerp(q.b, t)); n++;
    }
    this.list = keep; this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
const col = (h: number) => new THREE.Color(h);
const FIRE = [col(0xfff0a0), col(0xffb02e), col(0xff5a1f)], SMOKE = [col(0x8a8290), col(0x5a5563), col(0xf4f7fb), col(0xd5e0ec)], WATER = [col(0xe8fbff), col(0x62c6ff), col(0x2f9bff)];
const CONFETTI = [0xff5147, 0xffcb3d, 0x3f8cff, 0x1fb5a8, 0xff9ebb].map(col);

export class Fx {
  group = new THREE.Group();
  private fireB = new Blobs(new THREE.MeshBasicMaterial({ toneMapped: false }), 700);
  private smokeB = new Blobs(new THREE.MeshLambertMaterial(), 400, 3);
  private waterB = new Blobs(new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false, emissive: 0x1d6fb8, emissiveIntensity: 0.25 }), 900);
  private bits = new Blobs(new THREE.MeshLambertMaterial(), 300, 0);
  private acc = { fire: 0, smoke: 0, water: 0 };
  constructor() { this.waterB.mesh.renderOrder = 5; /* 물줄기는 다리에 가려지지 않게 맨 앞에 그립니다 */ this.group.add(this.fireB.mesh, this.smokeB.mesh, this.waterB.mesh, this.bits.mesh); }
  clear() { for (const b of [this.fireB, this.smokeB, this.waterB, this.bits]) b.clear(); }
  private count(k: 'fire' | 'smoke' | 'water', rate: number, dt: number) { this.acc[k] += rate * dt; const n = Math.floor(this.acc[k]); this.acc[k] -= n; return Math.min(n, 30); }

  /** heat 1 = 활활, 0 = 꺼짐. wet 이면 하얀 김이 납니다. */
  fire(at: THREE.Vector3, w: number, d: number, heat: number, wet: boolean, dt: number) {
    const k = 0.3 + heat * 0.7;
    for (let i = this.count('fire', 110 * heat + 12, dt); i > 0; i--) {
      const e = Math.random(), p = at.clone().add(new THREE.Vector3(rnd(-w, w) * k, rnd(-0.1, 0.15), rnd(-d, d) * k));
      this.fireB.add({ p, v: new THREE.Vector3((at.x - p.x) * 0.9, rnd(1.5, 3.1) * k, (at.z - p.z) * 0.9), life: rnd(0.45, 0.85), age: 0, s0: rnd(0.2, 0.34) * k, s1: 0.03, a: FIRE[e > 0.35 ? 1 : 0], b: FIRE[2], g: 0, floor: -9 });
    }
    for (let i = this.count('smoke', wet ? 36 : 22 * k, dt); i > 0; i--) this.smokeB.add({
      p: at.clone().add(new THREE.Vector3(rnd(-w, w) * 0.6, wet ? 0.3 : 1.2 * k, rnd(-d, d) * 0.6)), v: new THREE.Vector3(rnd(0.1, 0.6), rnd(1.2, 2.1), rnd(-0.2, 0.2)),
      life: rnd(1.2, 2.1), age: 0, s0: 0.16, s1: rnd(0.34, 0.58), a: SMOKE[wet ? 2 : 0], b: SMOKE[wet ? 3 : 1], g: 0, floor: -9 });
  }
  /** 손끝에서 목표까지 포물선으로 날아가는 물줄기 */
  water(from: THREE.Vector3, to: THREE.Vector3, hit: boolean, dt: number) {
    const T = 0.5 + from.distanceTo(to) * 0.035, G = 9;
    for (let i = this.count('water', 240, dt); i > 0; i--) {
      const r = hit ? 0.35 : 0.5, goal = to.clone().add(new THREE.Vector3(rnd(-r, r), rnd(-0.2, 0.3), rnd(-r, r)));
      const vel = goal.sub(from).multiplyScalar(1 / T); vel.y += 0.5 * G * T;
      const lead = Math.random() * dt, p = from.clone().addScaledVector(vel, lead);
      this.waterB.add({ p, v: vel, life: T, age: lead, s0: rnd(0.1, 0.15), s1: rnd(0.16, 0.24), a: WATER[Math.random() < 0.25 ? 0 : 1], b: WATER[2], g: G, floor: -0.55, end: Math.random() < 0.35 ? (q) => this.splash(q) : undefined });
    }
  }
  splash(at: THREE.Vector3) { for (let i = 0; i < 2; i++) this.waterB.add({ p: at.clone(), v: new THREE.Vector3(rnd(-1.6, 1.6), rnd(1, 2.8), rnd(-1.2, 1.6)), life: rnd(0.25, 0.5), age: 0, s0: rnd(0.05, 0.1), s1: 0.02, a: WATER[0], b: WATER[1], g: 9, floor: -0.6 }); }
  dust(at: THREE.Vector3, n = 1) {
    for (let i = 0; i < n; i++) {
      this.smokeB.add({ p: at.clone().add(new THREE.Vector3(rnd(-0.4, 0.4), 0, rnd(-0.5, 0.5))), v: new THREE.Vector3(rnd(-0.4, 0.4), rnd(-0.6, 0.2), rnd(-0.2, 0.5)), life: rnd(0.5, 0.9), age: 0, s0: 0.06, s1: rnd(0.16, 0.3), a: col(0xfff4dc), b: col(0xd9d3c7), g: 0, floor: -9 });
      this.bits.add({ p: at.clone().add(new THREE.Vector3(rnd(-0.5, 0.5), -0.1, rnd(-0.5, 0.5))), v: new THREE.Vector3(rnd(-0.3, 0.3), 0, rnd(-0.2, 0.3)), life: 2, age: 0.25, s0: rnd(0.05, 0.11), s1: 0.06, a: col(0xd9d3c7), b: col(0xbdb6a8), g: 8, floor: -0.55, end: (q) => this.splash(q) });
    }
  }
  confetti(at: THREE.Vector3, n = 60) { for (let i = 0; i < n; i++) { const c = CONFETTI[i % 5]; this.bits.add({ p: at.clone(), v: new THREE.Vector3(rnd(-3, 3), rnd(3, 7), rnd(-3, 3)), life: rnd(1, 1.8), age: 0, s0: rnd(0.07, 0.13), s1: 0.06, a: c, b: c, g: 8, floor: -0.6 }); } }
  update(dt: number) { this.fireB.update(dt); this.smokeB.update(dt); this.waterB.update(dt); this.bits.update(dt); }
}
