// ============================================================
//  gun.js — 機砲（M10 雙武器之一）。
//  常駐自動射擊、直線往 +z 飛：玩家「開飛機對準敵機」就是瞄準。
//  渲染：單一 InstancedMesh（160 發 = 1 次 draw call），手機端負擔極小。
//  準星：機頭前方 z=30 / z=70 兩個框（Star Fox 式），讓 chase cam 下看得出彈道落點。
//  瞄準輔助（M12）：機頭 ±5° 內有敵機 → 整輪彈道修正朝它；準星連動滑到目標上、變黃（GUN.assistCos）。
//  命中標記：機砲打中準星閃白、擊落閃橘。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { GUN, LOCK } from './config.js';
import { scene, camera } from './three-setup.js';
import { createGlowLayer } from './fx.js';
import { on } from './events.js';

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
const _aimPt = new THREE.Vector3(0, 8, 70), _aimGoal = new THREE.Vector3();

// ---- 準星：近框（z=30）+ 遠框（z=70）；按住鎖定時遠框換成鎖定範圍圈 ----
function buildFrame(size, color, mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthTest: false, fog: false })) {
  const g = new THREE.Group();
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
const frameMat = new THREE.MeshBasicMaterial({ color: 0x88ffaa, transparent: true, opacity: 0.8, depthTest: false, fog: false });
const farFrame = buildFrame(3.6, 0x88ffaa, frameMat);
const tracer = createGlowLayer(GUN.maxCount + 4);
let muzzle = 0;
const lockRingR = Math.tan(Math.acos(LOCK.coneCos)) * LOCK.reticleZ; // 鎖定圓錐在 reticleZ 處的半徑
const lockRing = new THREE.Mesh(
  new THREE.RingGeometry(lockRingR - 0.25, lockRingR + 0.25, 48),
  new THREE.MeshBasicMaterial({ color: 0xff5555, transparent: true, opacity: 0.55, depthTest: false, fog: false, side: THREE.DoubleSide })
);
lockRing.renderOrder = 998;
for (const o of [nearFrame, farFrame, lockRing]) { o.visible = false; scene.add(o); }

/** 瞄準輔助目標：機頭 ±7° 圓錐內、最接近準星中心的敵機（裝甲中的 boss 核心除外）。 */
let assistTarget = null;
function findAssistTarget() {
  let best = null, bestCos = GUN.assistCos;
  for (const e of G.enemies) {
    if (e.type === 'boss' && e.podsAlive > 0) continue;
    const dx = e.pos.x - G.px, dy = e.pos.y - G.py, dz = e.pos.z - G.pz;
    if (dz < 4) continue;
    const d = Math.hypot(dx, dy, dz);
    if (d > GUN.assistRange) continue;
    const c = dz / d;
    if (c > bestCos) { bestCos = c; best = e; }
  }
  return best;
}

/** 依火力等級發一輪（多管左右分佈、外側微散；有輔助目標就整輪朝它修正）。 */
function fireVolley() {
  const lv = G.powerLevel;
  const n = GUN.streams[lv];
  // 基準方向：有目標 → 朝目標（領先量不算：敵機相對彈速很慢）；沒有 → 正前方
  if (assistTarget) _dir.set(assistTarget.pos.x - G.px, assistTarget.pos.y - G.py, assistTarget.pos.z - G.pz - 2.2).normalize();
  else _dir.set(0, 0, 1);
  for (let i = 0; i < n; i++) {
    if (G.gunRounds.length >= GUN.maxCount) return;
    const k = i - (n - 1) / 2; // -1,0,1
    const a = -k * GUN.spread; // 世界 -x = 螢幕右；k>0 往螢幕右散
    const vx = (_dir.x * Math.cos(a) + _dir.z * Math.sin(a)) * GUN.speed;
    const vz = (_dir.z * Math.cos(a) - _dir.x * Math.sin(a)) * GUN.speed;
    const x = G.px - k * GUN.streamGap;
    G.gunRounds.push({
      pos: new THREE.Vector3(x, G.py, G.pz + 2.2),
      prev: new THREE.Vector3(x, G.py, G.pz + 2.2),
      vel: new THREE.Vector3(vx, _dir.y * GUN.speed, vz),
      life: GUN.life,
      radius: GUN.radius,
    });
  }
  muzzle = 3; // 槍口焰持續幀數
}

/** 每幀：自動射擊 + 彈道推進 + 寫入 instance 矩陣 + 準星。dt 為幀單位。 */
export function updateGun(dt) {
  assistTarget = findAssistTarget();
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
  // 曳光：每顆彈頭一個發光點（InstancedMesh 從機尾看只剩一個點，加光點才看得出彈道）+ 槍口焰
  tracer.begin();
  for (const r of arr) tracer.add(r.pos.x, r.pos.y, r.pos.z, 0xffe070, 1.1, 1);
  if (muzzle > 0) { muzzle -= dt; tracer.add(G.px, G.py, G.pz + 2.6, 0xfff0b0, 1.6, 1); }
  // 準星連動（M12.1）：準星 = 實際彈道。沒目標 → 正前方；輔助抓到目標 → 遠框滑到目標身上、
  // 近框落在「機頭 → 目標」連線的 z=30 處。平滑跟隨（不瞬移，換目標時看得出準星在轉）。
  if (assistTarget) _aimGoal.copy(assistTarget.pos);
  else _aimGoal.set(G.px, G.py, G.pz + LOCK.reticleZ);
  _aimPt.lerp(_aimGoal, 1 - Math.pow(1 - 0.35, dt));
  _aimPt.z = Math.max(_aimPt.z, G.pz + 12);
  const k = 30 / (_aimPt.z - G.pz);
  nearFrame.visible = farFrame.visible = true;
  nearFrame.position.set(G.px + (_aimPt.x - G.px) * k, G.py + (_aimPt.y - G.py) * k, G.pz + 30);
  farFrame.position.copy(_aimPt);
  // 鎖定圈是「機頭前方圓錐」，跟著機頭，不跟輔助目標
  lockRing.position.set(G.px, G.py, G.pz + LOCK.reticleZ);
  lockRing.visible = G.lockHeld;
  farFrame.visible = !G.lockHeld;
  // 準星回饋：抓到目標 → 黃、略縮；命中 → 閃白放大（hit marker）；擊落 → 閃橘
  const on = !!assistTarget;
  if (hitMark > 0) hitMark -= dt;
  const hm = Math.max(0, hitMark) / 8;
  frameMat.color.setHex(hm > 0 ? (killMark ? 0xff7a30 : 0xffffff) : on ? 0xffe060 : 0x88ffaa);
  frameMat.opacity = on || hm > 0 ? 1 : 0.8;
  // 遠框在目標上：大小跟著距離縮放，螢幕上看起來一樣大
  const distScale = (_aimPt.z - G.pz) / LOCK.reticleZ;
  farFrame.scale.setScalar(((on ? 0.8 : 1) + hm * 0.45) * distScale);
  for (const o of [nearFrame, farFrame, lockRing]) o.quaternion.copy(camera.quaternion);
}

// 命中標記：機砲打中 → 準星閃白放大；機砲擊落 → 閃橘（「這發有中」的即時確認）
let hitMark = 0, killMark = false;
on('hit', ({ src }) => { if (src === 'gun') { hitMark = 8; killMark = false; } });
on('kill', ({ src }) => { if (src === 'gun') { hitMark = 12; killMark = true; } });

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

/** debug：準星（遠框）目前位置。 */
export function getAimPoint() { return _aimPt; }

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
  tracer.begin();
  assistTarget = null;
  nearFrame.visible = farFrame.visible = lockRing.visible = false;
}
