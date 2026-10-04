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
import { ENEMIES, ENEMY_BULLET, COMBO, BOSS_MODES, BOSS_ENRAGE } from './config.js';
import { scene, camera } from './three-setup.js';
import { maybeDrop } from './powerups.js';
import { spawnExplosion } from './particles.js';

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
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.6, 6.0), bodyMat);
    g.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3.0, 12), bodyMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -4.5;
    g.add(nose);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.3, 2.4), wingMat);
    wing.position.z = 0.5;
    g.add(wing);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.4, 1.6), wingMat);
    tail.position.set(0, 1.2, 2.5);
    g.add(tail);
    return g;
  }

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

/** boss 血條（billboard：背景 + 填充，面向鏡頭，boss 頭上）。回傳 { group, fill }。 */
function buildBossHealthBar() {
  const group = new THREE.Group();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 0.8),
    new THREE.MeshBasicMaterial({ color: 0x220000, side: THREE.DoubleSide, depthTest: false })
  );
  group.add(bg);
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 0.8),
    new THREE.MeshBasicMaterial({ color: 0xff3344, side: THREE.DoubleSide, depthTest: false })
  );
  group.add(fill);
  group.visible = false;
  group.renderOrder = 999; // 最上層
  scene.add(group);
  return { group, fill };
}

/** 更新 boss 血條（位置 + 寬度 + billboard）。 */
function updateBossHealthBar(bar, e) {
  bar.group.visible = true;
  bar.group.position.set(e.pos.x, e.pos.y + 5, e.pos.z);
  bar.group.lookAt(camera.position); // billboard 面向鏡頭
  const ratio = Math.max(0, e.hp / e.maxHp);
  // 填充錨定左側、從右邊消減（scale.x 縮放 + 左對齊偏移）
  bar.fill.scale.x = ratio;
  bar.fill.position.x = -5 * (1 - ratio);
  // 狂暴時變黃
  bar.fill.material.color.setHex(e.enraged ? 0xffaa22 : 0xff3344);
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
      case 'boss': {
        const m = e.mode;
        // 狂暴偵測：hp ≤ 30% 觸發（只一次），換更兇彈型 + 倍率
        if (!e.enraged && e.hp <= e.maxHp * BOSS_ENRAGE.hpThreshold) {
          e.enraged = true;
          G.enrageCount++; // main.js 讀增量觸發特效（警報/震動；血條變黃 + 機身變紅由本模組處理）
          if (m.enrage) {
            m.fire = m.enrage.fire;
            if (m.enrage.spreadCount) m.spreadCount = m.enrage.spreadCount;
            if (m.enrage.spreadAngle) m.spreadAngle = m.enrage.spreadAngle;
            if (m.enrage.burstCount) m.burstCount = m.enrage.burstCount;
            if (m.enrage.ringCount) m.ringCount = m.enrage.ringCount;
          }
        }
        const emul = e.enraged ? BOSS_ENRAGE : { intervalMul: 1, moveMul: 1, bulletSpeedMul: 1 };
        if (e.pos.z > 80) e.pos.z -= ENEMIES.boss.speed * emul.moveMul * dt;
        e.phase += m.freq * emul.moveMul * dt;
        if (m.move === 'sine') {
          e.pos.x = e.baseX + Math.sin(e.phase) * m.amp;
        } else if (m.move === 'figure8') {
          e.pos.x = e.baseX + Math.sin(e.phase) * m.amp;
          e.pos.y = 10 + Math.sin(e.phase * 2) * m.amp * 0.5;
        } else { // circle
          e.pos.x = e.baseX + Math.cos(e.phase) * m.amp;
          e.pos.y = 10 + Math.sin(e.phase) * m.amp * 0.6;
        }
        // 發子彈（狂暴時間隔減半、子彈更快）
        e.fireTimer = (e.fireTimer || 0) + dt;
        if (e.fireTimer >= m.fireInterval * emul.intervalMul) {
          e.fireTimer = 0;
          fireBossBullets(e, m, e.enraged ? m.bulletSpeed * emul.bulletSpeedMul : m.bulletSpeed);
        }
        // 狂暴視覺：機身變紅 + 閃爍
        if (e.enraged) {
          e.enrageFlash = (e.enrageFlash || 0) + dt;
          const red = 0.55 + Math.sin(e.enrageFlash * 0.4) * 0.45;
          e.mesh.traverse(o => { if (o.material && o.material.color) o.material.color.setRGB(red, 0.1, 0.05); });
        }
        // boss 頭上血條
        if (e.healthBar) updateBossHealthBar(e.healthBar, e);
        break;
      }
    }
    e.mesh.position.copy(e.pos);
    // 姿態：banking（橫向速度→傾斜）+ pitch（垂直速度→機頭俯仰），飛機感
    e._prevX = (e._prevX === undefined) ? e.pos.x : e._prevX;
    e._prevY = (e._prevY === undefined) ? e.pos.y : e._prevY;
    const dx = e.pos.x - e._prevX;
    const dy = e.pos.y - e._prevY;
    e._prevX = e.pos.x;
    e._prevY = e.pos.y;
    e.mesh.rotation.z = -dx * 0.5; // banking（右移右傾）
    e.mesh.rotation.x = dy * 0.3;  // pitch（上升機頭上）
    if (e.type === 'diver' || e.type === 'kamikaze') e.mesh.rotation.x += 0.35; // 衝鋒機頭朝下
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
    hp: s.hp,
    radius: s.hitboxRadius,
    score: s.score,
  };
  if (type === 'diver' || type === 'kamikaze') {
    const dx = G.px - x, dy = G.py - y, dz = G.pz - z;
    const d = Math.hypot(dx, dy, dz) || 1;
    e.dir = new THREE.Vector3(dx / d, dy / d, dz / d);
  }
  if (type === 'sweeper') e.dirX = -Math.sign(x) || 1;
  if (type === 'boss') {
    // 依關卡設 boss 模式（血量/移動/發子彈），正規化 amp/freq 參數
    const m = BOSS_MODES[G.level] || BOSS_MODES[1];
    e.mode = { ...m, amp: m.sineAmp ?? m.amp ?? m.radius, freq: m.sineFreq ?? m.freq ?? 0.02 };
    e.hp = m.hp;
    e.maxHp = m.hp; // 狂暴偵測基準
    e.enraged = false;
    e.enrageFlash = 0; // 狂暴閃爍時鐘
    e.healthBar = buildBossHealthBar(); // boss 頭上血條
  }
  mesh.position.copy(e.pos);
  scene.add(mesh);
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
}

