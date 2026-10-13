// ============================================================
//  enemies.js — 敵機：生成 / 每幀行為 / 擊落 / 移除 + 敵方導引飛彈。
//  型別（數值在 config.js ENEMIES）：
//    strafe 直線 / diver 直線衝鋒（瞄準生成當下的玩家位置）/ weaver 蛇行 / sweeper 橫掃 /
//    kamikaze 快速直衝 / drone 無人機（V 字 4 機編隊）/ missile 發導引飛彈 /
//    gunship 扇形重彈 / turret 海面浮台炮台 / boss（行為在 bosses.js）/ pod（boss 弱點）
//  模型在 models.js（boss 在 bosses.js）；邏輯只依賴 e.pos + e.radius。
//  進場：+z 遠處生成、朝 -z 推進、過頭 despawn（boss/pod 除外）。
//  新增敵機型別的步驟見 docs/DEV-GUIDE.md。
// ============================================================
import * as THREE from 'three';
import { G, comboMult } from './game.js';
import { ENEMIES, ENEMY_MISSILE, COMBO, WORLD, ENEMY_HP_SCALE } from './config.js';
import { scene } from './three-setup.js';
import { maybeDrop, spawnPowerup } from './powerups.js';
import { spawnExplosion } from './particles.js';
import { fireFan, updateEnemyBullets, resetEnemyBullets } from './enemyBullets.js';
import { buildBossMesh, initBoss, updateBoss, setCarrierSpawnCallback, getPodDefs, buildPodMesh, podWorldPos, BOSS_SCALE } from './bosses.js';
import { emit } from './events.js';
import { buildEnemyModel, buildTurretModel } from './models.js';

// 一般敵機視覺放大（hitbox 不變）：chase cam 遠距離敵機只剩幾個像素，看不清威脅。
const ENEMY_VISUAL_SCALE = 1.35;
const TURRET_Y = 0.6; // 炮台高度（浮台在海面上）

