// ============================================================
//  bosses.js — boss 獨立模組（6 關各異）。
//  每關 boss 有獨立幾何（旗艦/飛艇/轟炸機/航母/要塞門/軌道核心）
//  + 獨立行為（移動 sine/figure8/circle + 發射 single/spread/burst/ring
//  + 狂暴）。enemies.js 的 type==='boss' 分支 delegate 到本模組，
//  遊戲邏輯仍依賴 e.pos + e.radius（碰撞盒與視覺分離）。
//  換 GLTF 只改 buildBossMesh（M8）。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { ENEMIES, BOSS_MODES, BOSS_ENRAGE, GATE, WORLD } from './config.js';
import { scene, camera } from './three-setup.js';
import { fireSingle } from './enemyBullets.js';

// 航母放飛機回呼（enemies.js 註冊；updateBoss 定期呼叫 spawn diver 朝玩家衝）
let _carrierSpawnCb = null;
export function setCarrierSpawnCallback(cb) { _carrierSpawnCb = cb; }

// ---- 共用材質（紅褐色系，敵方）----
const hullMat = new THREE.MeshStandardMaterial({ color: 0x8a3a2a, roughness: 0.6, metalness: 0.3 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x5a2418, roughness: 0.6, metalness: 0.3 });
const accentMat = new THREE.MeshStandardMaterial({ color: 0x331100, roughness: 0.5, metalness: 0.4 });
const glowMat = new THREE.MeshBasicMaterial({ color: 0xff4422 });

// ---- 6 種 boss 幾何（nose/朝玩家 = -z）----
function buildFlagship() {
  const g = new THREE.Group();
  // 長船身
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.4, 14.0), hullMat);
  g.add(hull);
  // 艦橋（後部）
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 3.0), darkMat);
  bridge.position.set(0, 1.6, 3.5);
  g.add(bridge);
  // 桅杆
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 4.0, 8), accentMat);
  mast.position.set(0, 4.0, 3.5);
  g.add(mast);
  // 前砲塔
  const turret = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.6), accentMat);
  turret.position.set(0, 0.9, -4.5);
  g.add(turret);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 4.0, 8), accentMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.9, -7.0);
  g.add(barrel);
  // 側面雷達
  for (const sx of [-1, 1]) {
    const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.2, 12), glowMat);
    radar.rotation.z = Math.PI / 2;
    radar.position.set(sx * 1.6, 2.2, 1.0);
    g.add(radar);
  }
  return g;
}

function buildBlimp() {
  const g = new THREE.Group();
  // 巨大氣囊（長橢球）
  const body = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), hullMat);
  body.scale.set(1.2, 0.8, 2.5);
  g.add(body);
  // 底部吊艙（放大，chase cam 看得見）
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.6, 6.0), darkMat);
  gondola.position.set(0, -5.0, 0);
  g.add(gondola);
  // 吊艙下砲
  const gunPod = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 2.0), accentMat);
  gunPod.position.set(0, -6.2, -1.5);
  g.add(gunPod);
  // 尾（垂直鰭 + 水平鰭，放大）
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.0, 3.0), darkMat);
  tailFin.position.set(0, 1.5, 13.0);
  g.add(tailFin);
  const sideFin = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.5, 3.0), darkMat);
  sideFin.position.set(0, -1.0, 13.0);
  g.add(sideFin);
  // 側面炮口
  for (const sx of [-1, 1]) {
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 3.0, 8), accentMat);
    gun.rotation.x = Math.PI / 2;
    gun.position.set(sx * 4.0, -1.0, -6.0);
    g.add(gun);
  }
  return g;
}

function buildBomber() {
  const g = new THREE.Group();
  // 長機身
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.6, 12.0), hullMat);
  g.add(fuselage);
  // 寬翼
  const wing = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.3, 3.0), darkMat);
  wing.position.z = 0.5;
  g.add(wing);
  // 4 引擎（翼下）
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.5, 8), accentMat);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(sx * 4.0, -0.5, sz * 2.5);
    g.add(eng);
  }
  // 尾翼
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.0, 2.0), darkMat);
  tail.position.set(0, 1.5, 5.5);
  g.add(tail);
  // 機腹炸彈艙
  const bay = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 4.0), accentMat);
  bay.position.set(0, -1.0, -1.0);
  g.add(bay);
  return g;
}

