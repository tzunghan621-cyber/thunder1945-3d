// ============================================================
//  enemies.js — 敵機（3D）。
//  型別：strafe 直線 / diver 直線衝鋒(鎖定玩家) / weaver 蛇行 /
//        sweeper 橫掃 / kamikaze 快速直衝 / boss 大型(發子彈)。
//  模型抽象層：buildEnemyMesh(type) 回傳程序化幾何 Object3D；
//  換 GLTF 只改此處，遊戲邏輯只依賴 pos + hitbox。
//  進場：+z 遠處生成、朝 -z 推進、過頭 despawn（boss 除外）。
// ============================================================
import * as THREE from 'three';
import { G, comboMult } from './game.js';
import { ENEMIES, ENEMY_MISSILE, COMBO, WORLD, ENEMY_HP_SCALE } from './config.js';
import { scene } from './three-setup.js';
import { maybeDrop } from './powerups.js';
import { spawnExplosion } from './particles.js';
import { fireSingle, updateEnemyBullets, resetEnemyBullets } from './enemyBullets.js';
import { buildBossMesh, initBoss, updateBoss, setCarrierSpawnCallback } from './bosses.js';
// 再匯出（main.js 從 enemies.js 取敵機子彈更新/清空）
export { updateEnemyBullets, resetEnemyBullets };

// 航母（L4 boss）放飛機：diver 從航母甲板朝玩家衝（enemies.js 內 spawnEnemy 不循環）。
setCarrierSpawnCallback((x, y, z) => {
  const d = spawnEnemy('diver', { x, y: y + 0.5, z: z - 3 });
  // diver 朝玩家方向衝（覆蓋 spawnEnemy 的 dir）
  const dx = G.px - x, dy = G.py - (y + 0.5), dz = G.pz - (z - 3);
  const dd = Math.hypot(dx, dy, dz) || 1;
  d.dir = new THREE.Vector3(dx / dd, dy / dd, dz / dd);
});

// boss 護衛雜兵（依關卡，boss 死時一起清場）。
const BOSS_GUARDS = {
  1: ['strafe', 'strafe'],
  2: ['weaver', 'weaver', 'strafe'],
  3: ['diver', 'diver', 'strafe'],
  4: ['sweeper', 'sweeper', 'strafe', 'weaver'],
  5: ['kamikaze', 'kamikaze', 'weaver', 'weaver'],
  6: ['diver', 'diver', 'kamikaze', 'kamikaze', 'strafe'],
};

// ---- 程序化幾何：敵機（紅褐色，nose 朝 -z）----
function buildEnemyMesh(type) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.6, metalness: 0.2 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x6a2a1a, roughness: 0.6, metalness: 0.2 });

  if (type === 'boss') {
    return buildBossMesh(G.level); // 6 關各異幾何（旗艦/飛艇/轟炸機/航母/要塞門/軌道核心）
  }

  // ---- 近未來新增（各自幾何，不疊基礎飛機）----
  if (type === 'drone') {
    // 小型無人機：小機身 + 四角旋翼臂
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.8), bodyMat);
    g.add(body);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x552211, roughness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.6), armMat);
      arm.position.set(sx * 0.4, 0.1, sz * 0.4);
      g.add(arm);
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 8), armMat);
      rotor.position.set(sx * 0.6, 0.15, sz * 0.6);
      g.add(rotor);
    }
    return g;
  }
  if (type === 'missile') {
    // 飛彈戰機：修長噴射機 + 側掛飛彈艙
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 4.0), bodyMat);
    g.add(body);
    const nose2 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.5, 12), bodyMat);
    nose2.rotation.x = -Math.PI / 2;
    nose2.position.z = -2.7;
    g.add(nose2);
    const wing2 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.1, 1.2), wingMat);
    wing2.position.z = 0.5;
    g.add(wing2);
    const podMat = new THREE.MeshStandardMaterial({ color: 0x441111, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 2.0), podMat);
      pod.position.set(sx * 1.6, -0.3, -0.5);
      g.add(pod);
    }
    return g;
  }
  if (type === 'gunship') {
    // 炮艇：大型重型機 + 側掛砲
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.4, 5.0), bodyMat);
    g.add(body);
    const nose3 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.5, 12), bodyMat);
    nose3.rotation.x = -Math.PI / 2;
    nose3.position.z = -3.7;
    g.add(nose3);
    const wing3 = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.3, 2.5), wingMat);
    wing3.position.z = 0.5;
    g.add(wing3);
    const cannonMat = new THREE.MeshStandardMaterial({ color: 0x331100, roughness: 0.5, metalness: 0.4 });
    for (const sx of [-1, 1]) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.5, 8), cannonMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(sx * 2.0, -0.2, -1.5);
      g.add(cannon);
    }
    return g;
  }
  if (type === 'turret') {
    // 防空炮台：固定底座 + 砲管（朝玩家）
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 0.7, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.0, 1.0, 8), baseMat);
    g.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
    dome.position.y = 0.5;
    g.add(dome);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x331100, roughness: 0.5, metalness: 0.4 });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.0, 8), barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -1.5;
    barrel.position.y = 0.8;
    g.add(barrel);
    return g;
  }

  // ---- 基礎飛機（strafe/diver/weaver/sweeper/kamikaze）----
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 3.0), bodyMat);
  g.add(fuselage);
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

