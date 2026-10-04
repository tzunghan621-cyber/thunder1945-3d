// ============================================================
//  powerups.js — 道具（擊落掉落、飄向玩家、碰到拾取）。
//  型別：power 火力升級 / shield 護盾 / cooldown 冷卻減半。
//  模型抽象層同敵機：程序化幾何，邏輯只依賴 pos + hitbox。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { POWERUP } from './config.js';
import { scene } from './three-setup.js';
import { player } from './player.js';

// ---- 程序化幾何：發光菱形（octahedron，各型別不同色；跟球體子彈一眼分得出）----
function buildPowerupMesh(type) {
  const s = POWERUP[type];
  const m = new THREE.Mesh(
    new THREE.OctahedronGeometry(s.radius * 1.4, 0),
    new THREE.MeshStandardMaterial({ color: s.color, emissive: s.color, emissiveIntensity: 0.9 }),
  );
  return m;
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

/** 每幀：道具朝玩家飄 + 過頭 despawn。dt 為幀單位。 */
export function updatePowerups(dt) {
  for (let i = G.powerups.length - 1; i >= 0; i--) {
    const p = G.powerups[i];
    const dx = player.pos.x - p.pos.x, dy = player.pos.y - p.pos.y, dz = player.pos.z - p.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const sp = POWERUP.speed * dt;
    if (d > sp) {
      p.pos.x += (dx / d) * sp;
      p.pos.y += (dy / d) * sp;
      p.pos.z += (dz / d) * sp;
    }
    p.mesh.position.copy(p.pos);
    p.mesh.rotation.y += 0.05 * dt;
    p.mesh.rotation.x += 0.03 * dt;
    p._t = (p._t || 0) + dt;
    p.mesh.scale.setScalar(1 + Math.sin(p._t * 0.15) * 0.15); // 脈動（跟球體子彈區分）
    if (p.pos.z < -20) { // 飄過玩家頭後消失
      p.mesh.visible = false;
      scene.remove(p.mesh);
      G.powerups.splice(i, 1);
    }
  }
}

/** 重開時清空。 */
export function resetPowerups() {
  for (const p of G.powerups) {
    p.mesh.visible = false;
    scene.remove(p.mesh);
  }
  G.powerups.length = 0;
}

// ---- 拾取效果 ----
function applyPowerup(type) {
  if (type === 'power') {
    G.powerLevel = Math.min(G.powerLevel + 1, 3);
  } else if (type === 'shield') {
    G.shield = true;
  } else if (type === 'cooldown') {
    G.cooldownBuff = 600; // 10s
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
  p.mesh.visible = false;
  scene.remove(p.mesh);
  const i = G.powerups.indexOf(p);
  if (i >= 0) G.powerups.splice(i, 1);
  return true;
}