function buildCarrier() {
  const g = new THREE.Group();
  // 船體（加厚、亮色，吃水線看得見）
  const hull = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.0, 22.0), hullMat);
  hull.position.y = -0.5;
  g.add(hull);
  // 艦艏（船頭尖）
  const bow = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.0, 2.0), hullMat);
  bow.position.set(0, -0.3, -12.0);
  bow.rotation.x = -0.1;
  g.add(bow);
  // 飛行甲板（長而平，深色甲板）
  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.5, 22.0), darkMat);
  deck.position.y = 1.0;
  g.add(deck);
  // 艦島（右側、偏後，放大）
  const island = new THREE.Mesh(new THREE.BoxGeometry(3.0, 5.0, 6.0), darkMat);
  island.position.set(4.5, 3.5, 4.0);
  g.add(island);
  // 艦島雷達
  const radar = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.4, 12), glowMat);
  radar.position.set(4.5, 6.2, 4.0);
  g.add(radar);
  // 甲板斜角標線（航母特徵：斜角跑道）
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 18.0), glowMat);
    stripe.position.set(sx * 2.5, 1.3, -1.0);
    stripe.rotation.z = sx * 0.22; // 斜角
    g.add(stripe);
  }
  // 甲板前緣著艦燈
  const light = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.15, 0.3), glowMat);
  light.position.set(0, 1.3, -10.5);
  g.add(light);
  return g;
}

function buildFortressGate() {
  const g = new THREE.Group();
  // 巨型門體
  const gate = new THREE.Mesh(new THREE.BoxGeometry(14.0, 16.0, 4.0), hullMat);
  g.add(gate);
  // 中央核心（發光）
  const core = new THREE.Mesh(new THREE.SphereGeometry(2.0, 16, 12), glowMat);
  core.position.set(0, 0, -2.2);
  g.add(core);
  // 側塔
  for (const sx of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.0, 20.0, 5.0), darkMat);
    tower.position.set(sx * 8.0, 0, 0);
    g.add(tower);
    // 塔頂砲
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 3.0, 8), accentMat);
    turret.position.set(sx * 8.0, 11.0, -1.0);
    g.add(turret);
  }
  // 門縫（發光條）
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 14.0, 0.3), glowMat);
  seam.position.set(0, 0, -2.0);
  g.add(seam);
  return g;
}

function buildOrbitalCore() {
  const g = new THREE.Group();
  // 核心球（放大）
  const core = new THREE.Mesh(new THREE.SphereGeometry(5.0, 20, 16), hullMat);
  g.add(core);
  // 內層發光
  const inner = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), glowMat);
  g.add(inner);
  // 外環（2 個交叉環，角度錯開、加粗，看得見）
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(8.0, 0.6, 8, 32), darkMat);
  ring1.rotation.x = Math.PI / 2;
  g.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(9.0, 0.5, 8, 32), accentMat);
  ring2.rotation.x = Math.PI / 4; // 斜 45°，跟 ring1（水平）錯開、看得見
  g.add(ring2);
  // 環上砲台（放大，看得見）
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const t = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 3.0), accentMat);
    t.position.set(Math.cos(a) * 8.0, 0, Math.sin(a) * 8.0);
    t.lookAt(0, 0, 0);
    g.add(t);
  }
  return g;
}

// 6 關 boss 幾何註冊表（index = level - 1）
const BOSS_BUILDERS = [buildFlagship, buildBlimp, buildBomber, buildCarrier, buildFortressGate, buildOrbitalCore];

/** 依關卡建 boss 幾何。回傳 THREE.Group。材質獨立 clone（防狂暴染色污染共享材質、跨 boss 持久化）。 */
export function buildBossMesh(level) {
  const g = BOSS_BUILDERS[(level - 1) % BOSS_BUILDERS.length]();
  g.traverse(o => { if (o.isMesh) o.material = o.material.clone(); });
  return g;
}

