// ============================================================
//  bullets.js — 玩家子彈（3D，導引式）。
//  發射時鎖「前方圓錐內最近敵機」，子彈帶轉向率彎過去
//  （現代戰機導引感）；無目標時直線飛。
//  object pool 避免每幀 new Mesh；碰撞只依賴 pos + radius（sphere）。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { BULLET, PLAYER, HOMING } from './config.js';
import { scene, camera } from './three-setup.js';

const _dir = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _fwd = new THREE.Vector3(0, 0, 1); // +z 前進方向（鎖定圓錐判定 + 子彈朝向）

// ---- 子彈池（預建 maxCount 個 mesh，hidden 待用）----
const pool = [];
const bulletGeo = new THREE.CylinderGeometry(0.35, 0.35, BULLET.visualLength * 1.8, 6);
bulletGeo.rotateX(Math.PI / 2); // 圓柱預設沿 y，旋轉成沿 z
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffff88 });

for (let i = 0; i < BULLET.maxCount; i++) {
  const m = new THREE.Mesh(bulletGeo, bulletMat);
  m.visible = false;
  scene.add(m);
  pool.push(m);
}
let poolCursor = 0;

// ---- 拖尾線池（跟子彈池配對，每發一條 Line：歷史軌跡 + 頭亮尾暗漸淡）----
const TRAIL_LEN = 6; // 歷史點數（線長 ≈ TRAIL_LEN × 子彈每幀位移）
const trailPool = [];
const trailMat = new THREE.LineBasicMaterial({
  color: 0xffcc55,
  transparent: true,
  opacity: 0.85,
  vertexColors: true,
});
for (let i = 0; i < BULLET.maxCount; i++) {
  const geo = new THREE.BufferGeometry();
  const posArr = new Float32Array(TRAIL_LEN * 3);
  const colArr = new Float32Array(TRAIL_LEN * 3);
  for (let k = 0; k < TRAIL_LEN; k++) {
    const t = 1 - k / (TRAIL_LEN - 1); // 頭 1 → 尾 0（漸淡）
    colArr[k * 3] = 1.0 * t;
    colArr[k * 3 + 1] = 0.8 * t;
    colArr[k * 3 + 2] = 0.3 * t;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  const line = new THREE.Line(geo, trailMat);
  line.visible = false;
  line.frustumCulled = false;
  scene.add(line);
  trailPool.push(line);
}

// ---- 鎖定 reticle（被鎖敵機上的紅色菱形框，billboard 面向鏡頭，脈動強化鎖定感）----
const reticle = new THREE.Group();
const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4444, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
const ring = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.2, 4), ringMat);
reticle.add(ring);
// 中心點（瞄準感）
const dot = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), ringMat);
reticle.add(dot);
// 四角刻度（瞄準框感）
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
  const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.0), ringMat);
  tick.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0);
  tick.rotation.z = a - Math.PI / 2;
  reticle.add(tick);
}
reticle.visible = false;
scene.add(reticle);
let _reticleT = 0; // 脈動時鐘

/** 找鎖定目標：前方圓錐（±45°）+ 距離內最近敵機。無則 null。 */
export function findLockTarget(skip) {
  let best = null, bestDist = HOMING.lockRange;
  for (const e of G.enemies) {
    // 玩家→敵機向量（sub 只吃一個 Vector3，不能用三個數字 → 會 NaN）
    _dir.set(e.pos.x - G.px, e.pos.y - G.py, e.pos.z - G.pz);
    const dist = _dir.length();
    if (dist > HOMING.lockRange || dist < 1) continue;
    _dir.multiplyScalar(1 / dist); // normalize
    if (_dir.dot(_fwd) < HOMING.lockConeCos) continue; // 圓錐外
    if (skip && skip.has(e)) continue; // 同 volley 已鎖
    if (dist < bestDist) { best = e; bestDist = dist; }
  }
  return best;
}

/** 發射單枚子彈（xOffset 機鼻左右偏移）。回傳子彈物件或 null（池滿）。
 *  同一 volley 內多發鎖不同目標（_volleyLocks），避免全疊同一架。 */
let _volleyLocks = new Set();
export function clearVolleyLocks() { _volleyLocks.clear(); }

