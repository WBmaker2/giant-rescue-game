/** 사용자의 관절을 따라 움직이는 거인. 뒤에서 보므로 내 오른팔 = 거인 오른팔(화면 오른쪽)입니다. */
import * as THREE from 'three';
import type { Pt, Side } from './gesture';
import type { Kit } from './kit';

/** x: 서 있는 자리, scale: 크기, feet: 발 높이, paint: 재질 이름별 색(둘째 거인 구분용) */
export interface Look { x: number; scale: number; feet: number; paint?: Record<string, number> }
export const ALONE: Look = { x: 0, scale: 2.6, feet: -0.55 };
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const UPPER = 0.38, PALM = 0.5, TIP = 0.67, HIP = 0.5, SHOULDER = 0.5, TOP = 0.66;
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export interface GiantInput {
  dt: number; time: number; world: Pt[] | null; /** 좌우로 선 자리 */ offset: number;
  /** 받칠 다리 밑면 높이와 앞뒤 위치 */ grip: { y: number; z: number } | null;
  /** 물을 쏘는 팔과 목표 */ aim: { side: Side; to: THREE.Vector3 | null } | null;
  /** 두 손을 내밀어 막을 곳 */ block?: THREE.Vector3 | null; /** 모은 손의 위치(세계 좌표) */ cup?: THREE.Vector3 | null;
  wave: boolean; look: THREE.Vector3 | null;
}

export class Giant {
  group = new THREE.Group();
  private body: THREE.Object3D; private head: THREE.Object3D;
  private ua: Record<Side, THREE.Object3D>; private fa: Record<Side, THREE.Object3D>; private faPoint: Record<Side, THREE.Object3D>;
  private legs: THREE.Object3D[] = [];
  private dU: Record<Side, THREE.Vector3> = { R: v(0.25, -1, 0), L: v(-0.25, -1, 0) };
  private dF: Record<Side, THREE.Vector3> = { R: v(0.1, -1, -0.15), L: v(-0.1, -1, -0.15) };
  private up = v(0, 1, 0); private headQ = new THREE.Quaternion(); private gripK = 0; private cupK = 0; private blockK = 0; private yaw = 0; private aimK: Record<Side, number> = { R: 0, L: 0 };

  constructor(kit: Kit, public at: Look = ALONE) {
    const dyed = new Map<string, THREE.Material>();
    const dye = (m: THREE.Material) => { const c = at.paint?.[m.name]; if (c === undefined) return m; if (!dyed.has(m.name)) { const n = m.clone() as THREE.MeshStandardMaterial; n.color.set(c); dyed.set(m.name, n); } return dyed.get(m.name)!; };
    const add = (n: string) => { const o = kit.clone(n); o.traverse((m) => { m.castShadow = true; m.receiveShadow = true; const h = m as THREE.Mesh; if (h.isMesh) h.material = dye(h.material as THREE.Material); }); this.group.add(o); return o; };
    this.body = add('giant_torso'); this.head = add('giant_head');
    this.ua = { R: add('giant_upperarm'), L: add('giant_upperarm') };
    this.fa = { R: add('giant_forearm'), L: add('giant_forearm') };
    this.faPoint = { R: add('giant_forearm_point'), L: add('giant_forearm_point') };
    for (const s of ['R', 'L'] as const) { const m = s === 'R' ? 1 : -1; this.fa[s].scale.x = this.faPoint[s].scale.x = m; }
    for (const x of [0.15, -0.15]) { const a = add('giant_thigh'), b = add('giant_shin'); a.position.set(x, HIP, 0); b.position.set(x, 0.38, 0); this.legs.push(a, b); }
    this.place(at);
  }

  place(l: Look) { this.at = { ...l, paint: this.at.paint }; this.group.scale.setScalar(l.scale); this.group.position.set(l.x, l.feet, 0); }
  /** 두 손바닥 사이(시민이 타는 자리) */
  lap() { return this.palm('R').add(this.palm('L')).multiplyScalar(0.5); }
  /** 세계 좌표의 어깨 */
  shoulder(s: Side) { return this.group.localToWorld(this.localShoulder(s)); }
  private localShoulder(s: Side) { return v(s === 'R' ? 0.32 : -0.32, SHOULDER, 0).applyQuaternion(this.body.quaternion).add(this.body.position); }
  /** 세계 좌표의 손끝 */
  tip(s: Side) { return this.fa[s].localToWorld(v(0, -TIP, 0)); }
  palm(s: Side) { return this.fa[s].localToWorld(v(0, -PALM, 0)); }

