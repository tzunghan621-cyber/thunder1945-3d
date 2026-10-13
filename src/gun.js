// ============================================================
//  gun.js — 機砲（M10 雙武器之一）。
//  常駐自動射擊、直線往 +z 飛：玩家「開飛機對準敵機」就是瞄準。
//  渲染：單一 InstancedMesh（160 發 = 1 次 draw call），手機端負擔極小。
//  準星：機頭前方 z=30 / z=70 兩個框（Star Fox 式），讓 chase cam 下看得出彈道落點。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { GUN, LOCK } from './config.js';
import { scene, camera } from './three-setup.js';

// ---- 彈體（InstancedMesh）----
const roundGeo = new THREE.BoxGeometry(0.32, 0.32, 3.2); // 從機尾看是迎著彈道方向 → 要夠粗才看得見
const roundMat = new THREE.MeshBasicMaterial({ color: 0xfff2a0, fog: false });
const rounds = new THREE.InstancedMesh(roundGeo, roundMat, GUN.maxCount);
rounds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
rounds.count = 0;
rounds.frustumCulled = false;
scene.add(rounds);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _fwd = new THREE.Vector3(0, 0, 1);
const _dir = new THREE.Vector3();

// ---- 準星：近框（z=30）+ 遠框（z=70）；按住鎖定時遠框換成鎖定範圍圈 ----
function buildFrame(size, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false, fog: false });
  const t = size * 0.12, L = size * 0.45;
  for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const h = new THREE.Mesh(new THREE.PlaneGeometry(L, t), mat);
    h.position.set(sx * (size / 2 - L / 2), sy * size / 2, 0);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(t, L), mat);
    v.position.set(sx * size / 2, sy * (size / 2 - L / 2), 0);
    g.add(h, v);
  }
  g.renderOrder = 998;
  return g;
}
const nearFrame = buildFrame(2.2, 0x88ffaa);
const farFrame = buildFrame(3.6, 0x88ffaa);
const lockRingR = Math.tan(Math.acos(LOCK.coneCos)) * LOCK.reticleZ; // 鎖定圓錐在 reticleZ 處的半徑
const lockRing = new THREE.Mesh(
  new THREE.RingGeometry(lockRingR - 0.25, lockRingR + 0.25, 48),
  new THREE.MeshBasicMaterial({ color: 0xff5555, transparent: true, opacity: 0.55, depthTest: false, fog: false, side: THREE.DoubleSide })
);
lockRing.renderOrder = 998;
for (const o of [nearFrame, farFrame, lockRing]) { o.visible = false; scene.add(o); }

/** 依火力等級發一輪（多管左右分佈、外側微散）。 */
function fireVolley() {
  const lv = G.powerLevel;
  const n = GUN.streams[lv];
  for (let i = 0; i < n; i++) {
    if (G.gunRounds.length >= GUN.maxCount) return;
    const k = i - (n - 1) / 2; // -1,0,1
    const vx = -Math.sin(k * GUN.spread) * GUN.speed; // 世界 -x = 螢幕右；k>0 往螢幕右散
    const vz = Math.cos(k * GUN.spread) * GUN.speed;
    const x = G.px - k * GUN.streamGap;
    G.gunRounds.push({
      pos: new THREE.Vector3(x, G.py, G.pz + 2.2),
      prev: new THREE.Vector3(x, G.py, G.pz + 2.2),
      vel: new THREE.Vector3(vx, 0, vz),
      life: GUN.life,
      radius: GUN.radius,
    });
  }
}

/** 每幀：自動射擊 + 彈道推進 + 寫入 instance 矩陣 + 準星。dt 為幀單位。 */
export function updateGun(dt) {
  // 自動射擊（翻滾中不射：翻滾是閃避動作，有取捨）
  G.gunTimer -= dt;
  if (G.gunTimer <= 0 && G.rollT <= 0) {
    fireVolley();
    let iv = GUN.interval[G.powerLevel];
    if (G.rapidBuff > 0) iv *= GUN.rapidMul;
    G.gunTimer += iv;
    if (G.gunTimer < 0) G.gunTimer = 0;
  }
  // 推進 + 回收（swap-remove：順序不重要，O(1)）
  const arr = G.gunRounds;
  for (let i = arr.length - 1; i >= 0; i--) {
    const r = arr[i];
    r.prev.copy(r.pos);
    r.pos.addScaledVector(r.vel, dt);
    r.life -= dt;
    if (r.life <= 0) { arr[i] = arr[arr.length - 1]; arr.pop(); }
  }
  syncInstances();
  // 準星：跟機頭（機砲直線飛 → 準星就是彈道）
  nearFrame.visible = farFrame.visible = true;
  nearFrame.position.set(G.px, G.py, G.pz + 30);
  farFrame.position.set(G.px, G.py, G.pz + LOCK.reticleZ);
  lockRing.position.copy(farFrame.position);
  lockRing.visible = G.lockHeld;
  farFrame.visible = !G.lockHeld;
  for (const o of [nearFrame, farFrame, lockRing]) o.quaternion.copy(camera.quaternion);
}

function syncInstances() {
  const arr = G.gunRounds;
  for (let i = 0; i < arr.length; i++) {
    const r = arr[i];
    _dir.copy(r.vel).normalize();
    _q.setFromUnitVectors(_fwd, _dir);
    _m.compose(r.pos, _q, _s);
    rounds.setMatrixAt(i, _m);
  }
  rounds.count = arr.length;
  rounds.instanceMatrix.needsUpdate = true;
}

/** 命中回收（collisions.js 呼叫；i = G.gunRounds 索引）。 */
export function killRound(i) {
  const arr = G.gunRounds;
  arr[i] = arr[arr.length - 1];
  arr.pop();
}

/** 重開清空。 */
export function resetGun() {
  G.gunRounds.length = 0;
  G.gunTimer = 0;
  rounds.count = 0;
  nearFrame.visible = farFrame.visible = lockRing.visible = false;
}
