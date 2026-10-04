// ============================================================
//  enemyBullets.js — 敵機子彈（object pool）。
//  獨立於 enemies.js / bosses.js：任何敵方單位（gunship/turret/boss）
//  都 import fireSingle 發射，共用同一池。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { ENEMY_BULLET } from './config.js';
import { scene } from './three-setup.js';

const ebPool = [];
const ebGeo = new THREE.SphereGeometry(ENEMY_BULLET.radius * 2, 8, 8);
const ebMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });
for (let i = 0; i < ENEMY_BULLET.maxCount; i++) {
  const m = new THREE.Mesh(ebGeo, ebMat);
  m.visible = false;
  scene.add(m);
  ebPool.push(m);
}
let ebCursor = 0;

/** 發一發朝指定方向的敵機子彈（方向為單位向量）。 */
export function fireSingle(x, y, z, dirX, dirY, dirZ, speed) {
  let mesh = null;
  for (let i = 0; i < ebPool.length; i++) {
    const idx = (ebCursor + i) % ebPool.length;
    if (!ebPool[idx].visible) { mesh = ebPool[idx]; ebCursor = (idx + 1) % ebPool.length; break; }
  }
  if (!mesh) return;
  const b = {
    mesh,
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(dirX, dirY, dirZ).multiplyScalar(speed ? speed : ENEMY_BULLET.speed),
    life: ENEMY_BULLET.lifetime,
    radius: ENEMY_BULLET.radius,
  };
  mesh.visible = true;
  mesh.position.copy(b.pos);
  G.enemyBullets.push(b);
}

/** 更新敵機子彈。dt 為幀單位。 */
export function updateEnemyBullets(dt) {
  for (let i = G.enemyBullets.length - 1; i >= 0; i--) {
    const b = G.enemyBullets[i];
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0 || b.pos.z < -20) {
      b.mesh.visible = false;
      G.enemyBullets.splice(i, 1);
      continue;
    }
    b.mesh.position.copy(b.pos);
  }
}

/** 清空敵機子彈。 */
export function resetEnemyBullets() {
  for (const b of G.enemyBullets) b.mesh.visible = false;
  G.enemyBullets.length = 0;
}