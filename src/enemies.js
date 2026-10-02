// ============================================================
//  enemies.js — 敵機（3D）。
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

// ---- 生成計時（wave 系統驅動；無 wave 時不生成）----

/** 更新所有敵機（按型別推進 + despawn）。dt 為幀單位。 */
export function updateEnemies(dt) {
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    const s = ENEMIES[e.type];
    switch (e.type) {
      case 'strafe':
        e.pos.z -= s.speed * dt; // 直線推進
        break;
      case 'diver': {
        // 直線衝鋒：生成時鎖定玩家位置算出固定方向，沿該方向飛（可側移閃避）
        e.pos.addScaledVector(e.dir, s.speed * dt);
        break;
      }
      case 'weaver':
        e.phase += s.weaveFreq * dt;
        e.pos.x = e.baseX + Math.sin(e.phase) * s.weaveAmp; // 蛇行
        e.pos.z -= s.speed * dt;
        break;
    }
    e.mesh.position.copy(e.pos);
    if (e.pos.z < s.despawnZ) {
      e.mesh.visible = false;
      scene.remove(e.mesh);
      G.enemies.splice(i, 1);
    }
  }
}

/** 生成一架敵機。opts {x, y} 可覆蓋生成位置（wave 腳本用）。 */
export function spawnEnemy(type, opts = {}) {
  const s = ENEMIES[type];
  const mesh = buildEnemyMesh(type);
  const x = opts.x !== undefined ? opts.x : (Math.random() * 2 - 1) * s.xRange;
  const y = opts.y !== undefined ? opts.y : 4 + Math.random() * 10;
  const e = {
    type,
    mesh,
    pos: new THREE.Vector3(x, y, s.spawnZ),
    baseX: x,           // weaver 蛇行中心
    phase: Math.random() * Math.PI * 2, // weaver 蛇行相位
    hp: s.hp,
    radius: s.hitboxRadius,
    score: s.score,
  };
  // diver：鎖定朝玩家方向（生成時一次，之後直線飛）
  if (type === 'diver') {
    const dx = G.px - x, dy = G.py - y, dz = G.pz - s.spawnZ;
    const d = Math.hypot(dx, dy, dz) || 1;
    e.dir = new THREE.Vector3(dx / d, dy / d, dz / d);
  }
  mesh.position.copy(e.pos);
  scene.add(mesh);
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
}