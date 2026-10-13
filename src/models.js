// ============================================================
//  models.js — 模型層（M11）。GDD 一開始規劃的「模型抽象層」正式獨立。
//
//  ① mergeGroup：把「一堆零件 Mesh 組成的 Group」合併成 ≤2 個 Mesh
//     （受光零件一個、自發光零件一個），顏色寫進頂點色。
//     一架敵機 6~10 次 draw call → 1~2 次；boss 10~20 次 → 2 次。
//     零件寫法不變（照樣用 BoxGeometry/ConeGeometry 拼），可讀性不受影響。
//  ② 統一 low-poly flat shading 風格（法線由 shader 以螢幕空間導數求得，幾何不存法線）。
//  ③ 一般敵機的合併幾何依型別快取，同型別共用幾何與材質（userData.shared，移除時不 dispose）。
//  ④ 玩家機 / 敵機的近未來噴射機造型（取代二戰螺旋槳機剪影）。
//  換 GLTF：替換 buildXxx 回傳的 Group 即可，邏輯層只讀 pos + radius。
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
const _m = new THREE.Matrix4();

/** 單一零件 → 非索引、只留 position/color 的世界座標幾何。 */
function bakePart(mesh, rootInv) {
  let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g.applyMatrix4(_m.multiplyMatrices(rootInv, mesh.matrixWorld));
  // 不算頂點法線：材質全是 flatShading，法線由 fragment shader 以螢幕空間導數求得。
  // 省下 computeVertexNormals 與 normal 屬性（場景分段在遊戲中即時合併，這是主要 CPU 成本）。
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  _c.copy(mesh.material.color);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** 合併零件 Group → { lit, glow } 幾何（任一可能為 null）。來源幾何會被 dispose。 */
export function mergeParts(group) {
  group.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const lit = [], glow = [];
  group.traverse(o => {
    if (!o.isMesh) return;
    (o.material.isMeshBasicMaterial ? glow : lit).push(bakePart(o, rootInv));
  });
  const out = { lit: lit.length ? mergeGeometries(lit) : null, glow: glow.length ? mergeGeometries(glow) : null };
  for (const g of [...lit, ...glow]) g.dispose();
  group.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  return out;
}

/** 頂點色受光材質（低 poly 金屬感）。 */
export function litMaterial(opts = {}) {
  // DoubleSide：鏡像零件（左翼 = 右翼 x 取負）繞序相反，單面會被背面剔除
  return new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide, ...opts });
}
/** 頂點色自發光材質（燈、核心、座艙發光條）。 */
export function glowMaterial() {
  return new THREE.MeshBasicMaterial({ vertexColors: true });
}

/** 合併幾何 → 可放進場景的 Group。shared = 幾何/材質共用（移除時別 dispose）。 */
export function assemble({ lit, glow }, litMat, glowMat, shared = false) {
  const g = new THREE.Group();
  if (lit) { const m = new THREE.Mesh(lit, litMat); m.userData.shared = shared; g.add(m); }
  if (glow) { const m = new THREE.Mesh(glow, glowMat); m.userData.shared = shared; g.add(m); }
  return g;
}

/** 一次到位：零件 Group → 合併 → 新材質（每次獨立材質：boss/玩家需要個別染色）。 */
export function mergeGroup(group, litOpts) {
  return assemble(mergeParts(group), litMaterial(litOpts), glowMaterial());
}

