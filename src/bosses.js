// ============================================================
//  bosses.js — boss：6 種幾何 + 行為 + 弱點 + 血條。
//  「哪一關出哪一隻」= LEVEL_BOSS（種別 key）；幾何/碰撞/高度/弱點/血條高度都以種別查表。
//  數值（血量/移動/彈型/狂暴）在 config.js BOSS_MODES（以關卡為 key：難度跟關卡走）。
//  行為：移動 sine/figure8/circle、發射 single/spread/burst/ring、hp ≤30% 狂暴、
//        弱點 pod（BOSS_PODS）在時核心減傷且不可鎖；種別特例：gate 持續推進、
//        carrier 彈射器放飛機、orbital 環砲公轉。
//  enemies.js 的 type==='boss' 委派到本模組；邏輯只依賴 e.pos + e.radius。
//  換 GLTF：替換 BOSS_BUILDERS 的函式（回傳 Group），其餘不動。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { ENEMIES, BOSS_MODES, BOSS_ENRAGE, GATE, WORLD } from './config.js';
import { scene, camera } from './three-setup.js';
import { fireFan } from './enemyBullets.js';
import { mergeGroup } from './models.js';
import { emit } from './events.js';

// 航母放飛機回呼（enemies.js 註冊；updateBoss 定期呼叫 spawn diver 朝玩家衝）
let _carrierSpawnCb = null;
export function setCarrierSpawnCallback(cb) { _carrierSpawnCb = cb; }

// ---- 共用材質（紅褐色系，敵方）----
// M11 提亮一階：ACES 色調映射會壓暗中低明度，原配色在暗場景裡只剩剪影
const hullMat = new THREE.MeshStandardMaterial({ color: 0xb04c38, roughness: 0.6, metalness: 0.3 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 0.6, metalness: 0.3 });
const accentMat = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.5, metalness: 0.4 });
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

// ---- boss 種別（M11）----
// 關卡 → boss 種別。M11 起 L3/L4 對調：航母停在「港口接舷」、轟炸機出現在「城市深處」
// （之前航母開進城市、轟炸機在港口）。所有幾何/高度/弱點/血條表都以種別為 key，
// 關卡只決定「出哪一隻」，換順序不必動五張表。
export const LEVEL_BOSS = ['flagship', 'blimp', 'carrier', 'bomber', 'gate', 'orbital'];
export function bossKind(level) { return LEVEL_BOSS[(level - 1) % LEVEL_BOSS.length]; }

const BOSS_BUILDERS = { flagship: buildFlagship, blimp: buildBlimp, bomber: buildBomber, carrier: buildCarrier, gate: buildFortressGate, orbital: buildOrbitalCore };

/** 依關卡建 boss 模型：零件合併成 2 個 mesh（M11），每隻 boss 獨立材質（狂暴染紅不污染下一隻）。 */
export function buildBossMesh(level) {
  return mergeGroup(BOSS_BUILDERS[bossKind(level)](), { roughness: 0.6, metalness: 0.35 });
}

/** boss 碰撞半徑（貼近幾何：航母/要塞門大體）。 */
const BOSS_HITBOX = { flagship: 5, blimp: 5, bomber: 5, carrier: 7, gate: 7, orbital: 6 };
export function bossHitbox(level) { return BOSS_HITBOX[bossKind(level)]; }

/** 血條高度（依 boss 幾何頂端：旗艦桅杆/飛艇氣囊/轟炸機/航母艦島/要塞門/軌道環）。 */
const BOSS_BAR_Y = { flagship: 7, blimp: 9, bomber: 5, carrier: 7, gate: 11, orbital: 10 };

/** boss 高度（依種別：船/門貼水面浮動、飛行/太空高空）。
 *  baseY = 基準高度（水面 boss ≈0.6、飛行 boss =10）；ampY = 垂直擺動振幅（水面小幅浮動）。 */
const BOSS_ALT = {
  flagship: { baseY: 0.6, ampY: 0.4 }, // 水面
  blimp:    { baseY: 14,  ampY: 3   }, // 高空（放大後吊艙下緣約 -10，抬高避免泡進海裡）
  bomber:   { baseY: 10,  ampY: 7   }, // 高空
  carrier:  { baseY: 0.6, ampY: 0.4 }, // 水面
  gate:     { baseY: 0.6, ampY: 0.4 }, // 貼地
  orbital:  { baseY: 11,  ampY: 5   }, // 太空（核心半徑 8，擺幅收小）
};

