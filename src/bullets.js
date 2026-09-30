// ============================================================
//  bullets.js — 玩家子彈（3D）。
//  子彈速度向量 = 玩家 forward（+z）、不隨鏡頭；
//  用 lifetime 消滅；object pool 避免每幀 new Mesh。
//  碰撞只依賴 pos + radius（sphere），不碰視覺模型。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { BULLET, PLAYER } from './config.js';
import { scene } from './three-setup.js';

// ---- 子彈池（預建 maxCount 個 mesh，hidden 待用）----
const pool = [];
const bulletGeo = new THREE.CylinderGeometry(0.18, 0.18, BULLET.length, 6);
bulletGeo.rotateX(Math.PI / 2); // 圓柱預設沿 y，旋轉成沿 z
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xfff088 });

for (let i = 0; i < BULLET.maxCount; i++) {
  const m = new THREE.Mesh(bulletGeo, bulletMat);
  m.visible = false;
  scene.add(m);
  pool.push(m);
}
let poolCursor = 0;

/** 發射一枚子彈（從玩家機鼻 +z 前方）。回傳子彈物件或 null（池滿）。 */
export function fireBullet() {
  // 找一個 hidden 的 mesh（池滿則回 null）
  let mesh = null;
  for (let i = 0; i < pool.length; i++) {
    const idx = (poolCursor + i) % pool.length;
    if (!pool[idx].visible) { mesh = pool[idx]; poolCursor = (idx + 1) % pool.length; break; }
  }
  if (!mesh) return null;

  const b = {
    mesh,
    pos: new THREE.Vector3(G.px, G.py, G.pz + 2.0), // 機鼻前方
    vel: new THREE.Vector3(0, 0, PLAYER.bulletSpeed),
    life: PLAYER.bulletLifetime,
    radius: BULLET.radius,
  };
  mesh.visible = true;
  mesh.position.copy(b.pos);
  G.bullets.push(b);
  return b;
}

/** 更新所有子彈（移動 + 壽命）。dt 為幀單位。 */
export function updateBullets(dt) {
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0) {
      b.mesh.visible = false;
      G.bullets.splice(i, 1);
      continue;
    }
    b.mesh.position.copy(b.pos);
  }
}

/** 子彈命中時回收（碰撞模組呼叫）。 */
export function killBullet(b) {
  b.mesh.visible = false;
  const i = G.bullets.indexOf(b);
  if (i >= 0) G.bullets.splice(i, 1);
}

/** 重置（重開遊戲時清空）。 */
export function resetBullets() {
  for (const b of G.bullets) b.mesh.visible = false;
  G.bullets.length = 0;
}