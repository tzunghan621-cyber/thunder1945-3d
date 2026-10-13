// ============================================================
//  bullets.js — 鎖定齊射導引飛彈（M10 雙武器之二）。
//  按住鎖定鍵：前方窄圓錐（±10°）掃過的敵機依序被鎖（同一目標最多鎖到
//  「打死它所需的發數」）；放開：一鎖一發逐發齊射，飛彈帶轉向率彎向目標。
//  同一齊射擊落第 n 架 → 該架分數 ×n（salvo 物件記錄擊落數）。
//  object pool 避免每幀 new Mesh；碰撞只依賴 pos + radius（sphere）。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { BULLET, PLAYER, HOMING, LOCK } from './config.js';
import { scene, camera } from './three-setup.js';
import { emit } from './events.js';

const _dir = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _right = new THREE.Vector3(); // 鏡頭右向量（拖尾帶 billboard 用）
const _fwd = new THREE.Vector3(0, 0, 1); // +z 前進方向（鎖定圓錐判定 + 子彈朝向）

// ---- 子彈池（預建 maxCount 個 mesh，hidden 待用）----
const pool = [];
const bulletGeo = new THREE.CylinderGeometry(0.5, 0.5, BULLET.visualLength * 2.4, 6);
bulletGeo.rotateX(Math.PI / 2); // 圓柱預設沿 y，旋轉成沿 z
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffff99, fog: false });

for (let i = 0; i < BULLET.maxCount; i++) {
  const m = new THREE.Mesh(bulletGeo, bulletMat);
  m.visible = false;
  scene.add(m);
  pool.push(m);
}
let poolCursor = 0;

// ---- 拖尾帶池（跟子彈池配對，每發一條 ribbon：一串面向鏡頭的梯形，頭寬尾窄、頭亮尾暗）----
//  用 Mesh 而非 Line：WebGL 的 lineWidth 多數平台被忽略（永遠 1px），
//  手機解析度下 1px 線幾乎看不見；改有寬度的拖尾帶才看得見。
const TRAIL_LEN = 8; // 歷史點數（帶長 ≈ TRAIL_LEN × 子彈每幀位移；稍短集中於飛彈附近）
const TRAIL_W = 1.5;   // 帶頭寬度（世界單位；加寬讓手機看得見）
const trailPool = [];
const trailMat = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 1.0,
  vertexColors: true,
  side: THREE.DoubleSide,
  depthWrite: false,
  fog: false, // 尾焰不被霧淡化，保持鮮亮
});
for (let i = 0; i < BULLET.maxCount; i++) {
  const geo = new THREE.BufferGeometry();
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array((TRAIL_LEN - 1) * 6), 1));
  const posArr = new Float32Array(TRAIL_LEN * 6); // 每點左右兩頂點
  const colArr = new Float32Array(TRAIL_LEN * 6);
  for (let k = 0; k < TRAIL_LEN; k++) {
    const t = 1 - k / (TRAIL_LEN - 1); // 頭 1 → 尾 0（漸淡 + 收寬）
    const c = [1.0 * t, 0.55 * t, 0.15 * t]; // 鮮橙（飽和），尾端漸淡到黑
    for (let s = 0; s < 2; s++) {
      colArr[(k * 2 + s) * 3] = c[0];
      colArr[(k * 2 + s) * 3 + 1] = c[1];
      colArr[(k * 2 + s) * 3 + 2] = c[2];
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  // 索引：相鄰兩點組成梯形（k-1 左/右 → k 左/右）
  const idx = geo.index.array;
  for (let k = 0; k < TRAIL_LEN - 1; k++) {
    const a = k * 2, b = k * 2 + 1, c = (k + 1) * 2, d = (k + 1) * 2 + 1;
    idx[k * 6] = a; idx[k * 6 + 1] = c; idx[k * 6 + 2] = b;
    idx[k * 6 + 3] = b; idx[k * 6 + 4] = c; idx[k * 6 + 5] = d;
  }
  const ribbon = new THREE.Mesh(geo, trailMat);
  ribbon.visible = false;
  ribbon.frustumCulled = false;
  scene.add(ribbon);
  trailPool.push(ribbon);
}

// ---- 鎖定 reticle 池（每個被鎖目標一個；多鎖同一目標 → 框放大 + 轉速加快）----
const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4444, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false, fog: false });
function buildReticle() {
  const r = new THREE.Group();
  r.add(new THREE.Mesh(new THREE.RingGeometry(1.8, 2.2, 4), ringMat));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.0), ringMat);
    tick.position.set(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0);
    tick.rotation.z = a - Math.PI / 2;
    r.add(tick);
  }
  r.renderOrder = 999;
  r.visible = false;
  scene.add(r);
  return r;
}
const reticles = Array.from({ length: Math.max(...LOCK.maxLocks) }, buildReticle);
let _reticleT = 0;

