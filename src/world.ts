/** 장난감 도시: 강, 다리, 건물, 자동차, 시민과 카메라 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Fx } from './fx';
import { ALONE, Giant, type Look } from './giant';
import { bake, type Kit } from './kit';
import { LOOKS } from './quality';
import { type BridgeIncident, type CarryIncident, type RockIncident } from './rules';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const DECK = { y: 4.5, z: -1.3, seg: 1.4, thick: 0.2, sag: 0.45 };
/** 불이 나는 건물 자리. 왼쪽·오른쪽을 번갈아 */
export const SITES = [
  { b: 'bld_apart', x: -8.7, z: -5.6, k: 1.3, top: 3.4, w: 0.95, d: 0.7 },
  { b: 'bld_brick', x: 8.7, z: -5.6, k: 1.45, top: 3.15, w: 0.95, d: 0.8 },
  { b: 'bld_tower', x: 9.0, z: -11.6, k: 1, top: 3.9, w: 0.65, d: 0.55 },
  { b: 'bld_round', x: -9.0, z: -11.6, k: 1.15, top: 3.7, w: 0.75, d: 0.7 },
];
/** 둘이 할 때: 조금 작아진 거인 둘이 돌 받침 위에 나란히 섭니다. */
const PAIR: Look[] = [{ x: -1.32, scale: 2.14, feet: 0.34 }, { x: 1.32, scale: 2.14, feet: 0.34 }];
const SECOND = { denim: 0xe0558a, denim_dark: 0xb23568, helmet: 0xfff4dc, helmet_band: 0x8a5be0, shirt_stripe: 0x3f8cff };
const CARS = ['car_red', 'car_bus', 'car_taxi', 'car_ice', 'car_blue'], CITS = ['cit_a', 'cit_b', 'cit_c', 'cit_d'];
interface Rider { o: THREE.Object3D; from: THREE.Vector3; t: number }
interface Ferry { inc: CarryIncident; x: number; islet: THREE.Object3D; pad: THREE.Object3D; riders: Rider[]; phase: string; giant: Giant }
interface Boulder { o: THREE.Object3D; v: THREE.Vector3; state: 'wait' | 'fall' | 'blocked' | 'hit' | 'gone'; t: number }
interface Hopper { o: THREE.Object3D; home: THREE.Vector3; phase: number; joy: number }
export type Shot = 'title' | 'play' | 'result';
const SHOTS: Record<Shot, [THREE.Vector3, THREE.Vector3]> = {
  title: [V(2.6, 3.3, -8.2), V(0.9, 2.5, 0)], play: [V(0, 11.6, 9.8), V(0, 3.0, -3.6)], result: [V(2.4, 3.6, -7.6), V(0.4, 2.7, 0)],
};