export function fireBullet(xOffset = 0) {
  // 找一個 hidden 的 mesh（池滿則回 null）
  let mesh = null, meshIdx = -1;
  for (let i = 0; i < pool.length; i++) {
    const idx = (poolCursor + i) % pool.length;
    if (!pool[idx].visible) { mesh = pool[idx]; meshIdx = idx; poolCursor = (idx + 1) % pool.length; break; }
  }
  if (!mesh) return null;

  const target = findLockTarget(_volleyLocks);
  if (target) _volleyLocks.add(target);
  const b = {
    mesh,
    trail: trailPool[meshIdx], // 跟子彈池配對的拖尾線
    pos: new THREE.Vector3(G.px + xOffset, G.py, G.pz + 2.0), // 機鼻前方
    vel: new THREE.Vector3(0, 0, PLAYER.bulletSpeed),
    life: PLAYER.bulletLifetime,
    radius: BULLET.radius,
    target, // 導引目標（可能 null）
    trailPts: [], // 歷史軌跡點（頭新尾舊，最多 TRAIL_LEN）
  };
  mesh.visible = true;
  mesh.position.copy(b.pos);
  b.trail.visible = true;
  G.bullets.push(b);
  return b;
}

/** 更新所有子彈（導引 + 移動 + 壽命）。dt 為幀單位。 */
export function updateBullets(dt) {
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];

    // 導引：目標存活則彎向目標；目標消失（擊毀/despawn）則直線飛
    if (b.target) {
      if (G.enemies.includes(b.target)) {
        _desired.copy(b.target.pos).sub(b.pos);
        const d = _desired.length();
        if (d > 1) {
          // 超調防護：子彈已衝過目標（速度方向與目標方向成負角）→ 消滅，防繞圈
          if (b.vel.dot(_desired) < 0) {
            b.mesh.visible = false;
            if (b.trail) b.trail.visible = false;
            G.bullets.splice(i, 1);
            continue;
          }
          // 近目標降低轉向率（防超調繞圈）
          const steer = Math.min(1, d / 8);
          _desired.normalize().multiplyScalar(PLAYER.bulletSpeed);
          b.vel.lerp(_desired, HOMING.turnRate * steer * dt);
          b.vel.normalize().multiplyScalar(PLAYER.bulletSpeed);
        }
      } else {
        b.target = null;
      }
    }

    if (!b.prev) b.prev = b.pos.clone();
    b.prev.copy(b.pos); // 移動前位置（swept collision 用）
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0) {
      b.mesh.visible = false;
      if (b.trail) b.trail.visible = false;
      G.bullets.splice(i, 1);
      continue;
    }
    b.mesh.position.copy(b.pos);
    // 子彈朝向速度方向（導引彎軌視覺）
    _dir.copy(b.vel).normalize();
    b.mesh.quaternion.setFromUnitVectors(_fwd, _dir);
    // 拖尾線：記錄歷史軌跡（頭新尾舊），寫入 Line 幾何（頭亮尾暗漸淡）
    b.trailPts.unshift(b.pos.x, b.pos.y, b.pos.z);
    if (b.trailPts.length > TRAIL_LEN * 3) b.trailPts.length = TRAIL_LEN * 3;
    const posAttr = b.trail.geometry.attributes.position;
    for (let k = 0; k < TRAIL_LEN; k++) {
      const o = k * 3;
      posAttr.array[o] = b.trailPts[o] !== undefined ? b.trailPts[o] : b.pos.x;
      posAttr.array[o + 1] = b.trailPts[o + 1] !== undefined ? b.trailPts[o + 1] : b.pos.y;
      posAttr.array[o + 2] = b.trailPts[o + 2] !== undefined ? b.trailPts[o + 2] : b.pos.z;
    }
    posAttr.needsUpdate = true;
  }

  // reticle：跟隨當前鎖定目標（脈動 + billboard 面向鏡頭，強化鎖定感）
  const lock = findLockTarget();
  if (lock) {
    reticle.visible = true;
    reticle.position.copy(lock.pos);
    reticle.lookAt(camera.position); // billboard 面向鏡頭
    _reticleT += dt;
    const pulse = 1 + Math.sin(_reticleT * 0.3) * 0.15; // 脈動
    reticle.scale.setScalar(pulse);
    ringMat.opacity = 0.7 + Math.sin(_reticleT * 0.3) * 0.25;
  } else {
    reticle.visible = false;
    _reticleT = 0;
  }
}

/** 子彈命中時回收（碰撞模組呼叫）。 */
export function killBullet(b) {
  b.mesh.visible = false;
  if (b.trail) b.trail.visible = false;
  const i = G.bullets.indexOf(b);
  if (i >= 0) G.bullets.splice(i, 1);
}

/** 重置（重開遊戲時清空）。 */
export function resetBullets() {
  for (const b of G.bullets) {
    b.mesh.visible = false;
    if (b.trail) b.trail.visible = false;
  }
  G.bullets.length = 0;
  reticle.visible = false;
}