// ============================================================
//  enemies.js — 敵機（3D）。M2：1 種 strafe（直線推進）。
//  模型抽象層：buildEnemy(type) 回傳程序化幾何 Object3D；
//  之後換 GLTF 只改 buildEnemy()，遊戲邏輯只依賴 pos + hitbox。
//  進場：+z 遠處生成、朝 -z 推進、過頭 despawn。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { ENEMIES } from './config.js';
import { scene } from './three-setup.js';

// ---- 程序化幾何：敵機（紅褐色，朝 -z 飛＝nose 朝 -z）----
function buildEnemyMesh(type) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.6, metalness: 0.2 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x6a2a1a, roughness: 0.6, metalness: 0.2 });

  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 3.0), bodyMat);
  g.add(fuselage);
  // 機頭朝 -z（cone 預設朝 +y，旋轉 -90° 朝 -z）
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 12), bodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.1;
  g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 1.0), wingMat);
  wing.position.z = 0.2;
  g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.9), wingMat);
  tail.position.set(0, 0.4, 1.3);
  g.add(tail);
  return g;
}

// ---- 生成計時 ----
let spawnTimer = 0;

/** 生成計時 + 更新所有敵機（推進 + despawn）。dt 為幀單位。 */
export function updateEnemies(dt) {
  const s = ENEMIES.strafe;

  // 生成
  spawnTimer += dt;
  if (spawnTimer >= s.spawnInterval) {
    spawnTimer = 0;
    spawnEnemy('strafe');
  }

  // 推進 + despawn
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    e.pos.z -= s.speed * dt; // 朝 -z 推進
    e.mesh.position.copy(e.pos);
    if (e.pos.z < s.despawnZ) {
      e.mesh.visible = false;
      G.enemies.splice(i, 1);
    }
  }
}

/** 生成一架敵機。 */
export function spawnEnemy(type) {
  const s = ENEMIES[type];
  const mesh = buildEnemyMesh(type);
  mesh.visible = false;
  scene.add(mesh);
  const e = {
    type,
    mesh,
    pos: new THREE.Vector3(
      (Math.random() * 2 - 1) * s.xRange,
      4 + Math.random() * 10, // y 4~14（玩家活動範圍內）
      s.spawnZ,
    ),
    hp: s.hp,
    radius: s.hitboxRadius,
    score: s.score,
  };
  mesh.position.copy(e.pos);
  mesh.visible = true;
  G.enemies.push(e);
  return e;
}

/** 敵機被擊毀（碰撞模組呼叫）。回傳分數。 */
export function killEnemy(e) {
  G.score += e.score;
  e.mesh.visible = false;
  scene.remove(e.mesh);
  const i = G.enemies.indexOf(e);
  if (i >= 0) G.enemies.splice(i, 1);
  return e.score;
}

/** 重置（重開遊戲時清空）。 */
export function resetEnemies() {
  for (const e of G.enemies) {
    e.mesh.visible = false;
    scene.remove(e.mesh);
  }
  G.enemies.length = 0;
  spawnTimer = 0;
}