/** 從場景移除並釋放 GPU 資源（同型別共用的幾何/材質標 userData.shared，不 dispose）。 */
function disposeMesh(mesh) {
  scene.remove(mesh);
  mesh.traverse(o => {
    if (o.userData.shared) return;
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}

/** 從 G.enemies 移除敵機（不計分）。 */
function removeEnemy(e, i = G.enemies.indexOf(e)) {
  e.mesh.visible = false;
  disposeMesh(e.mesh);
  if (e.healthBar) { e.healthBar.group.visible = false; disposeMesh(e.healthBar.group); }
  if (i >= 0) G.enemies.splice(i, 1);
}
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

// ---- 敵機模型（models.js：同型別共用合併幾何；boss 走 bosses.js）----
function buildEnemyMesh(type) {
  if (type === 'boss') return buildBossMesh(G.level);
  if (type === 'turret') return buildTurretModel(); // { group, head }
  return buildEnemyModel(type);
}

/** 更新所有敵機（按型別推進 + boss 發子彈 + despawn）。dt 為幀單位。 */
export function updateEnemies(dt) {
  // combo 倒數：window 內沒擊落就歸零。只有射程內有敵機時才倒數——
  // 波間空檔/敵機還在遠方飛來時不扣（combo 該反映打得好不好，不是關卡節奏）。
  if (G.combo > 0 && G.enemies.some(e => e.pos.z < COMBO.activeZ)) {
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
          removeEnemy(e, i);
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
        e.head.lookAt(G.px, G.py, G.pz); // 只轉砲塔頭（底座浮台不動），雙管朝玩家
        e.fireTimer = (e.fireTimer || 0) + dt;
        if (e.fireTimer >= s.fireInterval) {
          e.fireTimer = 0;
          fireFan(e.pos.x, e.pos.y + 1.6, e.pos.z, G.px, G.py, G.pz, 1, 0, s.bulletSpeed);
        }
        break;
      case 'pod':
        // boss 弱點：跟著 boss 走（L6 軌道核心的砲台繞核心公轉）；boss 消失則一起移除
        if (!G.enemies.includes(e.parent)) { removeEnemy(e, i); continue; }
        podWorldPos(e.parent, e.def, e.pos);
        if (e.def.fires && e.parent.podFire) {
          e.fireTimer = (e.fireTimer || 0) + dt;
          if (e.fireTimer >= e.def.fires) { e.fireTimer = 0; fireFan(e.pos.x, e.pos.y, e.pos.z, G.px, G.py, G.pz, 1, 0, 4.5); }
        }
        e.mesh.scale.setScalar(1 + Math.sin(G.time * 0.2 + e.def.x) * 0.12); // 脈動（弱點提示）
        break;
      case 'boss':
        updateBoss(e, dt); // 移動 + 發射 + 狂暴 + 血條（bosses.js）
        break;
    }
    e.mesh.position.copy(e.pos);
    // 受擊抖動（只抖 mesh，碰撞位置 e.pos 不動）；boss 太大不抖
    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
      if (e.type !== 'boss') {
        const k = 0.12 * (e.hitFlash / 7) * (e.radius + 0.5);
        e.mesh.position.x += (Math.random() - 0.5) * k;
        e.mesh.position.y += (Math.random() - 0.5) * k;
      }
    }
    // 姿態：banking（橫向速度→傾斜）+ pitch（垂直速度→機頭俯仰），飛機感
    // turret 固定（lookAt 砲管）、boss 大型（船/門/球不 banking）→ 排除
    if (e.type !== 'turret' && e.type !== 'boss' && e.type !== 'pod') {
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
    if (e.type !== 'boss' && e.pos.z < s.despawnZ) removeEnemy(e, i);
  }
}

/** 生成一架敵機。opts {x, y} 可覆蓋生成位置（wave 腳本用）。 */
export function spawnEnemy(type, opts = {}) {
  const s = ENEMIES[type];
  const built = buildEnemyMesh(type);
  const mesh = built.group || built;
  if (type !== 'boss' && type !== 'turret') mesh.scale.setScalar(ENEMY_VISUAL_SCALE);
  let x = opts.x !== undefined ? opts.x : (Math.random() * 2 - 1) * s.xRange;
  let y = opts.y !== undefined ? opts.y : 4 + Math.random() * 10;
  // 生成深度隨機化（打破「敵機都同一距離出現」的固定感）
  const spread = s.spawnZSpread || 0;
  const z = opts.z !== undefined ? opts.z : s.spawnZ + (Math.random() * 2 - 1) * spread;
  if (type === 'boss') { x = 0; y = 10; }
  if (type === 'turret') y = TURRET_Y; // 炮台固定在海面浮台 / 地面（M11 前隨機 4~14 浮在半空）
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
    waveTag: G.waveTag, // 所屬波次（waves.js 判斷清場）
    head: built.head || null, // 炮台砲塔頭（瞄準用）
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
  if (type === 'boss') { spawnPods(e); emit('bossSpawn', e); }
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

/** 生成 boss 弱點（M10）。弱點是獨立的 enemy 實體（type 'pod'），
 *  因此鎖定/導引/碰撞/計分全部沿用一般敵機流程，不必另寫一套。 */
function spawnPods(boss) {
  const defs = getPodDefs(G.level);
  boss.podsAlive = defs.length;
  for (const def of defs) {
    const mesh = buildPodMesh(def);
    const pod = {
      type: 'pod',
      mesh,
      pos: new THREE.Vector3(),
      parent: boss,
      def,
      hp: def.hp,
      radius: def.r * BOSS_SCALE,
      score: ENEMIES.pod.score,
      waveTag: boss.waveTag,
    };
    podWorldPos(boss, def, pod.pos);
    mesh.position.copy(pod.pos);
    scene.add(mesh);
    G.enemies.push(pod);
  }
}

/** 敵機被擊毀（碰撞模組呼叫）。salvoMult = 同一齊射第 n 架的倍率（機砲擊落 = 1）。回傳分數。 */
export function killEnemy(e, salvoMult = 1, src = null) {
  // combo：擊落 +1、重設倒數、按倍率計分
  G.combo += 1;
  G.comboTimer = COMBO.window;
  const pts = e.score * comboMult() * salvoMult;
  G.score += pts;
  G.killCount++;
  if (e.type === 'boss') {
    // boss 擊破：沿機身連環大爆炸
    for (let i = 0; i < 6; i++) {
      const r = e.radius * 0.8;
      spawnExplosion(e.pos.x + (Math.random() - 0.5) * r * 2, e.pos.y + Math.random() * r * 0.6, e.pos.z + (Math.random() - 0.5) * r * 2, 0xff7733, true);
    }
  } else {
    spawnExplosion(e.pos.x, e.pos.y, e.pos.z, e.type === 'pod' ? 0xffcc33 : 0xff8844, e.type === 'pod' || e.radius >= 1.5);
  }
  if (e.type === 'pod') {
    spawnPowerup('power', e.pos.x, e.pos.y, e.pos.z); // 打掉弱點必掉火力
    const b = e.parent;
    b.podsAlive = Math.max(0, (b.podsAlive || 0) - 1);
    if (e.def.role === 'catapult') b.catapults = Math.max(0, (b.catapults || 0) - 1);
    emit('podDestroyed', { boss: b, role: e.def.role });
    if (b.podsAlive === 0) emit('coreExposed', b);
  } else if (e.type !== 'boss') {
    maybeDrop(e.pos.x, e.pos.y, e.pos.z);
  }
  emit('kill', { enemy: e, pts, salvoMult, src });
  removeEnemy(e);
  // boss 死：清場剩餘護衛雜兵與弱點（避免殘留到下一波）
  if (e.type === 'boss') clearGuards();
  return pts;
}

/** 清場所有護衛雜兵與弱點（boss 死時呼叫）。 */
function clearGuards() {
  for (let i = G.enemies.length - 1; i >= 0; i--) {
    const e = G.enemies[i];
    if (e.isGuard || e.type === 'pod') {
      spawnExplosion(e.pos.x, e.pos.y, e.pos.z, 0xff8844);
      removeEnemy(e, i);
    }
  }
}

/** 重置（重開遊戲時清空）。 */
export function resetEnemies() {
  for (let i = G.enemies.length - 1; i >= 0; i--) removeEnemy(G.enemies[i], i);
  resetEnemyBullets();
  resetEnemyMissiles();
}

// ---- 敵機子彈池 + fireSingle 已抽到 enemyBullets.js（gunship/turret/boss 共用）----

/** 炮艇 spread 重彈（朝玩家水平扇形展開）。 */
function fireGunshipBullets(e, s) {
  fireFan(e.pos.x, e.pos.y, e.pos.z, G.px, G.py, G.pz, s.spreadCount || 5, s.spreadAngle, s.bulletSpeed);
}

// ---- 敵方導引飛彈（missile 戰機發，朝玩家導引、可閃避）----
const emPool = [];
// 彈體軸向沿 +z（lookAt 會把 +z 對準玩家）；M11 前圓柱軸是 y → 飛彈一直「橫著」飛
const emGeo = new THREE.ConeGeometry(ENEMY_MISSILE.radius * 0.7, 2.2, 8);
emGeo.rotateX(Math.PI / 2);
const emMat = new THREE.MeshStandardMaterial({ color: 0xd8d0c8, roughness: 0.4, metalness: 0.5, flatShading: true });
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
    prev: new THREE.Vector3(x, y, z), // swept 碰撞用
    vel: new THREE.Vector3(dx / d, dy / d, dz / d).multiplyScalar(ENEMY_MISSILE.speed),
    life: ENEMY_MISSILE.lifetime,
    homing: ENEMY_MISSILE.homing, // 導引窗口（2s 後直線飛）
    radius: ENEMY_MISSILE.radius,
  };
  mesh.visible = true;
  mesh.position.copy(b.pos);
  G.enemyMissiles.push(b);
}

const _emTarget = new THREE.Vector3();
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
      _emTarget.set(dx / d, dy / d, dz / d).multiplyScalar(ENEMY_MISSILE.speed);
      b.vel.lerp(_emTarget, 1 - Math.pow(1 - ENEMY_MISSILE.turnRate, dt)); // 幀率無關
    }
    b.prev.copy(b.pos);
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