// ============================================================
//  零件小工具
// ============================================================
const M = (color) => new THREE.MeshStandardMaterial({ color });
const B = (color) => new THREE.MeshBasicMaterial({ color });
function part(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

/** 平面翼（俯視多邊形，xz 平面，點序 [x,z]），厚度 t。後掠/三角翼都用這個。 */
function wingGeo(points, t) {
  const s = new THREE.Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  g.rotateX(Math.PI / 2); // shape 的 y → 世界 z；擠出方向 → -y
  g.translate(0, t / 2, 0);
  return g;
}
/** 左右對稱一片翼（右半邊點序，x ≥ 0），回傳兩片。 */
function wingPair(parent, half, t, mat, y = 0, dihedral = 0) {
  const r = part(parent, wingGeo(half, t), mat, 0, y, 0, 0, 0, dihedral);   // 上反角：翼尖上翹
  const l = part(parent, wingGeo(half.map(([x, z]) => [-x, z]), t), mat, 0, y, 0, 0, 0, -dihedral);
  return [l, r];
}
/** 錐形機身段（沿 z 軸），r0 = -z 端（機頭側）半徑、r1 = +z 端半徑、seg = 截面邊數（4 = 菱形截面，隱身機感）。
 *  所有模型都以「機頭朝 -z」建（敵機慣例）；玩家機最後整體轉 180°。 */
function body(parent, r0, r1, len, mat, z = 0, y = 0, seg = 6, sx = 1, sy = 1) {
  const g = new THREE.CylinderGeometry(r0, r1, len, seg);
  g.rotateX(-Math.PI / 2); // 圓柱 +y 端（r0）→ -z
  g.rotateZ(seg === 4 ? Math.PI / 4 : 0);
  g.scale(sx, sy, 1);
  return part(parent, g, mat, 0, y, z);
}

// ============================================================
//  玩家機：近未來雙發制空戰機（機頭 +z）
//  亮灰藍 + 青色識別條：在暗海/夜景上也一眼找得到自己。
// ============================================================
export const PLAYER_ENGINES = [[-0.42, 0.02, -2.75], [0.42, 0.02, -2.75]]; // 噴口（引擎噴焰位置，本地座標）

export function buildPlayerJet() {
  const g = new THREE.Group(); // 機頭 -z 建，最後轉 180° 成 +z
  const hull = M(0xb8c4d0), dark = M(0x4a5866), mid = M(0x8a98a8), canopy = M(0x1a2a3a);
  const stripe = B(0x33e0ff), nozzleGlow = B(0xff9a40);
  // 機身：機鼻細長 → 中段寬扁（菱形截面）→ 雙發尾段
  body(g, 0.02, 0.38, 2.2, hull, -2.6, 0.05, 4, 1.25, 0.8);
  body(g, 0.42, 0.62, 2.6, hull, -0.2, 0, 4, 1.5, 0.75);
  body(g, 0.62, 0.55, 1.6, mid, 1.9, 0, 4, 1.7, 0.7);
  // 座艙罩
  part(g, new THREE.SphereGeometry(0.42, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), canopy, 0, 0.28, -1.45).scale.set(0.75, 0.75, 2.0);
  // 進氣口
  for (const sx of [-1, 1]) part(g, new THREE.BoxGeometry(0.34, 0.42, 1.3), dark, sx * 0.72, -0.05, -0.6);
  // 主翼（大後掠三角翼，右半邊 [x,z]）
  wingPair(g, [[0.5, -1.2], [3.0, 1.0], [3.0, 1.6], [0.6, 1.9]], 0.08, hull, -0.02, 0.04);
  // 鴨翼
  wingPair(g, [[0.5, -2.1], [1.25, -1.55], [1.25, -1.3], [0.5, -1.55]], 0.05, mid, 0.08);
  // 雙垂尾（外傾 20°）
  for (const sx of [-1, 1]) {
    const fin = part(g, wingGeo([[0, 1.1], [0, 2.6], [1.2, 2.9], [1.2, 2.3]], 0.06), mid, sx * 0.55, 0.25, 0);
    fin.rotation.z = Math.PI / 2 - sx * 0.35;
  }
  // 雙發噴口 + 噴口內焰
  for (const [x, y, z] of PLAYER_ENGINES) {
    body(g, 0.28, 0.24, 0.5, dark, -z - 0.25, y, 8).position.x = -x;
    part(g, new THREE.CircleGeometry(0.2, 8), nozzleGlow, -x, y, -z + 0.01);
  }
  // 識別條（翼前緣 + 機背）
  for (const sx of [-1, 1]) part(g, new THREE.BoxGeometry(1.6, 0.03, 0.08), stripe, sx * 1.6, 0.06, -0.05, 0, -sx * 0.72, 0);
  part(g, new THREE.BoxGeometry(0.08, 0.03, 1.6), stripe, 0, 0.36, 0.5);
  const outer = new THREE.Group();
  g.rotation.y = Math.PI;
  outer.add(g);
  return mergeGroup(outer, { roughness: 0.45, metalness: 0.45 });
}

// ============================================================
//  敵機（曙光合眾國：暗紅/鐵灰，機頭 -z 朝玩家）
//  同型別合併幾何快取共用；造型依角色區分剪影，遠距離也認得出型別。
// ============================================================
const E_HULL = 0xb03c30, E_DARK = 0x4a3434, E_MID = 0x8c4c40, E_GLOW = 0xff5533; // M11 提亮（ACES 下原色幾乎全黑）

/** 敵機引擎噴口（本地座標，機尾在 +z）。shadows/引擎焰用。 */
export const ENEMY_ENGINES = {
  strafe: [[0, 0, 2.2]], diver: [[0, 0, 2.0]], weaver: [[-0.9, 0, 1.9], [0.9, 0, 1.9]],
  sweeper: [[-0.5, 0, 1.0], [0.5, 0, 1.0]], kamikaze: [[0, 0, 1.6]], missile: [[0, 0, 2.6]],
  gunship: [[-2.2, -0.2, 1.6], [2.2, -0.2, 1.6], [-3.6, -0.2, 1.4], [3.6, -0.2, 1.4]], drone: [],
};

const ENEMY_BUILDERS = {
  // 制空戰機：標準後掠翼單發
  strafe(g, h, d, m, glow) {
    body(g, 0.02, 0.32, 1.6, h, -2.0, 0, 4, 1.2, 0.8);
    body(g, 0.38, 0.45, 2.6, h, 0, 0, 4, 1.3, 0.8);
    part(g, new THREE.SphereGeometry(0.3, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), d, 0, 0.2, -1.0).scale.set(0.8, 0.8, 2);
    wingPair(g, [[0.4, -0.6], [2.4, 0.9], [2.4, 1.3], [0.4, 1.2]], 0.07, m);
    wingPair(g, [[0.3, 1.2], [1.1, 1.9], [1.1, 2.1], [0.3, 2.0]], 0.05, m);
    part(g, wingGeo([[0, 0.8], [0, 2.1], [0.9, 2.3], [0.9, 1.9]], 0.06), m, 0, 0.2, 0, 0, 0, Math.PI / 2);
    part(g, new THREE.CircleGeometry(0.22, 6), glow, 0, 0, 1.31);
  },
  // 攻擊機：前掠翼 + 機首長，俯衝感
  diver(g, h, d, m, glow) {
    body(g, 0.02, 0.3, 2.0, h, -2.2, 0, 4, 1.1, 0.9);
    body(g, 0.34, 0.4, 2.4, h, 0, 0, 4, 1.2, 0.9);
    wingPair(g, [[0.35, 0.6], [2.1, -0.4], [2.1, 0.0], [0.35, 1.2]], 0.07, m); // 前掠
    wingPair(g, [[0.3, 0.9], [1.0, 1.5], [1.0, 1.7], [0.3, 1.6]], 0.05, d);
    part(g, wingGeo([[0, 0.7], [0, 1.8], [0.8, 2.0], [0.8, 1.6]], 0.06), m, 0, 0.2, 0, 0, 0, Math.PI / 2);
    part(g, new THREE.CircleGeometry(0.2, 6), glow, 0, 0, 1.21);
  },
  // 雙尾撐機：蛇行的靈活機
  weaver(g, h, d, m, glow) {
    body(g, 0.02, 0.36, 1.4, h, -1.6, 0, 6, 1, 0.9);
    body(g, 0.4, 0.3, 1.8, h, -0.2, 0, 6, 1, 0.9);
    wingPair(g, [[0.3, -0.4], [2.6, 0.2], [2.6, 0.6], [0.3, 0.6]], 0.07, m);
    for (const sx of [-1, 1]) {
      body(g, 0.18, 0.2, 3.0, d, 1.0, 0, 6).position.x = sx * 0.9;
      part(g, wingGeo([[0, 1.8], [0, 2.6], [0.8, 2.8], [0.8, 2.4]], 0.05), m, sx * 0.9, 0.15, 0, 0, 0, Math.PI / 2);
      part(g, new THREE.CircleGeometry(0.15, 6), glow, sx * 0.9, 0, 2.51);
    }
    part(g, new THREE.BoxGeometry(1.9, 0.06, 0.4), m, 0, 0.5, 2.6);
  },
  // 飛翼：橫掃用的寬體鋸齒翼
  sweeper(g, h, d, m, glow) {
    wingPair(g, [[0, -1.4], [3.2, 0.6], [2.6, 1.0], [1.8, 0.6], [1.0, 1.0], [0, 0.6]], 0.22, h);
    body(g, 0.3, 0.5, 1.6, d, -0.4, 0.12, 6, 1.4, 0.6);
    for (const sx of [-1, 1]) part(g, new THREE.CircleGeometry(0.18, 6), glow, sx * 0.5, 0.05, 1.01);
  },
  // 自殺無人機：細長飛彈形 + 十字尾翼 + 紅色導引頭
  kamikaze(g, h, d, m, glow) {
    body(g, 0.02, 0.25, 0.9, glow, -1.75, 0, 8);
    body(g, 0.25, 0.28, 2.8, h, 0, 0, 8);
    for (let i = 0; i < 4; i++) {
      const f = part(g, wingGeo([[0.2, 0.6], [0.9, 1.3], [0.9, 1.5], [0.2, 1.4]], 0.04), m);
      f.rotation.z = i * Math.PI / 2 + Math.PI / 4;
    }
    wingPair(g, [[0.2, -0.3], [1.0, 0.2], [1.0, 0.4], [0.2, 0.4]], 0.04, d);
  },
  // 飛彈戰機：長機身 + 大翼 + 翼下飛彈
  missile(g, h, d, m, glow) {
    body(g, 0.02, 0.3, 1.8, h, -2.9, 0, 4, 1.1, 0.8);
    body(g, 0.34, 0.42, 4.0, h, 0, 0, 4, 1.2, 0.8);
    wingPair(g, [[0.4, -0.2], [3.0, 1.0], [3.0, 1.4], [0.4, 1.6]], 0.08, m);
    for (const sx of [-1, 1]) for (const k of [1.2, 2.2]) {
      body(g, 0.02, 0.12, 0.3, glow, -0.4, -0.25, 6).position.x = sx * k;
      body(g, 0.12, 0.12, 1.6, M(0xc8c8c0), 0.55, -0.25, 6).position.x = sx * k;
    }
    for (const sx of [-1, 1]) {
      const fin = part(g, wingGeo([[0, 1.2], [0, 2.4], [0.9, 2.6], [0.9, 2.2]], 0.06), m, sx * 0.3, 0.2, 0);
      fin.rotation.z = Math.PI / 2 + sx * 0.3;
    }
  },
  // 武裝直升炮艇（gunship）：寬機身 + 四發 + 側砲
  gunship(g, h, d, m, glow) {
    body(g, 0.5, 1.0, 2.2, h, -3.2, -0.1, 6, 1.1, 0.9);
    body(g, 1.0, 1.0, 4.4, h, 0, 0, 6, 1.1, 0.95);
    part(g, new THREE.BoxGeometry(1.2, 0.5, 1.4), M(0x1a2030), 0, 0.45, -3.1); // 駕駛艙窗
    wingPair(g, [[0.9, -0.6], [4.6, 0.2], [4.6, 1.2], [0.9, 1.4]], 0.14, m, 0.5);
    for (const sx of [-1, 1]) for (const k of [2.2, 3.6]) {
      body(g, 0.3, 0.34, 2.0, d, 0.4, -0.2, 8).position.x = sx * k;
    }
    for (const sx of [-1, 1]) {
      const c = body(g, 0.12, 0.16, 2.4, M(0x222222), -1.6, -0.7, 6);
      c.position.x = sx * 1.1;
    }
    part(g, wingGeo([[0, 1.6], [0, 3.0], [1.6, 3.3], [1.6, 2.6]], 0.1), m, 0, 0.8, 0, 0, 0, Math.PI / 2);
    for (const [x, y, z] of ENEMY_ENGINES.gunship) part(g, new THREE.CircleGeometry(0.24, 6), glow, x, y, z - 0.19);
  },
  // 無人機：四旋翼 + 中央紅色感測器
  drone(g, h, d, m, glow) {
    part(g, new THREE.OctahedronGeometry(0.45, 0), h, 0, 0, 0).scale.set(1, 0.55, 1.3);
    part(g, new THREE.SphereGeometry(0.14, 6, 4), glow, 0, -0.05, -0.55);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      part(g, new THREE.BoxGeometry(0.1, 0.06, 0.75), d, sx * 0.38, 0.08, sz * 0.38, 0, sx * sz * Math.PI / 4, 0);
      part(g, new THREE.CylinderGeometry(0.32, 0.32, 0.03, 8), m, sx * 0.62, 0.14, sz * 0.62);
    }
  },
};