/** boss 碰撞半徑（依關卡，貼近幾何：航母/要塞門大體）。 */
export function bossHitbox(level) {
  const r = [5.0, 5.0, 5.0, 7.0, 7.0, 6.0];
  return r[(level - 1) % r.length];
}

/** 血條高度（依 boss 幾何頂端：旗艦桅杆/飛艇氣囊/轟炸機/航母艦島/要塞門/軌道環）。 */
const BOSS_BAR_Y = [7, 9, 5, 7, 11, 10];

/** boss 高度（依種別：船/門貼水面浮動、飛行/太空高空）。
 *  baseY = 基準高度（水面 boss ≈0.6、飛行 boss =10）；ampY = 垂直擺動振幅（水面小幅浮動）。 */
const BOSS_ALT = [
  { baseY: 0.6, ampY: 0.4 }, // L1 旗艦（水面）
  { baseY: 10,  ampY: 6   }, // L2 飛艇（高空）
  { baseY: 10,  ampY: 7   }, // L3 轟炸機（高空）
  { baseY: 0.6, ampY: 0.4 }, // L4 航母（水面）
  { baseY: 0.6, ampY: 0.4 }, // L5 要塞門（貼地/水）
  { baseY: 10,  ampY: 12  }, // L6 軌道核心（太空）
];

// ---- boss 血條（billboard）----
/** 建 boss 血條。回傳 { group, fill }。 */
export function buildBossHealthBar() {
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
  group.renderOrder = 999;
  scene.add(group);
  return { group, fill };
}

/** 更新 boss 血條（位置 + 寬度 + billboard）。 */
export function updateBossHealthBar(bar, e) {
  bar.group.visible = true;
  bar.group.position.set(e.pos.x, e.pos.y + (e.barY || 5), e.pos.z);
  bar.group.lookAt(camera.position);
  const ratio = Math.max(0, e.hp / e.maxHp);
  bar.fill.scale.x = ratio;
  bar.fill.position.x = -5 * (1 - ratio);
  bar.fill.material.color.setHex(e.enraged ? 0xffaa22 : 0xff3344);
}

// ---- boss 行為 ----
/** 初始化 boss 狀態（spawn 時呼叫）。 */
export function initBoss(e) {
  const m = BOSS_MODES[G.level] || BOSS_MODES[1];
  e.mode = { ...m, amp: m.sineAmp ?? m.amp ?? m.radius, freq: m.sineFreq ?? m.freq ?? 0.02 };
  e.hp = m.hp;
  e.maxHp = m.hp;
  e.enraged = false;
  e.enrageFlash = 0;
  e.healthBar = buildBossHealthBar();
  e.barY = BOSS_BAR_Y[(G.level - 1) % BOSS_BAR_Y.length]; // 血條高度（依 boss 頂端）
  e.altY = BOSS_ALT[(G.level - 1) % BOSS_ALT.length]; // 高度（水面/高空）
  e.pos.y = e.altY.baseY; // 初始 y 依種別（船貼水面、飛行高空）
  e.radius = bossHitbox(G.level);
  // 記錄原始材質顏色（狂暴時疊紅）
  e._mats = [];
  e.mesh.traverse(o => { if (o.material && o.material.color) e._mats.push({ mat: o.material, orig: o.material.color.clone() }); });
}