// ---- 敵機子彈（object pool）----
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
function fireSingle(x, y, z, dirX, dirY, dirZ, speed) {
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

/** boss 依模式發子彈：single 單發 / spread 扇形 / burst 連發(角度錯開) / ring 環形。speed 可覆蓋（狂暴更快）。 */
function fireBossBullets(e, m, speed) {
  const x = e.pos.x, y = e.pos.y, z = e.pos.z;
  const bs = speed || m.bulletSpeed;
  // 朝玩家方向（單發/扇形的基準）
  const dx = G.px - x, dy = G.py - y, dz = G.pz - z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const baseX = dx / d, baseY = dy / d, baseZ = dz / d;

  if (m.fire === 'single') {
    fireSingle(x, y, z, baseX, baseY, baseZ, bs);
  } else if (m.fire === 'spread') {
    const n = m.spreadCount || 3;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * m.spreadAngle; // 扇形展開
      // 繞 z 軸旋轉基準方向（近似：x/y 平面偏轉）
      const rx = baseX * Math.cos(a) - baseY * Math.sin(a);
      const ry = baseX * Math.sin(a) + baseY * Math.cos(a);
      fireSingle(x, y, z, rx, ry, baseZ, bs);
    }
  } else if (m.fire === 'burst') {
    const n = m.burstCount || 3;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.3;
      const rx = baseX * Math.cos(a) - baseY * Math.sin(a);
      const ry = baseX * Math.sin(a) + baseY * Math.cos(a);
      fireSingle(x, y, z, rx, ry, baseZ, bs);
    }
  } else if (m.fire === 'ring') {
    const n = m.ringCount || 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      fireSingle(x, y, z, Math.cos(a), Math.sin(a) * 0.5, -1, bs);
    }
  }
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