// ---- boss 弱點 pod（M10）----
// 座標 = boss 本地偏移（boss 不旋轉，nose 朝 -z；L6 例外：ring 型繞核心公轉）。
// 位置對齊各 boss 幾何上「看起來就該打」的部件：砲塔/雷達/引擎/彈射器/塔頂砲/環砲。
// fires = 該弱點自己開火的間隔（幀），打掉就少一個火源；role 'catapult' = 航母彈射器（全毀就不再放飛機）。
const BOSS_PODS = {
  flagship: [ // 哨兵・旗艦：前砲塔 + 兩側雷達
    { x: 0, y: 1.3, z: -4.5, r: 1.3, hp: 20, fires: 110 },
    { x: -1.6, y: 2.2, z: 1.0, r: 1.0, hp: 16 },
    { x: 1.6, y: 2.2, z: 1.0, r: 1.0, hp: 16 },
  ],
  blimp: [ // 颶風・飛艇：兩側炮口 + 吊艙下砲
    { x: -4.0, y: -1.0, z: -6.0, r: 1.2, hp: 22, fires: 120 },
    { x: 4.0, y: -1.0, z: -6.0, r: 1.2, hp: 22, fires: 120 },
    { x: 0, y: -6.2, z: -1.5, r: 1.3, hp: 26 },
  ],
  bomber: [ // 堡壘・轟炸機：4 引擎
    { x: -4.0, y: -0.5, z: -2.5, r: 1.1, hp: 30 },
    { x: 4.0, y: -0.5, z: -2.5, r: 1.1, hp: 30 },
    { x: -4.0, y: -0.5, z: 2.5, r: 1.1, hp: 30 },
    { x: 4.0, y: -0.5, z: 2.5, r: 1.1, hp: 30 },
  ],
  carrier: [ // 利維坦・航母：兩座彈射器（全毀 = 停止放飛機）+ 艦島雷達
    { x: -2.5, y: 1.7, z: -7.0, r: 1.3, hp: 30, role: 'catapult' },
    { x: 2.5, y: 1.7, z: -7.0, r: 1.3, hp: 30, role: 'catapult' },
    { x: 4.5, y: 6.2, z: 4.0, r: 1.2, hp: 30, fires: 100 },
  ],
  gate: [ // 守門人・要塞門：兩座塔頂砲（核心在門中央）
    { x: -8.0, y: 11.0, z: -1.0, r: 1.5, hp: 45, fires: 90 },
    { x: 8.0, y: 11.0, z: -1.0, r: 1.5, hp: 45, fires: 90 },
  ],
  orbital: [0, 1, 2, 3].map(i => ( // 天降・軌道核心：環上 4 砲台，繞核心公轉（轉到背面時會被核心擋住）
    { ring: 8, angle: (i / 4) * Math.PI * 2, y: 0, x: i, r: 1.4, hp: 40, fires: 130 }
  )),
};
// boss 整體放大（M10）：chase cam 下遠處的 boss 只佔畫面一小塊，看不出部件、也不像「大型」。
// 幾何、碰撞球、弱點位置/半徑、血條高度一起乘，邏輯仍只讀 pos + radius。
export const BOSS_SCALE = 1.6;
const podMat = new THREE.MeshBasicMaterial({ color: 0xffaa22 });
const podShellMat = new THREE.MeshBasicMaterial({ color: 0xffdd66, transparent: true, opacity: 0.35, depthWrite: false });

/** 該關弱點定義。 */
export function getPodDefs(level) { return BOSS_PODS[bossKind(level)] || []; }

/** 弱點視覺：發光核 + 半透明外殼（脈動在 enemies.js）。材質 clone：移除時會 dispose。 */
export function buildPodMesh(def) {
  const g = new THREE.Group();
  g.scale.setScalar(BOSS_SCALE);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(def.r * 0.6, 12, 8), podMat.clone()));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(def.r, 12, 8), podShellMat.clone()));
  return g;
}