const _enemyCache = new Map();
const _sharedLit = litMaterial({ roughness: 0.6, metalness: 0.3 });
const _sharedGlow = glowMaterial();

/** 一般敵機模型（同型別共用合併幾何 + 材質）。 */
export function buildEnemyModel(type) {
  if (!_enemyCache.has(type)) {
    const g = new THREE.Group();
    const b = ENEMY_BUILDERS[type] || ENEMY_BUILDERS.strafe;
    b(g, M(E_HULL), M(E_DARK), M(E_MID), B(E_GLOW));
    _enemyCache.set(type, mergeParts(g));
  }
  return assemble(_enemyCache.get(type), _sharedLit, _sharedGlow, true);
}

// ============================================================
//  防空炮台（M11：固定在海面浮台 / 地面上，不再浮在半空）
//  回傳 { group, head }：底座不動，砲塔頭 head 每幀 lookAt 玩家（砲管朝 +z）。
// ============================================================
let _turretCache = null;
export function buildTurretModel() {
  if (!_turretCache) {
    const base = new THREE.Group();
    part(base, new THREE.BoxGeometry(5.2, 0.9, 5.2), M(0x3a3e44), 0, -0.2, 0);               // 浮台
    part(base, new THREE.BoxGeometry(5.4, 0.2, 0.3), M(0xc8a030), 0, 0.3, 2.5);              // 警示邊
    part(base, new THREE.BoxGeometry(5.4, 0.2, 0.3), M(0xc8a030), 0, 0.3, -2.5);
    part(base, new THREE.CylinderGeometry(1.5, 1.9, 0.9, 8), M(0x4a4e54), 0, 0.6, 0);        // 轉台座
    for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) part(base, new THREE.SphereGeometry(0.16, 6, 4), B(0xff3322), x, 0.45, z);
    const head = new THREE.Group();
    part(head, new THREE.SphereGeometry(1.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M(E_HULL), 0, 0, 0).scale.set(1, 0.8, 1.15);
    part(head, new THREE.BoxGeometry(1.0, 0.7, 1.0), M(E_DARK), 0, 0.5, -0.3);
    for (const sx of [-1, 1]) body(head, 0.14, 0.18, 2.8, M(0x222222), 1.6, 0.45, 6).position.x = sx * 0.3; // 雙管朝 +z
    part(head, new THREE.SphereGeometry(0.18, 6, 4), B(E_GLOW), 0, 0.95, -0.2);
    _turretCache = { base: mergeParts(base), head: mergeParts(head) };
  }
  const group = assemble(_turretCache.base, _sharedLit, _sharedGlow, true);
  const head = assemble(_turretCache.head, _sharedLit, _sharedGlow, true);
  head.position.y = 1.05;
  group.add(head);
  return { group, head };
}
