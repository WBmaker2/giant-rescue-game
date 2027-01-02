/** 카메라 연결 + MediaPipe 관절 인식. 영상은 이 브라우저 밖으로 나가지 않습니다.
 *  interactive-run-game 의 방식을 이어받아, 둘이 할 때는 화면을 반씩 나누어 각자 한 사람을 따라갑니다. */
import { FilesetResolver, PoseLandmarker, type Landmark, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { sameBody, type Spot } from './gesture';
import { Flow } from './alive';

const LOCAL = 'models/pose_landmarker_full.task';
const REMOTE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task';

export class Camera {
  video = document.createElement('video');
  private flow = new Flow(this.video); private stream: MediaStream | null = null;
  async open(deviceId?: string, testVideo?: string | null) {
    this.stop();
    const v = this.video;
    v.muted = true; v.playsInline = true;
    if (testVideo) { v.src = testVideo; v.loop = true; }
    else {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }) },
      });
      v.srcObject = this.stream;
    }
    this.flow.reset(); await v.play();
  }
  get current() { return this.stream?.getVideoTracks()[0]?.getSettings().deviceId; }
  /** 카메라가 뽑히거나 꺼졌는지 */
  get ended() { return !!this.stream && !this.stream.active; }
  /** 연결은 살아 있는데 화면만 멈췄는지. 카메라를 쓰는 동안 매 화면마다 봅니다. */
  get stuck() { return !!this.stream?.active && this.flow.stuck(performance.now()); }
  stop() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.video.srcObject = null; }
  async devices() { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); }
}

/** 영상에서 볼 부분. 거울에 비친 모습 기준입니다. */
export type Part = 'full' | 'left' | 'right';
const OVER = 0.4;

/** 한 사람을 따라가며 관절을 읽습니다. */
export class PoseEye {
  part: Part = 'full';
  other: PoseEye | null = null;
  spot: (Spot & { t: number }) | null = null;
  /** x 는 자기 칸 기준(0~1) */
  landmarks: NormalizedLandmark[] | null = null;
  world: Landmark[] | null = null;
  cost = 0;
  private lm: PoseLandmarker | null = null;
  private lastTime = -1;
  private crop = document.createElement('canvas');
  constructor(private cam: Camera) {}

  get region() { const w = this.cam.video.videoWidth, h = this.cam.video.videoHeight; return this.part === 'full' ? { x: 0, w, h } : { x: this.part === 'left' ? w / 2 : 0, w: w / 2, h }; }
  private get wide() { const r = this.region, e = this.part === 'full' ? 0 : Math.round(r.w * OVER); return { x: this.part === 'left' ? r.x - e : r.x, w: r.w + e, h: r.h }; }
  reset(part: Part, other: PoseEye | null) { this.part = part; this.other = other; this.landmarks = this.world = this.spot = null; this.lastTime = -1; }
  get aspect() { const r = this.region; return r.h ? r.w / r.h : 4 / 3; }

  async loadModel() {
    if (this.lm) return;
    const files = await FilesetResolver.forVisionTasks(new URL('wasm', document.baseURI).href);
    const local = await fetch(LOCAL, { method: 'HEAD' }).then((r) => r.ok && !r.headers.get('content-type')?.includes('html')).catch(() => false);
    const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: local ? new URL(LOCAL, document.baseURI).href : REMOTE, delegate },
      runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    this.lm = await make('GPU').catch(() => make('CPU'));
  }

  /** 새 카메라 프레임이 있으면 분석하고 true 를 돌려줍니다. */
  detect(now: number): boolean {
    const v = this.cam.video;
    if (!this.lm || v.readyState < 2 || v.currentTime === this.lastTime) return false;
    this.lastTime = v.currentTime;
    const t0 = performance.now(), r = this.region, f = this.wide;
    const rival = this.other?.spot && now - this.other.spot.t < 400 ? this.other.spot : null;
    let src: HTMLVideoElement | HTMLCanvasElement = v;
    if (this.part !== 'full') {
      const c = src = this.crop, h = Math.min(480, r.h), k = h / f.h, w = Math.round(f.w * k), g = c.getContext('2d')!;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      g.drawImage(v, f.x, 0, f.w, f.h, 0, 0, w, h);
      if (!this.landmarks) { // 나를 새로 찾는 중에는 내 칸만 보고, 넘어온 옆 사람은 가립니다.
        g.fillStyle = '#888'; g.fillRect(this.part === 'left' ? 0 : r.w * k, 0, (f.w - r.w) * k, h);
        if (rival) g.fillRect((rival.x - rival.torso * 0.8 - f.x) * k, 0, rival.torso * 1.6 * k, h);
      }
    }
    const res = this.lm.detectForVideo(src, now);
    let lm: NormalizedLandmark[] | null = res.landmarks[0] ?? null;
    if (lm && this.part !== 'full') {
      const p = lm, X = (i: number) => f.x + p[i].x * f.w, Y = (i: number) => p[i].y * f.h;
      const spot = { x: (X(11) + X(12)) / 2, torso: Math.max(Math.abs(X(11) - X(12)), Math.abs(Y(23) + Y(24) - Y(11) - Y(12)) / 2), home: r.x + r.w / 2 };
      if (rival && sameBody(spot, this.landmarks ? this.spot : null, rival)) lm = null;
      else { this.spot = { ...spot, t: now }; lm = p.map((q) => ({ ...q, x: (f.x + q.x * f.w - r.x) / r.w })); }
    }
    this.landmarks = lm;
    this.world = lm ? res.worldLandmarks[0] ?? null : null;
    this.cost += (performance.now() - t0 - this.cost) * 0.1;
    return true;
  }
}