/** 弱點世界座標（寫入 out）。 */
export function podWorldPos(boss, def, out) {
  const k = BOSS_SCALE;
  if (def.ring) {
    const a = def.angle + (boss.spin || 0);
    return out.set(boss.pos.x + Math.cos(a) * def.ring * k, boss.pos.y + def.y * k, boss.pos.z + Math.sin(a) * def.ring * k);
  }
  return out.set(boss.pos.x + def.x * k, boss.pos.y + def.y * k, boss.pos.z + def.z * k);
}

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
  e.kind = bossKind(G.level);
  e.barY = BOSS_BAR_Y[e.kind] * BOSS_SCALE; // 血條高度（依 boss 頂端）
  e.altY = BOSS_ALT[e.kind]; // 高度（水面/高空）
  e.pos.y = e.altY.baseY; // 初始 y 依種別（船貼水面、飛行高空）
  e.radius = bossHitbox(G.level) * BOSS_SCALE;
  e.mesh.scale.setScalar(BOSS_SCALE);
  // 記錄原始材質顏色（狂暴時疊紅）
  e._mats = [];
  e.mesh.traverse(o => { if (o.material && o.material.color) e._mats.push({ mat: o.material, orig: o.material.color.clone() }); });
  // M10 弱點/連發/公轉狀態
  e.podFire = true;
  e.catapults = getPodDefs(G.level).filter(d => d.role === 'catapult').length;
  e.spin = 0;
  e.burstLeft = 0;
  // 裝甲罩（在 _mats 之後加，狂暴染紅不影響它）：弱點還在時顯示，核心只吃 BOSS_ARMOR.dmgMul 傷害
  e.armorMesh = new THREE.Mesh(
    new THREE.SphereGeometry(bossHitbox(G.level) * 1.08, 20, 14), // mesh 已放大，子物件用未放大半徑
    new THREE.MeshBasicMaterial({ color: 0x66bbff, transparent: true, opacity: 0.12, depthWrite: false })
  );
  e.mesh.add(e.armorMesh);
}

/** 更新 boss（移動 + 發射 + 狂暴 + 血條）。dt 為幀單位。 */
export function updateBoss(e, dt) {
  const m = e.mode;
  // 狂暴偵測
  if (!e.enraged && e.hp <= e.maxHp * BOSS_ENRAGE.hpThreshold) {
    e.enraged = true;
    emit('enrage', e);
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
  // 其他 boss：推到 ENEMIES.boss.stopZ 就停（船/飛艇/飛機可以懸停）
  if (e.kind === 'gate') {
    e.pos.z = Math.max(e.pos.z - GATE.speed * emul.moveMul * dt, GATE.minZ);
  } else if (e.pos.z > ENEMIES.boss.stopZ) {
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
  // 連發（burst）：逐發、每發重新瞄準
  if (e.burstLeft > 0) {
    e.burstTimer -= dt;
    if (e.burstTimer <= 0) {
      fireFan(e.pos.x, e.pos.y, e.pos.z, G.px, G.py, G.pz, 1, 0, e.burstSpeed);
      e.burstLeft--;
      e.burstTimer = m.burstGap || 6;
    }
  }
  // L6 軌道核心：環砲繞核心公轉（mesh 反向旋轉 = 角度 +spin，跟 podWorldPos 一致）
  if (e.kind === 'orbital') {
    e.spin += 0.012 * emul.moveMul * dt;
    e.mesh.rotation.y = -e.spin;
  }
  // 裝甲罩：弱點全毀消失；被打中時短暫變亮（告訴玩家「打不太動」）
  if (e.armorMesh) {
    e.armorMesh.visible = e.podsAlive > 0;
    if (e.armorFlash > 0) e.armorFlash -= dt;
    e.armorMesh.material.opacity = 0.12 + Math.max(0, e.armorFlash || 0) * 0.03;
  }
  // 航母（L4）：定期放飛機（diver 從甲板朝玩家衝）；彈射器全毀就停
  if (e.kind === 'carrier' && _carrierSpawnCb && e.catapults > 0) {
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
  if (m.fire === 'single') {
    fireFan(x, y, z, G.px, G.py, G.pz, 1, 0, bs);
  } else if (m.fire === 'spread') {
    fireFan(x, y, z, G.px, G.py, G.pz, m.spreadCount || 3, m.spreadAngle, bs);
  } else if (m.fire === 'burst') {
    // 連發：交給 updateBoss 逐發發射（burstGap 間隔、每發重新瞄準）
    e.burstLeft = m.burstCount || 3;
    e.burstTimer = 0;
    e.burstSpeed = bs;
  } else if (m.fire === 'ring') {
    // 環形：水平面一圈，以「朝玩家」為 0° 起點
    const n = m.ringCount || 8;
    fireFan(x, y, z, G.px, G.py, G.pz, n, (Math.PI * 2) / n, bs);
  }
}