// ---- 鎖定 ----
let _lockTimer = 0;
const _lockCount = new Map(); // 目標 → 已鎖次數（每幀由 G.locks 重建）

/** 鎖定所需發數：剩餘血量 ÷ 飛彈傷害（扣掉已在飛向它的飛彈）。 */
function locksNeeded(e) {
  let inFlight = 0;
  for (const b of G.bullets) if (b.target === e) inFlight++;
  return Math.max(0, Math.ceil(e.hp / LOCK.missileDmg) - inFlight);
}

/** 圓錐內最接近準星中心、還沒鎖滿的敵機。無則 null。 */
export function findLockTarget() {
  let best = null, bestCos = LOCK.coneCos;
  for (const e of G.enemies) {
    _dir.set(e.pos.x - G.px, e.pos.y - G.py, e.pos.z - G.pz);
    const dist = _dir.length();
    if (dist > LOCK.range || dist < 3) continue;
    if (e.type === 'boss' && e.podsAlive > 0) continue; // 裝甲中的核心不可鎖：引導玩家先打弱點
    const c = _dir.z / dist; // 與 +z 夾角的 cos
    if (c < bestCos) continue;
    if ((_lockCount.get(e) || 0) >= locksNeeded(e)) continue;
    best = e; bestCos = c;
  }
  return best;
}

// ---- 齊射隊列 ----
const _salvoQueue = []; // { target, salvo }
let _salvoTimer = 0;
let _salvoId = 0;

/** 每幀：鎖定累積 / 放開齊射 / 齊射逐發。dt 為幀單位。 */
export function updateLock(dt) {
  if (G.lockReload > 0) G.lockReload -= dt;
  // 清掉已死/離場的鎖
  for (let i = G.locks.length - 1; i >= 0; i--) if (!G.enemies.includes(G.locks[i])) G.locks.splice(i, 1);
  _lockCount.clear();
  for (const e of G.locks) _lockCount.set(e, (_lockCount.get(e) || 0) + 1);

  const max = LOCK.maxLocks[G.powerLevel];
  if (G.lockHeld && G.lockReload <= 0) {
    _lockTimer += dt;
    while (_lockTimer >= LOCK.interval && G.locks.length < max) {
      const t = findLockTarget();
      if (!t) { _lockTimer = LOCK.interval; break; } // 準星內沒東西：下一個目標進圈立刻鎖
      _lockTimer -= LOCK.interval;
      G.locks.push(t);
      _lockCount.set(t, (_lockCount.get(t) || 0) + 1);
      emit('lock', G.locks.length);
    }
  } else {
    _lockTimer = 0;
    if (!G.lockHeld && G.locks.length > 0) {
      const salvo = { id: ++_salvoId, kills: 0, size: G.locks.length };
      for (const t of G.locks) _salvoQueue.push({ target: t, salvo });
      emit('salvo', G.locks.length);
      G.locks.length = 0;
      _lockCount.clear();
      G.lockReload = LOCK.reload;
    }
  }
  // 齊射逐發（左右交替出膛）
  if (_salvoQueue.length > 0) {
    _salvoTimer -= dt;
    while (_salvoTimer <= 0 && _salvoQueue.length > 0) {
      const { target, salvo } = _salvoQueue.shift();
      const side = (_salvoQueue.length % 2 ? 1 : -1) * 1.4;
      fireBullet(side, G.enemies.includes(target) ? target : null, salvo);
      _salvoTimer += LOCK.salvoGap;
    }
    if (_salvoQueue.length === 0) _salvoTimer = 0;
  }
  // reticle：每個被鎖目標一個
  _reticleT += dt;
  let ri = 0;
  for (const [e, n] of _lockCount) {
    if (ri >= reticles.length) break;
    const r = reticles[ri++];
    r.visible = true;
    r.position.copy(e.pos);
    r.quaternion.copy(camera.quaternion);
    r.rotateZ(_reticleT * (0.05 + n * 0.03));
    r.scale.setScalar((1 + (n - 1) * 0.35) * (e.radius > 2 ? e.radius / 2 : 1));
  }
  for (; ri < reticles.length; ri++) reticles[ri].visible = false;
}