/** 更新所有敵機（按型別推進 + boss 發子彈 + despawn）。dt 為幀單位。 */
export function updateEnemies(dt) {
  // combo 倒數：window 內沒擊落就歸零
  if (G.combo > 0) {
    G.comboTimer -= dt;
    if (G.comboTimer <= 0) G.combo = 0;
  }
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    const s = ENEMIES[e.type];
    switch (e.type) {
      case 'strafe':
      case 'drone':
        e.pos.z -= s.speed * dt;
        break;
      case 'diver':
      case 'kamikaze':
        e.pos.addScaledVector(e.dir, s.speed * dt);
        break;
      case 'weaver':
        e.phase += s.weaveFreq * dt;
        e.pos.x = e.baseX + Math.sin(e.phase) * s.weaveAmp;
        e.pos.z -= s.speed * dt;
        break;
      case 'sweeper':
        e.pos.x += e.dirX * s.speed * dt;
        e.pos.z -= s.speed * 0.3 * dt;
        if (Math.abs(e.pos.x) > s.xRange + 5) {
          e.mesh.visible = false;
          scene.remove(e.mesh);
          G.enemies.splice(i, 1);
          continue;
        }
        break;
      case 'missile':
        // 飛彈戰機：緩慢推進 + 發導引飛彈
        e.pos.z -= s.speed * dt;
        e.fireTimer = (e.fireTimer || 0) + dt;
        if (e.fireTimer >= s.fireInterval) {
          e.fireTimer = 0;
          fireEnemyMissile(e.pos.x, e.pos.y, e.pos.z);
        }
        break;
      case 'gunship':
        // 炮艇：慢推進 + spread 重彈
        e.pos.z -= s.speed * dt;
        e.fireTimer = (e.fireTimer || 0) + dt;
        if (e.fireTimer >= s.fireInterval) {
          e.fireTimer = 0;
          fireGunshipBullets(e, s);
        }
        break;
      case 'turret':
        // 防空炮台：跟世界推進（固定在地面、隨地面朝玩家來）、砲管瞄準玩家、發射
        e.pos.z -= WORLD.scrollSpeed * dt;
        e.mesh.lookAt(G.px, G.py, G.pz); // 砲管朝玩家
        e.fireTimer = (e.fireTimer || 0) + dt;
        if (e.fireTimer >= s.fireInterval) {
          e.fireTimer = 0;
          const dx = G.px - e.pos.x, dy = G.py - e.pos.y, dz = G.pz - e.pos.z;
          const d = Math.hypot(dx, dy, dz) || 1;
          fireSingle(e.pos.x, e.pos.y, e.pos.z, dx / d, dy / d, dz / d, s.bulletSpeed);
        }
        break;
      case 'boss':
        updateBoss(e, dt); // 移動 + 發射 + 狂暴 + 血條（bosses.js）
        break;
    }
    e.mesh.position.copy(e.pos);
    // 姿態：banking（橫向速度→傾斜）+ pitch（垂直速度→機頭俯仰），飛機感
    // turret 固定（lookAt 砲管）、boss 大型（船/門/球不 banking）→ 排除
    if (e.type !== 'turret' && e.type !== 'boss') {
      e._prevX = (e._prevX === undefined) ? e.pos.x : e._prevX;
      e._prevY = (e._prevY === undefined) ? e.pos.y : e._prevY;
      const dx = e.pos.x - e._prevX;
      const dy = e.pos.y - e._prevY;
      e._prevX = e.pos.x;
      e._prevY = e.pos.y;
      e.mesh.rotation.z = -dx * 0.5; // banking（右移右傾）
      e.mesh.rotation.x = dy * 0.3;  // pitch（上升機頭上）
      if (e.type === 'diver' || e.type === 'kamikaze') e.mesh.rotation.x += 0.35; // 衝鋒機頭朝下
    }
    if (e.type !== 'boss' && e.pos.z < s.despawnZ) {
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
  let x = opts.x !== undefined ? opts.x : (Math.random() * 2 - 1) * s.xRange;
  let y = opts.y !== undefined ? opts.y : 4 + Math.random() * 10;
  // 生成深度隨機化（打破「敵機都同一距離出現」的固定感）
  const spread = s.spawnZSpread || 0;
  const z = opts.z !== undefined ? opts.z : s.spawnZ + (Math.random() * 2 - 1) * spread;
  if (type === 'boss') { x = 0; y = 10; }
  if (type === 'sweeper') { x = (Math.random() < 0.5 ? -1 : 1) * s.xRange; }
  const e = {
    type,
    mesh,
    pos: new THREE.Vector3(x, y, z),
    baseX: x,
    phase: Math.random() * Math.PI * 2,
    // 血量隨關卡遞增（L1 ×1.0 → L6 ×2.0）；boss 排除（initBoss 依關卡設 HP）
    hp: type === 'boss' ? s.hp : Math.ceil(s.hp * (ENEMY_HP_SCALE.base + (G.level - 1) * ENEMY_HP_SCALE.perLevel)),
    radius: s.hitboxRadius,
    score: s.score,
  };
  if (type === 'diver' || type === 'kamikaze') {
    const dx = G.px - x, dy = G.py - y, dz = G.pz - z;
    const d = Math.hypot(dx, dy, dz) || 1;
    e.dir = new THREE.Vector3(dx / d, dy / d, dz / d);
  }
  if (type === 'sweeper') e.dirX = -Math.sign(x) || 1;
  mesh.position.copy(e.pos);
  scene.add(mesh);
  if (type === 'boss') initBoss(e); // bosses.js：模式/血量/血條/碰撞盒/材質記錄
  G.enemies.push(e);
  // boss 登場：伴隨護衛雜兵（分散在 boss 兩側，與 boss 同深度）
  if (type === 'boss') {
    const guards = BOSS_GUARDS[G.level] || [];
    guards.forEach((gt, i) => {
      const gx = (i - (guards.length - 1) / 2) * 14; // 橫向分散
      const g = spawnEnemy(gt, { x: gx, y: 6 + (i % 2) * 6, z: z - 10 });
      g.isGuard = true;
    });
  }
  // drone 群生成：V 字編隊（首架 + 兩側斜後方；sub-drone 不再生成）
  if (type === 'drone' && !opts.noSwarm) {
    const n = s.swarmCount || 3;
    for (let i = 1; i < n; i++) {
      const side = i % 2 === 1 ? 1 : -1;
      const row = Math.ceil(i / 2);
      spawnEnemy('drone', { x: x + side * row * 4, y: y + row * 1.5, z: z + row * 6, noSwarm: true });
    }
  }
  return e;
}

/** 敵機被擊毀（碰撞模組呼叫）。回傳分數。 */
export function killEnemy(e) {
  // combo：擊落 +1、重設倒數、按倍率計分
  G.combo += 1;
  G.comboTimer = COMBO.window;
  const mult = comboMult();
  const pts = e.score * mult;
  G.score += pts;
  G.killCount++; // 特效偵測（main.js 讀增量觸發震動）
  maybeDrop(e.pos.x, e.pos.y, e.pos.z); // 擊落掉落道具
  e.mesh.visible = false;
  scene.remove(e.mesh);
  // boss 血條移除
  if (e.healthBar) { e.healthBar.group.visible = false; scene.remove(e.healthBar.group); }
  const i = G.enemies.indexOf(e);
  if (i >= 0) G.enemies.splice(i, 1);
  // boss 死：清場剩餘護衛雜兵（避免殘留到下一波）
  if (e.type === 'boss') clearGuards();
  return pts;
}

/** 清場所有護衛雜兵（boss 死時呼叫）。 */
function clearGuards() {
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.isGuard) {
      spawnExplosion(e.pos.x, e.pos.y, e.pos.z, 0xff8844);
      e.mesh.visible = false;
      scene.remove(e.mesh);
      G.enemies.splice(i, 1);
    }
  }
}

