// ============================================================
//  powerups.js — 道具（擊落掉落、隨世界漂來、近距吸附、碰到拾取）。
//  型別：power 火力升級 / shield 護盾 / rapid 機砲射速×2。
//  M10：不再全程飛向玩家——隨世界漂來，進入吸附半徑才吸過來，要主動飛過去拿。
//  模型抽象層同敵機：程序化幾何，邏輯只依賴 pos + hitbox。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { POWERUP } from './config.js';
import { scene } from './three-setup.js';
import { player } from './player.js';

// ---- 程序化幾何：發光菱形（octahedron，各型別不同色；跟球體子彈一眼分得出）----
function buildPowerupMesh(type) {
  return new THREE.Mesh(_geo, _mats[type]);
}

/** 在指定位置生成道具。 */
export function spawnPowerup(type, x, y, z) {
  const s = POWERUP[type];
  const mesh = buildPowerupMesh(type);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  G.powerups.push({ type, pos: new THREE.Vector3(x, y, z), radius: s.radius, mesh });
}

/** 擊落掉落判定（enemies.js 呼叫）。回傳 true = 有掉落。 */
export function maybeDrop(x, y, z) {
  if (Math.random() >= POWERUP.dropRate) return false;
  const types = POWERUP.types;
  const type = types[Math.floor(Math.random() * types.length)];
  spawnPowerup(type, x, y, z);
  return true;
}

// 共用幾何/材質（每種一份，不再每次掉落都 new）
const _geo = new THREE.OctahedronGeometry(1, 0);
const _mats = {};
for (const t of POWERUP.types) {
  _mats[t] = new THREE.MeshStandardMaterial({ color: POWERUP[t].color, emissive: POWERUP[t].color, emissiveIntensity: 0.9 });
}

function removePowerup(p, i) {
  p.mesh.visible = false;
  scene.remove(p.mesh);
  if (i >= 0) G.powerups.splice(i, 1);
}

/** 每幀：隨世界漂來 + 近距吸附 + 過頭 despawn。dt 為幀單位。 */
export function updatePowerups(dt) {
  for (let i = G.powerups.length - 1; i >= 0; i--) {
    const p = G.powerups[i];
    const dx = player.pos.x - p.pos.x, dy = player.pos.y - p.pos.y, dz = player.pos.z - p.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    if (d < POWERUP.magnetRadius) {
      const sp = Math.min(d, POWERUP.magnetSpeed * dt);
      p.pos.x += (dx / d) * sp;
      p.pos.y += (dy / d) * sp;
      p.pos.z += (dz / d) * sp;
    } else {
      p.pos.z -= POWERUP.drift * dt;
    }
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.y += 0.05 * dt;
    p.mesh.rotation.x += 0.03 * dt;
    p._t = (p._t || 0) + dt;
    p.mesh.scale.setScalar(p.radius * 1.4 * (1 + Math.sin(p._t * 0.15) * 0.15)); // 脈動
    if (p.pos.z < -20) removePowerup(p, i); // 漂過玩家身後就沒了
  }
}

/** 重開時清空。 */
export function resetPowerups() {
  for (const p of G.powerups) removePowerup(p, -1);
  G.powerups.length = 0;
}

// ---- 拾取效果 ----
function applyPowerup(type) {
  if (type === 'power') {
    G.powerLevel = Math.min(G.powerLevel + 1, 3);
  } else if (type === 'shield') {
    G.shield = true;
  } else if (type === 'rapid') {
    G.rapidBuff = POWERUP.rapidDuration;
  }
}

/** 護盾消耗（collisions.js 呼叫）。回傳 true = 有護盾且已消耗。 */
export function consumeShield() {
  if (!G.shield) return false;
  G.shield = false;
  return true;
}

/** 玩家碰到道具 → 拾取（collisions.js 呼叫）。回傳 true = 已拾取。 */
let onPickup = null;
export function setPickupCallback(fn) { onPickup = fn; }
export function tryPickup(p) {
  applyPowerup(p.type);
  if (onPickup) onPickup(p.type);
  removePowerup(p, G.powerups.indexOf(p));
  return true;
}