  update(i: GiantInput) {
    const { dt, world: w } = i, ease = (r: number) => 1 - Math.exp(-dt * r), breathe = Math.sin(i.time * 2) * 0.006;
    const duo = this.at.x !== 0, lean = i.cup ? (i.cup.x - this.at.x) * 0.2 : THREE.MathUtils.clamp(i.offset * 0.5, -0.7, 0.7) * (duo ? 0.3 : 1), x = this.at.x + lean; this.group.position.x += (x - this.group.position.x) * ease(8);
    const U = { R: v(0.25, -1, 0.05), L: v(-0.25, -1, 0.05) }, F = { R: v(0.08, -1, -0.2), L: v(-0.08, -1, -0.2) }, up = v(0, 1, -0.05);
    if (i.wave) { U.R.set(0.75, 0.6, 0); F.R.set(0.25 + Math.sin(i.time * 7) * 0.45, 1, 0); U.L.set(-0.6, -0.8, 0); F.L.set(0.55, -0.55, 0.1); }
    if (w) {
      const at = (n: number, z = 0.9) => v(-w[n].x, -w[n].y, w[n].z * z), seen = (n: number) => (w[n].visibility ?? 1) > 0.25;
      for (const [s, a, b, c] of [['R', 12, 14, 16], ['L', 11, 13, 15]] as const) {
        if (seen(b)) U[s].copy(at(b).sub(at(a)));
        if (seen(c)) F[s].copy(at(c).sub(at(b)));
      }
      up.copy(at(11, 0.3).add(at(12, 0.3)).sub(at(23, 0.3)).sub(at(24, 0.3))).normalize(); up.z = THREE.MathUtils.clamp(up.z, -0.2, 0.12) - 0.04; up.x = THREE.MathUtils.clamp(up.x, -0.4, 0.4);
    }
    this.up.lerp(up.normalize(), ease(10)).normalize();
    this.yaw += ((i.cup ? THREE.MathUtils.clamp((this.group.position.x - i.cup.x) * 0.35, -0.55, 0.55) : 0) - this.yaw) * ease(9);
    this.body.quaternion.setFromUnitVectors(UP, this.up).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.yaw)); this.body.position.set(0, HIP + breathe, 0);

    this.gripK += ((i.grip ? 1 : 0) - this.gripK) * ease(i.grip ? 14 : 9);
    this.cupK += ((i.cup ? 1 : 0) - this.cupK) * ease(11); this.blockK += ((i.block ? 1 : 0) - this.blockK) * ease(14);
    const S = this.at.scale;
    for (const s of ['R', 'L'] as const) {
      const m = s === 'R' ? 1 : -1, sh = this.localShoulder(s), aiming = i.aim?.side === s;
      U[s].normalize(); F[s].normalize();
      const reach = (t: THREE.Vector3, pole: THREE.Vector3, k: number) => { // 손바닥이 t 에 닿도록 팔꿈치를 굽힙니다.
        const d = t.sub(sh), n = Math.min(d.length(), UPPER + PALM - 0.004), dir = d.normalize();
        const along = (UPPER * UPPER - PALM * PALM + n * n) / (2 * n); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
        const el = dir.clone().multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, UPPER * UPPER - along * along)));
        U[s].lerp(el.clone().normalize(), k); F[s].lerp(dir.multiplyScalar(n).sub(el).normalize(), k);
      };
      if (this.gripK > 0.01 && i.grip) { // 손바닥이 다리 밑면에 딱 닿도록 팔을 맞춥니다.
        const natural = sh.x + U[s].x * UPPER + F[s].x * PALM;
        reach(v(THREE.MathUtils.clamp(natural * m, 0.34, 0.62) * m, (i.grip.y - this.at.feet) / S, i.grip.z / S), v(m, -0.1, 0.1), this.gripK);
      }
      if (i.cup) { const t = this.group.worldToLocal(i.cup.clone()); t.x += m * 0.07; reach(t, v(m * 0.8, -1, 0.2), this.cupK); }
      if (i.block) { const d = this.group.worldToLocal(i.block.clone()).sub(sh); d.x += m * 0.12; d.normalize(); U[s].lerp(d, 0.85 * this.blockK); F[s].lerp(d, 0.9 * this.blockK); }
      this.aimK[s] += ((aiming ? 1 : 0) - this.aimK[s]) * ease(10);
      if (aiming && i.aim!.to) { // 맞는 쪽을 가리키면 손끝이 불을 똑바로 향합니다.
        const d = this.group.worldToLocal(i.aim!.to.clone()).sub(sh).normalize();
        U[s].lerp(d, 0.75 * this.aimK[s]); F[s].lerp(d, 0.9 * this.aimK[s]);
      }
      const k = ease(22);
      for (const [cur, want] of [[this.dU[s], U[s]], [this.dF[s], F[s]]] as const) { cur.lerp(want.normalize(), k); if (cur.lengthSq() < 0.02) cur.copy(want); cur.normalize(); }
      this.ua[s].position.copy(sh); this.ua[s].quaternion.setFromUnitVectors(DOWN, this.dU[s]);
      for (const f of [this.fa[s], this.faPoint[s]]) { f.position.copy(sh).addScaledVector(this.dU[s], UPPER); f.quaternion.setFromUnitVectors(DOWN, this.dF[s]); }
      this.faPoint[s].visible = this.aimK[s] > 0.4; this.fa[s].visible = !this.faPoint[s].visible;
    }
    const q = this.body.quaternion.clone();
    if (i.look) { const d = this.group.worldToLocal(i.look.clone()).sub(v(0, HIP + TOP, 0)); q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, THREE.MathUtils.clamp(Math.atan2(-d.x, -d.z), -0.75, 0.75), 0, 'YXZ'))); }
    else if (i.grip) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.16, 0, 0)));
    else if (!i.wave) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, Math.sin(i.time * 0.6) * 0.25, 0)));
    this.headQ.slerp(q, ease(6)); this.head.quaternion.copy(this.headQ);
    this.head.position.copy(v(0, TOP, 0).applyQuaternion(this.body.quaternion).add(this.body.position));
    this.group.updateMatrixWorld(true);
  }
}