/** 重置（重開遊戲時清空）。 */
export function resetEnemies() {
  for (const e of G.enemies) {
    e.mesh.visible = false;
    scene.remove(e.mesh);
    if (e.healthBar) { e.healthBar.group.visible = false; scene.remove(e.healthBar.group); }
  }
  G.enemies.length = 0;
  resetEnemyBullets();
  resetEnemyMissiles();
}

// ---- 敵機子彈池 + fireSingle 已抽到 enemyBullets.js（gunship/turret/boss 共用）----

/** 炮艇 spread 重彈（朝玩家扇形展開）。 */
function fireGunshipBullets(e, s) {
  const x = e.pos.x, y = e.pos.y, z = e.pos.z;
  const dx = G.px - x, dy = G.py - y, dz = G.pz - z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const bx = dx / d, by = dy / d, bz = dz / d;
  const n = s.spreadCount || 5;
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * s.spreadAngle;
    const rx = bx * Math.cos(a) - by * Math.sin(a);
    const ry = bx * Math.sin(a) + by * Math.cos(a);
    fireSingle(x, y, z, rx, ry, bz, s.bulletSpeed);
  }
}

// ---- 敵方導引飛彈（missile 戰機發，朝玩家導引、可閃避）----
const emPool = [];
const emGeo = new THREE.CylinderGeometry(ENEMY_MISSILE.radius, ENEMY_MISSILE.radius, 1.5, 8);
const emMat = new THREE.MeshBasicMaterial({ color: 0xff8833 });
for (let i = 0; i < ENEMY_MISSILE.maxCount; i++) {
  const m = new THREE.Mesh(emGeo, emMat);
  m.visible = false;
  scene.add(m);
  emPool.push(m);
}
let emCursor = 0;