/** 更新 boss（移動 + 發射 + 狂暴 + 血條）。dt 為幀單位。 */
export function updateBoss(e, dt) {
  const m = e.mode;
  // 狂暴偵測
  if (!e.enraged && e.hp <= e.maxHp * BOSS_ENRAGE.hpThreshold) {
    e.enraged = true;
    G.enrageCount++;
    if (m.enrage) {
      m.fire = m.enrage.fire;
      if (m.enrage.spreadCount) m.spreadCount = m.enrage.spreadCount;
      if (m.enrage.spreadAngle) m.spreadAngle = m.enrage.spreadAngle;
      if (m.enrage.burstCount) m.burstCount = m.enrage.burstCount;
      if (m.enrage.ringCount) m.ringCount = m.enrage.ringCount;
    }
  }
  const emul = e.enraged ? BOSS_ENRAGE : { intervalMul: 1, moveMul: 1, bulletSpeedMul: 1 };
  // 門（L5）是固定建築：不暫停、持續朝玩家推進（飛機不能懸停，門會逼過來）；
  // 到 GATE.minZ 停在航道邊緣（純 DPS 賽，不穿到背後變無法攻擊）。
  // 其他 boss：推到 z=80 就停（船/飛艇/飛機可以懸停）
  if (G.level === 5) {
    e.pos.z = Math.max(e.pos.z - GATE.speed * emul.moveMul * dt, GATE.minZ);
  } else if (e.pos.z > 80) {
    e.pos.z -= ENEMIES.boss.speed * emul.moveMul * dt;
  }
  e.phase += m.freq * emul.moveMul * dt;
  const ay = e.altY.ampY; // 垂直擺動振幅（水面小幅浮動、飛行/太空大幅）
  if (m.move === 'sine') {
    e.pos.x = e.baseX + Math.sin(e.phase) * m.amp;
    e.pos.y = e.altY.baseY + Math.sin(e.phase * 1.3) * ay; // 貼水面小幅浮動
  } else if (m.move === 'figure8') {
    e.pos.x = e.baseX + Math.sin(e.phase) * m.amp;
    e.pos.y = e.altY.baseY + Math.sin(e.phase * 2) * ay;
  } else {
    e.pos.x = e.baseX + Math.cos(e.phase) * m.amp;
    e.pos.y = e.altY.baseY + Math.sin(e.phase) * ay;
  }
  e.pos.y = Math.max(e.pos.y, 0.5); // 不鑽進海面（seaY=0）
  // 發射
  e.fireTimer = (e.fireTimer || 0) + dt;
  if (e.fireTimer >= m.fireInterval * emul.intervalMul) {
    e.fireTimer = 0;
    fireBossBullets(e, m, e.enraged ? m.bulletSpeed * emul.bulletSpeedMul : m.bulletSpeed);
  }
  // 航母（L4）：定期放飛機（diver 從甲板朝玩家衝）
  if (G.level === 4 && _carrierSpawnCb) {
    e.spawnTimer = (e.spawnTimer || 0) + dt;
    const spawnInt = e.enraged ? 90 : 150; // 狂暴時放更頻
    if (e.spawnTimer >= spawnInt) {
      e.spawnTimer = 0;
      _carrierSpawnCb(e.pos.x, e.pos.y, e.pos.z);
    }
  }
  // 狂暴視覺：機身疊紅 + 閃爍
  if (e.enraged) {
    e.enrageFlash = (e.enrageFlash || 0) + dt;
    const red = 0.55 + Math.sin(e.enrageFlash * 0.4) * 0.45;
    for (const { mat, orig } of e._mats) {
      mat.color.copy(orig).lerp(new THREE.Color(red, 0.1, 0.05), 0.7);
    }
  }
  // 血條
  if (e.healthBar) updateBossHealthBar(e.healthBar, e);
}

/** boss 依模式發子彈。 */
function fireBossBullets(e, m, speed) {
  const x = e.pos.x, y = e.pos.y, z = e.pos.z;
  const bs = speed || m.bulletSpeed;
  const dx = G.px - x, dy = G.py - y, dz = G.pz - z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const baseX = dx / d, baseY = dy / d, baseZ = dz / d;

  if (m.fire === 'single') {
    fireSingle(x, y, z, baseX, baseY, baseZ, bs);
  } else if (m.fire === 'spread') {
    const n = m.spreadCount || 3;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * m.spreadAngle;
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
      // 繞 y 軸旋轉「朝玩家」方向 → 環形彈朝玩家環射（非固定 -z 離散）
      const rx = baseX * Math.cos(a) - baseZ * Math.sin(a);
      const rz0 = baseX * Math.sin(a) + baseZ * Math.cos(a);
      fireSingle(x, y, z, rx, baseY, rz0, bs);
    }
  }
}