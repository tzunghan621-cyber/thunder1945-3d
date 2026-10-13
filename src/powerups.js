// ============================================================
//  powerups.js — 道具（擊落掉落 → 彈出展示 → 加速飛向玩家 → 拾取）。
//  型別：power 火力升級（綠 P）/ shield 護盾（藍 S）/ rapid 機砲射速×2（黃 R）。
//  M12：改回「送上來」（M10 的「漂來 + 近距吸附」在 chase cam 下幾乎吃不到）。
//  外觀：各型不同核心造型 + 旋轉光環 + 字母標籤 + 光暈；幾何/材質/貼圖每型共用一份。
//  邏輯只依賴 pos + radius。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { POWERUP } from './config.js';
import { scene } from './three-setup.js';
import { player } from './player.js';
import { createGlowLayer } from './fx.js';
import { spawnHitSpark } from './particles.js';

// ---- 外觀（每型共用）----
const CORE_GEO = {
  power: new THREE.OctahedronGeometry(0.75, 0),          // 菱形結晶
  shield: new THREE.IcosahedronGeometry(0.7, 1),         // 護盾球
  rapid: new THREE.CylinderGeometry(0.35, 0.35, 1.2, 6), // 彈匣
};
const RING_GEO = new THREE.TorusGeometry(1.15, 0.08, 6, 24);
function labelTexture(ch, color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,16,24,0.75)'; g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
  g.lineWidth = 4; g.strokeStyle = '#' + color.toString(16).padStart(6, '0'); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, 32, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const LOOK = {};
for (const t of POWERUP.types) {
  const col = POWERUP[t].color;
  LOOK[t] = {
    core: new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, flatShading: true, roughness: 0.3, metalness: 0.2 }),
    ring: new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 }),
    label: new THREE.SpriteMaterial({ map: labelTexture(POWERUP[t].label, col), depthWrite: false }),
  };
}
const glow = createGlowLayer(32);

function buildPowerupMesh(type) {
  const L = LOOK[type];
  const g = new THREE.Group();
  const core = new THREE.Mesh(CORE_GEO[type], L.core);
  if (type === 'rapid') core.rotation.z = Math.PI / 2;
  g.add(core);
  const ring = new THREE.Mesh(RING_GEO, L.ring);
  g.add(ring);
  const label = new THREE.Sprite(L.label);
  label.scale.setScalar(1.3);
  label.position.y = 1.7;
  g.add(label);
  g.userData = { core, ring };
  return g;
}

/** 在指定位置生成道具。 */
export function spawnPowerup(type, x, y, z) {
  const mesh = buildPowerupMesh(type);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  G.powerups.push({
    type, mesh, radius: POWERUP[type].radius,
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.35, -0.2), // 彈出
    t: 0, speed: POWERUP.homeSpeed,
  });
}

/** 擊落掉落判定（enemies.js 呼叫）。回傳 true = 有掉落。 */
export function maybeDrop(x, y, z) {
  if (Math.random() >= POWERUP.dropRate) return false;
  const types = POWERUP.types;
  spawnPowerup(types[Math.floor(Math.random() * types.length)], x, y, z);
  return true;
}

function removePowerup(p, i) {
  p.mesh.visible = false;
  scene.remove(p.mesh);
  if (i >= 0) G.powerups.splice(i, 1);
}

const _to = new THREE.Vector3();
/** 每幀：彈出展示 → 加速飛向玩家 + 旋轉/脈動 + 光暈。dt 為幀單位。 */
export function updatePowerups(dt) {
  glow.begin();
  for (let i = G.powerups.length - 1; i >= 0; i--) {
    const p = G.powerups[i];
    p.t += dt;
    if (p.t < POWERUP.popFrames) {
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.pow(0.9, dt));
    } else {
      p.speed = Math.min(POWERUP.homeMax, p.speed + POWERUP.homeAccel * dt);
      _to.copy(player.pos).sub(p.pos);
      const d = _to.length();
      if (d > 0.001) p.pos.addScaledVector(_to, Math.min(1, p.speed * dt / d));
    }
    const { core, ring } = p.mesh.userData;
    p.mesh.position.copy(p.pos);
    core.rotation.y += 0.06 * dt;
    ring.rotation.x = Math.PI / 2 + Math.sin(p.t * 0.05) * 0.4;
    ring.rotation.z += 0.04 * dt;
    const pulse = 1 + Math.sin(p.t * 0.2) * 0.12;
    core.scale.setScalar(pulse);
    glow.add(p.pos.x, p.pos.y, p.pos.z, POWERUP[p.type].color, 3.2 * pulse, 0.5);
    if (p.t > 600) removePowerup(p, i); // 保險：10 秒還沒送到（不該發生）就消失
  }
}

/** 重開時清空。 */
export function resetPowerups() {
  for (const p of G.powerups) removePowerup(p, -1);
  G.powerups.length = 0;
  glow.begin();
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
  spawnHitSpark(p.pos.x, p.pos.y, p.pos.z, POWERUP[p.type].color); // 拾取閃光
  spawnHitSpark(p.pos.x, p.pos.y, p.pos.z, 0xffffff);
  removePowerup(p, G.powerups.indexOf(p));
  return true;
}