export class World {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 120);
  fx = new Fx(); giants: Giant[] = []; duo = false; private second!: Giant; shot: Shot = 'title'; shake = 0; private was: Shot = 'title';
  private look = SHOTS.title[1].clone(); private pos = SHOTS.title[0].clone();
  private joints = [0, 0, 0, 0, 0]; private segs: THREE.Object3D[] = []; private sag = 0;
  private cars: THREE.Object3D[] = []; private stroll: { o: THREE.Object3D; lane: 'x' | 'z'; v: number; at: number; c: number }[] = [];
  private crowd: Hopper[][] = []; private water: THREE.Mesh; private clouds: THREE.Object3D[] = [];
  private markers: THREE.Group[] = []; private glows: THREE.PointLight[] = []; private burning = 0; private open = 0; private stands: THREE.Object3D[] = [];
  private ferries: Ferry[] = []; private boulders: Boulder[] = []; private ring: THREE.Mesh; private shield: THREE.Mesh; private shieldK = 0; private boat: THREE.Object3D; private fill = new THREE.DirectionalLight(0xfff4e0, 0);

  private sun = new THREE.DirectionalLight(0xfff1d6, 2.7);
  constructor(private renderer: THREE.WebGLRenderer, private kit: Kit) {
    const s = this.scene; s.background = new THREE.Color(0xbfe9ff); s.fog = new THREE.Fog(0xbfe9ff, 24, 62);
    const pm = new THREE.PMREMGenerator(renderer); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.35;
    const sun = this.sun; sun.position.set(-8, 17, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, far: 50 }); sun.shadow.normalBias = 0.03; sun.target.position.set(0, 0, -5);
    this.fill.position.set(4, 6, -12); s.add(this.fill, sun, sun.target, new THREE.HemisphereLight(0xe8f6ff, 0xc9dca0, 1.1));

    // 움직이지 않는 도시
    const city = new THREE.Group(), put = (n: string, x: number, z: number, r = 0, k = 1) => { const o = kit.clone(n); o.position.set(x, 0, z); o.rotation.y = r; o.scale.multiplyScalar(k); city.add(o); return o; };
    const right = kit.clone('bank'), left = kit.clone('bank'); left.scale.x = -1; city.add(right, left);
    for (const t of SITES) put(t.b, t.x, t.z, 0, t.k);
    for (const m of [1, -1]) {
      const a = m > 0;
      put(a ? 'bld_house' : 'bld_cottage', m * 5.9, -5.2); put(a ? 'bld_cottage' : 'bld_shop', m * 5.9, -7.8, 0, 0.9); put(a ? 'bld_shop' : 'bld_house', m * 13.3, -5.4);
      put(a ? 'bld_school' : 'bld_apart', m * 13.4, -7.9, 0, 0.9); put(a ? 'bld_shop' : 'bld_brick', m * 6.0, -11.2); put(a ? 'bld_house' : 'bld_shop', m * 6.0, -13.8, 0, 0.9);
      put(a ? 'bld_brick' : 'bld_school', m * 13.5, -12.4); put(a ? 'bld_apart' : 'bld_shop', m * 6.0, -17.6); put(a ? 'bld_round' : 'bld_house', m * 8.9, -18.4); put(a ? 'bld_house' : 'bld_round', m * 13.4, -18.4);
      put(a ? 'bld_tower' : 'bld_apart', m * 6.2, -24); put('bld_brick', m * 9.4, -25); put('bld_shop', m * 13.6, -25); put(a ? 'bld_apart' : 'bld_tower', m * 12.4, -30); put('bld_house', m * 7, -30);
      for (const [x, z] of [[5.2, 0.6], [6, 2.2], [5.6, 4.2], [8.2, 1.2], [9, 3.4], [7.4, -2.2], [5.3, -2.1], [12.2, -1.8], [13, 1.4], [4.95, -4.0], [7.25, -4.0], [7.2, -6.6], [4.9, -10.2], [7.3, -12.6], [15.6, -9.3], [11.4, -14.6], [4.9, -16.4], [7.3, -19.8], [5, -20.8], [3.05, -4.6], [3.05, -7], [3.05, -11], [3.05, -14]])
        if (x > 4) put((Math.round(x * 7 + z * 3) & 1) ? 'tree_round' : 'tree_cone', m * x, z, x * 5, 0.75 + ((x * 13) % 1) * 0.35); else put('lamp', m * x, z);
      for (const x of [3.0, 6.7, 12.3]) { const p = kit.clone('bridge_pier'); p.position.set(m * x, DECK.y, DECK.z); city.add(p); }
      for (let k = 0; k < 9; k++) { const g = kit.clone('bridge_seg'); g.position.set(m * (2.8 + DECK.seg * (k + 0.5)), DECK.y, DECK.z); city.add(g); }
      const t = kit.clone('bridge_tower'); t.position.set(m * 3.0, DECK.y, DECK.z); city.add(t);
    }
    s.add(bake(city));
    for (const m of [1, -1]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(90, 110), new THREE.MeshStandardMaterial({ color: 0x9bdb72, roughness: 0.95 })); g.rotation.x = -Math.PI / 2; g.position.set(m * 48, -0.08, -30); s.add(g); }

    for (let i = 0; i < 4; i++) { const g = kit.clone('bridge_seg'); this.cast(g); this.segs.push(g); s.add(g); }
    for (const n of CARS) { const o = kit.clone(n); o.visible = false; this.cast(o); this.cars.push(o); s.add(o); }
    SITES.forEach((t, i) => this.crowd.push([-0.55, -0.18, 0.18, 0.55].map((dx, k) => { const o = kit.clone(CITS[(k + i) % 4]), home = V(t.x + dx, 0.03, t.z + 1.45); this.cast(o); o.position.copy(home); o.rotation.y = Math.PI; s.add(o); return { o, home, phase: k * 1.7, joy: 0 }; })));
    // 거리의 자동차와 강의 배는 계속 돌아다닙니다.
    const far = [['car_taxi', 'z', 3.68, 1.1], ['car_blue', 'z', -4.32, -0.9], ['car_red', 'z', 10.1, -1.2], ['car_ice', 'z', -10.1, 0.8], ['car_bus', 'z', 4.32, -1], ['car_red', 'z', -3.68, 1.2]] as const;
    far.forEach(([n, lane, c, v], i) => { const o = kit.clone(n); this.cast(o); s.add(o); this.stroll.push({ o, lane, v, c, at: -4 - i * 5 }); });
    this.boat = kit.clone('boat'); this.cast(this.boat); s.add(this.boat);
    for (let i = 0; i < 5; i++) { const c = kit.clone('cloud'); c.position.set(-16 + i * 8, 5.5 + (i % 2), -27 - (i % 3) * 3); c.scale.multiplyScalar(1.1 + (i % 3) * 0.3); this.clouds.push(c); s.add(c); }

    this.water = this.makeWater(); s.add(this.water);
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 24), new THREE.MeshBasicMaterial({ color: 0xff3b2f, toneMapped: false, depthTest: false, transparent: true })); cone.rotation.x = Math.PI;
      const rim = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, depthTest: false, transparent: true })); rim.rotation.x = Math.PI;
      rim.renderOrder = 6; cone.renderOrder = 7; rim.position.y = 0.02; const g = new THREE.Group(); g.add(rim, cone); g.visible = false; this.markers.push(g); s.add(g);
    }
    for (let i = 0; i < 2; i++) { const g = new THREE.PointLight(0xff8a2e, 0, 9, 1.5); this.glows.push(g); s.add(g); }
    // 바위가 떨어질 자리를 알려 주는 고리와, 손에서 나오는 방패
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: 0xff3b2f, toneMapped: false, depthTest: false, transparent: true, side: THREE.DoubleSide })); this.ring.renderOrder = 6; this.ring.visible = false;
    this.shield = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; uniform float t; void main(){ float r = length(u); float rim = smoothstep(.8, .95, r) * smoothstep(1., .97, r); float wave = smoothstep(.07, 0., abs(fract(r * 2.2 - t * 1.2) - .5) - .05); gl_FragColor = vec4(mix(vec3(.45,.86,1.), vec3(1.), rim), .30 + rim * .65 + wave * .16); }' }));
    this.shield.renderOrder = 4; this.shield.visible = false; s.add(this.ring, this.shield);
    this.giants = [new Giant(kit)]; this.second = new Giant(kit, { ...PAIR[1], paint: SECOND }); this.second.group.visible = false;
    for (const l of PAIR) { const o = kit.clone('stand'); o.position.set(l.x, l.feet + 0.02, 0.05); this.cast(o); o.visible = false; this.stands.push(o); s.add(o); }
    s.add(this.giants[0].group, this.second.group, this.fx.group);
    this.setDeck(0, 0);
  }
  /** 혼자 / 둘이 전환 */
  setDuo(on: boolean) {
    this.duo = on; this.giants = on ? [this.giants[0], this.second] : [this.giants[0]]; this.second.group.visible = on; this.stands.forEach((o) => { o.visible = on; });
    this.giants[0].place(on ? PAIR[0] : ALONE); if (on) this.second.place(PAIR[1]);
  }
  private cast(o: THREE.Object3D) { o.traverse((m) => { m.castShadow = m.receiveShadow = true; }); }
  private makeWater() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform float t;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
        void main(){
          vec2 p = w.xz; float a = sin(p.x * 2.1 + t * 1.1 + sin(p.y * 1.3)) + sin(p.y * 2.6 - t * 1.5 + sin(p.x * 1.7));
          vec3 c = mix(vec3(.16,.60,.90), vec3(.36,.78,.97), smoothstep(-1.2, 1.4, a));
          vec2 q = p * vec2(1.1, 2.2) + vec2(0., t * .55), i = floor(q), f = fract(q) - .5; float r = h(i);
          float dash = smoothstep(.07, .04, abs(f.y + (r - .5) * .5)) * smoothstep(.34, .28, abs(f.x)) * step(.62, r);
          c = mix(c, vec3(.9,.98,1.), dash * .75);
          float d = length(p); float ring = smoothstep(.06, .0, abs(fract(d * .9 - t * .5) - .5) - .03) * smoothstep(2.6, .9, d); c = mix(c, vec3(.93,.99,1.), ring * .6);
          c = mix(c, vec3(.93,.99,1.), smoothstep(2.36, 2.46, abs(p.x) + sin(p.y * 3. + t * 2.) * .05) * .8);
          float fog = smoothstep(24., 62., distance(w, cameraPosition)); gl_FragColor = vec4(mix(c, vec3(.75,.914,1.), fog), 1.);
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 110), mat); m.rotation.x = -Math.PI / 2; m.position.set(0, -0.42, -38); return m;
  }

  /** 그림 품질을 바꿉니다(quality.ts 의 LOOKS). */
  setLook(level: number) {
    const q = LOOKS[level], s = this.sun.shadow; this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio)); this.sun.castShadow = q.shadow > 0;
    if (q.shadow && s.mapSize.x !== q.shadow) { s.mapSize.set(q.shadow, q.shadow); s.map?.dispose(); s.map = null; }
  }
  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false); const a = w / h; this.camera.aspect = a;
    this.camera.fov = a >= 1.6 ? 45 : Math.min(75, 2 * Math.atan((Math.tan(22.5 / 57.3) * 1.6) / a) * 57.3); this.camera.updateProjectionMatrix();
  }
  /** 세계 좌표 → 화면 좌표(가로세로 비율을 맞춘 단위) */
  private project(p: THREE.Vector3) { const q = p.clone().project(this.camera); return { x: q.x * this.camera.aspect, y: q.y }; }
  sitePos(i: number) { const s = SITES[i]; return V(s.x, s.top + 0.1, s.z); }
  /** 거인 어깨에서 불까지의 화면 방향(라디안) */
  angleTo(i: number, g: Giant) { const a = this.project(g.group.position.clone().setY(2.3)), b = this.project(this.sitePos(i)); return Math.atan2(b.y - a.y, b.x - a.x); }

  /** 다리의 처진 정도(0~1)와 흔들림 */
  private setDeck(sag: number, tremble: number) {
    const shape = [0, 0.72, 1, 0.72, 0];
    this.joints = shape.map((k) => -k * sag * DECK.sag + k * (Math.random() - 0.5) * tremble);
    const up = this.open * this.open * (3 - 2 * this.open) * 1.28;
    this.segs.forEach((g, i) => {
      if (up > 0.002) { const m = i < 2 ? -1 : 1, d = DECK.seg * (i < 2 ? i + 0.5 : 3.5 - i); g.position.set(m * (2 * DECK.seg - Math.cos(up) * d), DECK.y + Math.sin(up) * d, DECK.z); g.rotation.set(0, 0, -m * up); return; }
      const a = this.joints[i], b = this.joints[i + 1], crack = sag * 0.05 * (i % 2 ? 1 : -1);
      g.position.set((i - 1.5) * DECK.seg, DECK.y + (a + b) / 2, DECK.z + crack); g.rotation.set(crack * 1.4, 0, Math.atan2(b - a, DECK.seg));
    });
  }
  private deckAt(x: number) { const u = x / DECK.seg + 2; if (u <= 0 || u >= 4) return { y: DECK.y, r: 0 }; const i = Math.floor(u), a = this.joints[i], b = this.joints[i + 1]; return { y: DECK.y + a + (b - a) * (u - i), r: Math.atan2(b - a, DECK.seg) }; }
  get gripY() { return DECK.y + this.joints[2] - DECK.thick - 0.02; }

  /** 다리 사고. held: 받치는 중 */
  bridge(inc: BridgeIncident | null, held: boolean, open: boolean, dt: number, time: number) {
    this.open = THREE.MathUtils.clamp(this.open + (open ? dt : -dt) / 0.9, 0, 1);
    const danger = inc && !inc.outcome, want = danger && !held ? 1 : inc?.outcome === 'lost' ? 1 : 0;
    this.sag += (want - this.sag) * (1 - Math.exp(-dt * (want ? 4 : 13)));
    this.setDeck(this.sag, danger ? (held ? 0.012 : 0.07) : 0);
    if (danger && !held && Math.random() < dt * 9) this.fx.dust(V((Math.random() - 0.5) * 4.6, DECK.y - 0.25, DECK.z + 0.5));
    if (danger && held && Math.random() < dt * 1.5) this.fx.dust(V((Math.random() - 0.5) * 4.6, DECK.y - 0.25, DECK.z + 0.5));
    this.cars.forEach((c, i) => {
      c.visible = !!inc && i < inc.cars; if (!inc || !c.visible) return;
      const x = inc.carX(i), d = this.deckAt(x), stop = danger && !held;
      c.position.set(x, d.y + 0.02 + (stop ? Math.abs(Math.sin(time * 16 + i)) * 0.03 : Math.abs(Math.sin(time * 22 + i)) * 0.012), DECK.z + 0.2); c.rotation.z = d.r;
    });
  }
  /** 이번 프레임의 불을 그리기 전에 부릅니다. */
  clearFires() { this.burning = 0; this.markers.forEach((m) => { m.visible = false; }); this.glows.forEach((g) => { g.intensity = 0; }); }
  burn(site: number, heat: number, wet: boolean, dt: number, time: number) {
    const s = SITES[site], p = this.sitePos(site), i = this.burning++; this.fx.fire(p, s.w, s.d, heat, wet, dt);
    const g = this.glows[i], m = this.markers[i]; if (g) { g.position.copy(p).add(V(0, 1, 1)); g.intensity = (18 + Math.random() * 10) * heat; }
    m.visible = true; m.position.copy(p).add(V(0, 2.1 + Math.abs(Math.sin(time * 4)) * 0.4, 0));
  }
  /** 물이 빗나갈 때 떨어지는 곳 */
  missPoint(x: number, y: number, g: Giant) { return V(g.group.position.x + x * 8, Math.max(0, 1.5 + y * 4), -4.5 - Math.max(0, y) * 4); }

  // ---------- 바위 ----------
  /** 방패로 막는 자리 */
  guard(side: number) { return V(side * 2.1, 5.5, -2.6); }
  startRocks(inc: RockIncident) { this.endRocks(); for (let i = 0; i < inc.rocks; i++) { const o = this.kit.clone('boulder'); o.scale.setScalar(1.05); this.cast(o); o.visible = false; this.scene.add(o); this.boulders.push({ o, v: V(), state: 'wait', t: 0 }); } }
  endRocks() { this.boulders.forEach((b) => this.scene.remove(b.o)); this.boulders = []; this.ring.visible = false; }
  rocks(inc: RockIncident | null, blocking: boolean, dt: number, time: number, say: (e: 'fall' | 'splash') => void) {
    const n = inc && !inc.outcome ? inc.next : -1, f = n >= 0 ? inc!.fall(n) : -1, P = this.guard(n >= 0 ? inc!.sideOf(n) : 1);
    this.ring.visible = n >= 0 && f > -0.45; // 고리가 줄어들어 바위와 만나는 순간에 막으면 됩니다.
    if (this.ring.visible) { this.ring.position.copy(P); this.ring.quaternion.copy(this.camera.quaternion); this.ring.scale.setScalar(1.15 + Math.max(0, 1 - Math.max(0, f)) * 1.7); (this.ring.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.4 * Math.sin(time * 14); }
    this.shieldK += ((blocking && n >= 0 ? 1 : 0) - this.shieldK) * (1 - Math.exp(-dt * 15)); this.shield.visible = this.shieldK > 0.03;
    if (n >= 0) this.shield.position.copy(P).add(V(0, -0.35, 0.3)); this.shield.quaternion.copy(this.camera.quaternion); this.shield.scale.setScalar(1.75 * this.shieldK); (this.shield.material as THREE.ShaderMaterial).uniforms.t.value = time;
    if (!inc) return;
    this.boulders.forEach((b, i) => {
      const side = inc.sideOf(i), Q = this.guard(side), from = V(side * 12.5, 6.4, -14), r = inc.result[i], k = inc.fall(i); b.t += dt;
      if (b.state === 'wait' && k > 0) { b.state = 'fall'; b.o.visible = true; say('fall'); }
      if (b.state === 'fall') {
        const u = Math.min(1, k); b.o.position.lerpVectors(from, Q, u).add(V(0, Math.sin(u * Math.PI) * 1.3, 0)); if (k > 1) b.o.position.add(V(0, -(k - 1) * 1.5, 0));
        if (r === 'blocked') { b.state = 'blocked'; b.v.set(-side * 1.9, 6.5, -4.2); this.fx.dust(Q, 5); this.shake = 0.6; }
        else if (r === 'hit') { b.state = 'hit'; b.t = 0; b.v.copy(b.o.position); }
      } else if (b.state === 'blocked') { b.v.y -= 12 * dt; b.o.position.addScaledVector(b.v, dt); if (b.o.position.y < -0.5) { b.state = 'gone'; b.o.visible = false; for (let j = 0; j < 22; j++) this.fx.splash(b.o.position.clone().setY(-0.3)); say('splash'); } }
      else if (b.state === 'hit') {
        const u = Math.min(1, b.t / 0.35), s = side < 0 ? 0 : 1; b.o.position.lerpVectors(b.v, this.sitePos(s), u);
        if (u >= 1) { b.state = 'gone'; b.o.visible = false; this.shake = 1.4; for (let j = 0; j < 5; j++) this.fx.dust(this.sitePos(s).add(V((j - 2) * 0.35, 0.5, 0.5)), 3); }
      }
      b.o.rotation.x += dt * 5; b.o.rotation.z += dt * 3 * side;
    });
  }

  // ---------- 시민 옮기기 ----------
  startCarry(inc: CarryIncident, giant: Giant) {
    const gx = giant.at.x, k = this.duo ? 0.72 : 1, islet = this.kit.clone('islet'), pad = this.kit.clone('safe_pad');
    islet.position.set(this.duo ? Math.sign(gx) * 0.6 : inc.side * 1.7, -0.42, -3.5); islet.scale.setScalar(k); pad.position.set(-inc.side * (this.duo ? 1.95 : 1.75), -0.36, -3.5); pad.scale.setScalar(k);
    for (const o of [islet, pad]) { this.cast(o); this.scene.add(o); }
    const riders = CITS.map((n) => { const o = this.kit.clone(n); o.scale.setScalar(this.duo ? 1.15 : 1.4); this.cast(o); this.scene.add(o); return { o, from: V(), t: 9 }; });
    this.ferries.push({ inc, x: gx, islet, pad, riders, phase: 'wait', giant });
  }
  endCarry() { for (const f of this.ferries) for (const o of [f.islet, f.pad, ...f.riders.map((r) => r.o)]) this.scene.remove(o); this.ferries = []; }
  /** 모은 손이 있어야 할 세계 좌표 */
  cupAt(hand: number, g: Giant) { return V(g.at.x + hand * (this.duo ? 1.15 : 1.75), this.duo ? 3.75 : 3.7, this.duo ? -1.1 : -1.35); }
  carry(dt: number, time: number, hop: (i: number) => void) {
    for (const f of this.ferries) {
      const lap = f.giant.lap(), moved = f.phase !== f.inc.phase; f.phase = f.inc.phase;
      f.riders.forEach((r, i) => {
        if (moved) { r.from.copy(r.o.position); r.t = -i * 0.07; hop(i); }
        r.t += dt; const a = (i / 4) * Math.PI * 2 + 0.6, c = Math.cos(a), s = Math.sin(a);
        const to = f.phase === 'wait' ? f.islet.position.clone().add(V(c * 0.3, this.duo ? 0.54 : 0.57, s * 0.3)) : f.phase === 'ride' ? lap.clone().add(V(c * 0.24, 0.14, s * 0.2)) : f.pad.position.clone().add(V(c * 0.33, 0.12, s * 0.33));
        const u = THREE.MathUtils.clamp(r.t / 0.5, 0, 1);
        if (u < 1) r.o.position.lerpVectors(r.from, to, u).add(V(0, Math.sin(u * Math.PI) * 1.1, 0)); else r.o.position.copy(to);
        const happy = f.phase === 'safe', wob = f.inc.rushing ? 0.5 : f.phase === 'ride' ? 0.08 : 0.14;
        if (u >= 1) r.o.position.y += Math.abs(Math.sin(time * (happy ? 8 : 10) + i)) * (happy ? 0.28 : f.phase === 'wait' ? 0.07 : 0);
        r.o.rotation.set(0, Math.PI + (happy ? time * 4 : Math.sin(time + i) * 0.5), Math.sin(time * 12 + i) * wob);
      });
    }
  }
  cheer(site: number) { this.crowd[site].forEach((h) => { h.joy = 3.5; }); }

  update(dt: number, time: number, fires: number[]) {
    (this.water.material as THREE.ShaderMaterial).uniforms.t.value = time;
    for (const c of this.stroll) { c.at += c.v * dt; if (c.at > 7) c.at = -34; if (c.at < -34) c.at = 7; c.o.position.set(c.c, 0.02, c.at); c.o.rotation.y = c.v > 0 ? -Math.PI / 2 : Math.PI / 2; }
    const b = ((time * 0.5) % 24); this.boat.position.set(-1.2 + Math.sin(time * 0.3) * 0.2, -0.42 + Math.sin(time * 2) * 0.03, -28 + b); this.boat.rotation.set(0, -Math.PI / 2, Math.sin(time * 1.6) * 0.05);
    this.clouds.forEach((c, i) => { c.position.x += dt * (0.15 + i * 0.03); if (c.position.x > 20) c.position.x = -20; });
    this.crowd.forEach((g, i) => g.forEach((h) => { // 불이 나면 발을 동동, 구하면 폴짝폴짝
      h.joy = Math.max(0, h.joy - dt); const hot = fires.includes(i), j = h.joy > 0;
      h.o.position.y = h.home.y + Math.abs(Math.sin(time * (j ? 8 : 11) + h.phase)) * (j ? 0.3 : hot ? 0.09 : 0); h.o.rotation.y = Math.PI + (j ? time * 4 : Math.sin(time * 1.5 + h.phase) * 0.4); h.o.rotation.z = hot ? Math.sin(time * 13 + h.phase) * 0.16 : 0;
    }));
    this.fx.update(dt);
    if (this.shot !== this.was) { if (this.was === 'play' || this.shot === 'play') this.cut(this.shot); this.was = this.shot; }
    this.fill.intensity = this.shot === 'play' ? 0 : 1.9;
    const [p, l] = SHOTS[this.shot], k = 1 - Math.exp(-dt * 2.6), sway = this.shot === 'play' ? 0 : Math.sin(time * 0.35) * 0.9;
    this.pos.lerp(p.clone().add(V(sway, 0, 0)), k); this.look.lerp(l, k); this.shake = Math.max(0, this.shake - dt * 1.6);
    this.camera.position.copy(this.pos).add(V((Math.random() - 0.5) * this.shake * 0.25, (Math.random() - 0.5) * this.shake * 0.25, 0)); this.camera.lookAt(this.look); this.camera.updateMatrixWorld();
  }
  cut(s: Shot) { this.shot = s; this.pos.copy(SHOTS[s][0]); this.look.copy(SHOTS[s][1]); }
  render() { this.renderer.render(this.scene, this.camera); }
}