/** 發射單枚導引飛彈（xOffset 機身左右偏移、target 可 null = 直線飛）。回傳飛彈或 null（池滿）。 */
export function fireBullet(xOffset = 0, target = null, salvo = null) {
  // 找一個 hidden 的 mesh（池滿則回 null）
  let mesh = null, meshIdx = -1;
  for (let i = 0; i < pool.length; i++) {
    const idx = (poolCursor + i) % pool.length;
    if (!pool[idx].visible) { mesh = pool[idx]; meshIdx = idx; poolCursor = (idx + 1) % pool.length; break; }
  }
  if (!mesh) return null;
  const b = {
    mesh,
    trail: trailPool[meshIdx], // 跟子彈池配對的拖尾帶
    pos: new THREE.Vector3(G.px + xOffset, G.py - 0.3, G.pz + 1.0),
    // 出膛先往外側 + 上方甩，再彎向目標（齊射的扇形軌跡）
    vel: new THREE.Vector3(Math.sign(xOffset) * 0.35, 0.25, 1).normalize().multiplyScalar(PLAYER.bulletSpeed),
    life: PLAYER.bulletLifetime,
    radius: BULLET.radius,
    target,
    salvo,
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
          // 幀率無關的 lerp：1-(1-k)^dt。直接乘 dt 在 dt>1.28（<47fps，低階手機常見）時係數 >1
          // → lerp 變外插，飛彈左右甩、打不中目標
          b.vel.lerp(_desired, 1 - Math.pow(1 - HOMING.turnRate * steer, dt));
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
    // 拖尾帶：記錄歷史軌跡（頭新尾舊），每點左右兩頂點（billboard 面向鏡頭、頭寬尾窄）
    b.trailPts.unshift(b.pos.x, b.pos.y, b.pos.z);
    if (b.trailPts.length > TRAIL_LEN * 3) b.trailPts.length = TRAIL_LEN * 3;
    // 鏡頭右向量（chase cam 大致朝 -z，右向量 ≈ +x，但用實際鏡頭算較穩）
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    const posAttr = b.trail.geometry.attributes.position;
    for (let k = 0; k < TRAIL_LEN; k++) {
      const o = k * 3;
      const px = b.trailPts[o] !== undefined ? b.trailPts[o] : b.pos.x;
      const py = b.trailPts[o + 1] !== undefined ? b.trailPts[o + 1] : b.pos.y;
      const pz = b.trailPts[o + 2] !== undefined ? b.trailPts[o + 2] : b.pos.z;
      const t = 1 - k / (TRAIL_LEN - 1); // 頭 1 → 尾 0
      const w = TRAIL_W * t; // 寬度（尾端收 0）
      const vo = k * 6;
      posAttr.array[vo] = px + _right.x * w;
      posAttr.array[vo + 1] = py + _right.y * w;
      posAttr.array[vo + 2] = pz + _right.z * w;
      posAttr.array[vo + 3] = px - _right.x * w;
      posAttr.array[vo + 4] = py - _right.y * w;
      posAttr.array[vo + 5] = pz - _right.z * w;
    }
    posAttr.needsUpdate = true;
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
  G.locks.length = 0;
  G.lockReload = 0;
  _salvoQueue.length = 0;
  _lockTimer = 0;
  for (const r of reticles) r.visible = false;
}