/** 發一發朝玩家的導引飛彈。 */
function fireEnemyMissile(x, y, z) {
  let mesh = null;
  for (let i = 0; i < emPool.length; i++) {
    const idx = (emCursor + i) % emPool.length;
    if (!emPool[idx].visible) { mesh = emPool[idx]; emCursor = (idx + 1) % emPool.length; break; }
  }
  if (!mesh) return;
  const dx = G.px - x, dy = G.py - y, dz = G.pz - z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const b = {
    mesh,
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(dx / d, dy / d, dz / d).multiplyScalar(ENEMY_MISSILE.speed),
    life: ENEMY_MISSILE.lifetime,
    homing: ENEMY_MISSILE.homing, // 導引窗口（2s 後直線飛）
    radius: ENEMY_MISSILE.radius,
  };
  mesh.visible = true;
  mesh.position.copy(b.pos);
  G.enemyMissiles.push(b);
}

/** 更新敵方導引飛彈（朝玩家導引）。dt 為幀單位。 */
export function updateEnemyMissiles(dt) {
  for (let i = G.enemyMissiles.length - 1; i >= 0; i--) {
    const b = G.enemyMissiles[i];
    // 導引窗口倒數（homing 幀內導引；過期後直線飛，防繞圈追殺閃不過）
    b.homing = (b.homing ?? ENEMY_MISSILE.homing) - dt;
    if (b.homing > 0) {
      // 導引：vel 朝玩家方向轉向（turnRate）
      const dx = G.px - b.pos.x, dy = G.py - b.pos.y, dz = G.pz - b.pos.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const target = new THREE.Vector3(dx / d, dy / d, dz / d).multiplyScalar(ENEMY_MISSILE.speed);
      b.vel.lerp(target, ENEMY_MISSILE.turnRate * dt);
    }
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0 || b.pos.z < -20) {
      b.mesh.visible = false;
      G.enemyMissiles.splice(i, 1);
      continue;
    }
    b.mesh.position.copy(b.pos);
    b.mesh.lookAt(G.px, G.py, G.pz); // 飛彈頭朝玩家
  }
}

/** 清空敵方導引飛彈。 */
export function resetEnemyMissiles() {
  for (const b of G.enemyMissiles) b.mesh.visible = false;
  G.enemyMissiles.length = 0;
}
