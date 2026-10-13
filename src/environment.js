// ============================================================
//  environment.js — 環境：海面波浪、天空、各關色調 + 道具（prop pool）。
//  各關道具（L1 浮標 / L2 風暴雨+閃電 / L3 港口礁石+燈塔+起重機+防波堤）
//  跟隨世界推進並循環；換 GLTF 道具只改 buildPropMesh（M8）。
// ============================================================
import * as THREE from 'three';
import { scene, sea, islands } from './three-setup.js';
import { WORLD } from './config.js';

// ---- 各關環境色調（L1-3：外海/風暴/港口；L4-6：暗色漸進，城市/要塞道具待補）----
const LEVEL_THEMES = [
  { sky: 0x87ceeb, sea: 0x1a4a6e, fog: 0x87ceeb, fogNear: 80, fogFar: 300, cloud: 0xffffff, cloudOp: 0.4, wave: 1.0 }, // L1 外海巡邏（明亮）
  { sky: 0x39485a, sea: 0x0a2030, fog: 0x44505e, fogNear: 60, fogFar: 240, cloud: 0x556070, cloudOp: 0.7, wave: 2.2 }, // L2 風暴走廊（陰暗、大浪）
  { sky: 0x5a8aa8, sea: 0x0e3050, fog: 0x5a8aa8, fogNear: 60, fogFar: 250, cloud: 0xdde8ee, cloudOp: 0.5, wave: 1.4 }, // L3 港口接舷（灰藍）
  { sky: 0x3a4a6a, sea: 0x0a2038, fog: 0x3a4a6a, fogNear: 50, fogFar: 220, cloud: 0x8899aa, cloudOp: 0.45, wave: 1.2 }, // L4 城市深處（黃昏）
  { sky: 0x22304a, sea: 0x071828, fog: 0x22304a, fogNear: 45, fogFar: 200, cloud: 0x556070, cloudOp: 0.5, wave: 1.2 }, // L5 天穹外環（暗要塞）
  { sky: 0x0a1020, sea: 0x03080f, fog: 0x0a1020, fogNear: 40, fogFar: 180, cloud: 0x334455, cloudOp: 0.5, wave: 1.0 }, // L6 天穹核心（深空）
];

// ---- 各關道具（prop pool）：{ type, count } ----
const LEVEL_PROPS = [
  [ { type: 'buoy', count: 6 } ], // L1 外海：航浮標
  [ ],                            // L2 風暴：雨+閃電（獨立池，不進 pool）
  [ { type: 'rock', count: 8 }, { type: 'lighthouse', count: 2 },
    { type: 'crane', count: 4 }, { type: 'break', count: 5 } ], // L3 港口
  [ { type: 'building', count: 18 }, { type: 'antenna', count: 6 } ], // L4 城市
  [ { type: 'fort', count: 8 }, { type: 'spire', count: 6 } ],       // L5 天穹外環
  [ { type: 'ring', count: 4 }, { type: 'core', count: 1 } ],        // L6 天穹核心
];

// ---- 天空穹頂（大球體 + 漸層 shader）----
function createSkyDome() {
  const geo = new THREE.SphereGeometry(500, 16, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color(0x4488cc) },
      bottomColor: { value: new THREE.Color(0x87ceeb) },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y * 0.5 + 0.5;
        gl_FragColor = vec4(mix(bottomColor, topColor, h), 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(geo, mat);
  scene.add(dome);
  return dome;
}
const skyDome = createSkyDome();

// ---- 海面波浪動畫（vertex displacement；振幅依關卡 wave）----
let waveTime = 0;
let waveAmp = 1.0;
function updateWaves(dt) {
  waveTime += dt * 0.02;
  const pos = sea.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const wave = (Math.sin(x * 0.05 + waveTime) * 0.3
               + Math.cos(z * 0.03 + waveTime * 0.7) * 0.2
               + Math.sin((x + z) * 0.02 + waveTime * 1.3) * 0.15) * waveAmp;
    pos.setY(i, wave);
  }
  pos.needsUpdate = true;
}

// ---- 島嶼植被（頂部綠球，跟隨島移動）----
for (const isl of islands) {
  const topY = isl.position.y + isl.geometry.parameters.height * 0.4;
  const r = isl.geometry.parameters.radius * 0.6;
  const veg = new THREE.Mesh(
    new THREE.SphereGeometry(r, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x2d8a3e, roughness: 0.9 })
  );
  veg.position.set(isl.position.x, topY, isl.position.z);
  scene.add(veg);
  isl.userData.veg = veg; // 跟隨島移動
}

// ---- 雲層（簡單白色球體群）----
const clouds = [];
for (let i = 0; i < 8; i++) {
  const cloud = new THREE.Mesh(
    new THREE.SphereGeometry(3 + Math.random() * 4, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 })
  );
  cloud.position.set(
    (Math.random() - 0.5) * 200,
    30 + Math.random() * 20,
    50 + Math.random() * 150
  );
  cloud.scale.y = 0.4; // 壓扁成雲形
  scene.add(cloud);
  clouds.push(cloud);
}

// ---- 道具（prop pool）----
const rockMat = new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.9 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6a6a72, roughness: 0.8 });
const craneMat = new THREE.MeshStandardMaterial({ color: 0x886633, roughness: 0.7, metalness: 0.3 });
const bldgMat = new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.7, metalness: 0.3 }); // 城市建築
const winMat = new THREE.MeshBasicMaterial({ color: 0xffdd88 }); // 窗燈
const fortMat = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6, metalness: 0.4 }); // 要塞結構
const spireMat = new THREE.MeshStandardMaterial({ color: 0x556677, roughness: 0.5, metalness: 0.5 });
const ringMat = new THREE.MeshStandardMaterial({ color: 0x667788, roughness: 0.4, metalness: 0.6 });
const coreMat = new THREE.MeshBasicMaterial({ color: 0xff4422 }); // 核心發光

/** 建道具幾何（換 GLTF 只改此處，M8）。 */
function buildPropMesh(type) {
  const g = new THREE.Group();
  if (type === 'buoy') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.6, 8),
      new THREE.MeshStandardMaterial({ color: 0xff6622, roughness: 0.6 }));
    body.position.y = 0.6;
    g.add(body);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffaa44 }));
    light.position.y = 1.6;
    g.add(light);
  } else if (type === 'rock') {
    const m = new THREE.Mesh(new THREE.ConeGeometry(2 + Math.random() * 2, 3 + Math.random() * 3, 6), rockMat);
    m.position.y = 1.2;
    g.add(m);
  } else if (type === 'lighthouse') {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 8, 10),
      new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.7 }));
    tower.position.y = 4;
    g.add(tower);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.5, 10),
      new THREE.MeshStandardMaterial({ color: 0xcc2222, roughness: 0.7 }));
    band.position.y = 5.5;
    g.add(band);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffee88 }));
    lamp.position.y = 8.5;
    g.add(lamp);
  } else if (type === 'crane') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), craneMat);
    base.position.y = 0.5;
    g.add(base);
    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12, 0.6), craneMat);
    mast.position.y = 6.5;
    g.add(mast);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 10), craneMat);
    jib.position.set(0, 12, -3);
    g.add(jib);
  } else if (type === 'break') {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 1.6, 3), stoneMat);
    wall.position.y = 0.8;
    g.add(wall);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1 + Math.random(), 6, 5), rockMat);
      b.position.set((Math.random() - 0.5) * 10, 1.6, (Math.random() - 0.5) * 2);
      b.scale.y = 0.7;
      g.add(b);
    }
  } else if (type === 'building') {
    // 城市建築：高樓 + 窗燈
    const h = 8 + Math.random() * 14;
    const body = new THREE.Mesh(new THREE.BoxGeometry(4 + Math.random() * 3, h, 4 + Math.random() * 3), bldgMat);
    body.position.y = h / 2;
    g.add(body);
    // 窗燈（發光小面片，幾層）
    const floors = Math.floor(h / 3);
    for (let f = 1; f < floors; f++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(4.2 + Math.random() * 3, 0.4, 0.1), winMat);
      win.position.set(0, f * 3, (4.2 + Math.random() * 3) / 2);
      g.add(win);
    }
  } else if (type === 'antenna') {
    // 天線塔：細柱 + 頂端燈
    const h = 14 + Math.random() * 8;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, h, 6), spireMat);
    mast.position.y = h / 2;
    g.add(mast);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), coreMat);
    tip.position.y = h;
    g.add(tip);
  } else if (type === 'fort') {
    // 要塞結構：八角台 + 砲塔
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 3, 8), fortMat);
    base.position.y = 1.5;
    g.add(base);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, 2, 8), fortMat);
    turret.position.y = 4;
    g.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 6), spireMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 4.5, -2);
    g.add(barrel);
  } else if (type === 'spire') {
    // 天穹尖塔：細長高塔 + 頂端發光
    const h = 16 + Math.random() * 10;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, h, 6), spireMat);
    shaft.position.y = h / 2;
    g.add(shaft);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 8), coreMat);
    orb.position.y = h;
    g.add(orb);
  } else if (type === 'ring') {
    // 天穹環：大型懸浮環（朝玩家面）
    const r = new THREE.Mesh(new THREE.TorusGeometry(10, 0.8, 8, 24), ringMat);
    r.position.y = 12;
    g.add(r);
    // 環上節點
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const n = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), coreMat);
      n.position.set(Math.cos(a) * 10, 12 + Math.sin(a) * 10, 0);
      g.add(n);
    }
  } else if (type === 'core') {
    // 天穹核心：發光球 + 外環
    const c = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12), coreMat);
    c.position.y = 14;
    g.add(c);
    const r = new THREE.Mesh(new THREE.TorusGeometry(8, 0.5, 8, 24), ringMat);
    r.position.y = 14;
    g.add(r);
  }
  return g;
}

let props = [];
// 高大實體道具（建築/塔/礁石…）只放航道兩側：玩家活動 x ±30，放進航道會擋住前方敵機/boss，
// 而且道具沒有碰撞，飛機直接穿樓。矮的/可穿越的（浮標、懸浮環、核心）不限。
const IN_LANE_OK = new Set(['buoy', 'ring', 'core']);
function propX(type) {
  if (IN_LANE_OK.has(type)) return (Math.random() - 0.5) * 120;
  return (Math.random() < 0.5 ? -1 : 1) * (36 + Math.random() * 34);
}
function clearProps() {
  for (const p of props) scene.remove(p.mesh);
  props = [];
}
function buildProps(level) {
  for (const cfg of (LEVEL_PROPS[level - 1] || [])) {
    for (let i = 0; i < cfg.count; i++) {
      const mesh = buildPropMesh(cfg.type);
      mesh.position.set(propX(cfg.type), 0, -40 + Math.random() * 240);
      scene.add(mesh);
      props.push({ type: cfg.type, mesh, bob: Math.random() * Math.PI * 2 });
    }
  }
}

// ---- 暴雨（L2 風暴；細長透明盒，快速下落 + 跟隨世界）----
const RAIN_COUNT = 80;
const rainGeo = new THREE.BoxGeometry(0.06, 2.5, 0.06);
const rainMat = new THREE.MeshBasicMaterial({ color: 0x99bbee, transparent: true, opacity: 0.35 });
const rain = [];
for (let i = 0; i < RAIN_COUNT; i++) {
  const m = new THREE.Mesh(rainGeo, rainMat);
  m.visible = false;
  scene.add(m);
  rain.push({ m, x: (Math.random() - 0.5) * 160, y: Math.random() * 50, z: 10 + Math.random() * 180 });
}
let rainOn = false;
function setRain(on) {
  rainOn = on;
  for (const r of rain) r.m.visible = on;
}

// ---- 閃電（L2 ；方向光瞬間提亮 + 衰減）----
const flashLight = new THREE.DirectionalLight(0xddeeff, 0);
flashLight.position.set(0, 60, 40);
scene.add(flashLight);
let boltTimer = 0;
let boltFlash = 0;

// ---- 各關切換 ----
let currentLevel = 1;
export function setEnvironmentLevel(level) {
  currentLevel = level;
  const theme = LEVEL_THEMES[Math.min(level - 1, LEVEL_THEMES.length - 1)];
  // 天空/海/霧
  scene.background = new THREE.Color(theme.fog);
  scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar);
  sea.material.color.set(theme.sea);
  skyDome.material.uniforms.topColor.value.set(theme.sky);
  skyDome.material.uniforms.bottomColor.value.set(theme.fog);
  // 雲（顏色/濃度）
  for (const c of clouds) {
    c.material.color.set(theme.cloud);
    c.material.opacity = theme.cloudOp;
  }
  // 波浪振幅
  waveAmp = theme.wave;
  // 島嶼：L1/L4/L5 顯示（L2 風暴、L3 港口、L6 深空不顯示）
  const showIslands = level === 1 || level === 4 || level === 5;
  for (const isl of islands) {
    isl.visible = showIslands;
    if (isl.userData.veg) isl.userData.veg.visible = showIslands;
  }
  // 道具
  clearProps();
  buildProps(level);
  // 風暴
  setRain(level === 2);
  boltFlash = 0;
  boltTimer = 60;
}

// ---- 每幀更新 ----
export function updateEnvironment(dt) {
  updateWaves(dt);
  // 島嶼推進 + 循環（含植被跟隨）
  for (const isl of islands) {
    isl.position.z -= WORLD.scrollSpeed * dt;
    if (isl.userData.veg) isl.userData.veg.position.z = isl.position.z;
    if (isl.position.z < -60) {
      isl.position.z = 200 + Math.random() * 60;
      // 回收仍放兩側（|x| ≥ 28），中央航道留給船（與 three-setup 初始放置一致）
      const side = Math.random() < 0.5 ? -1 : 1;
      isl.position.x = side * (28 + Math.random() * 52);
      if (isl.userData.veg) {
        isl.userData.veg.position.x = isl.position.x;
        isl.userData.veg.position.z = isl.position.z;
      }
    }
  }
  // 道具推進 + 循環（浮標上下浮動）
  for (const p of props) {
    p.mesh.position.z -= WORLD.scrollSpeed * dt;
    if (p.type === 'buoy') {
      p.bob += dt * 0.05;
      p.mesh.position.y = Math.sin(p.bob) * 0.25;
    }
    if (p.mesh.position.z < -60) {
      p.mesh.position.z = 200 + Math.random() * 60;
      p.mesh.position.x = propX(p.type);
    }
  }
  // 雨（L2）
  if (rainOn) {
    for (const r of rain) {
      r.y -= 4 * dt;
      r.z -= WORLD.scrollSpeed * 0.5 * dt;
      if (r.y < 0) { r.y = 50; r.x = (Math.random() - 0.5) * 160; }
      if (r.z < -40) r.z = 180;
      r.m.position.set(r.x, r.y, r.z);
    }
  }
  // 閃電（L2）：隨機觸發 + 衰減
  if (currentLevel === 2) {
    boltTimer -= dt;
    if (boltTimer <= 0) { boltFlash = 1; boltTimer = 120 + Math.random() * 240; }
  }
  boltFlash *= Math.pow(0.9, dt);
  flashLight.intensity = boltFlash * 3;
  // 雲漂移
  for (const c of clouds) {
    c.position.z -= WORLD.scrollSpeed * 0.3 * dt;
    if (c.position.z < -50) c.position.z = 200;
  }
  // 天空穹頂跟隨玩家（保持中心）
  skyDome.position.z = 0;
}

// 初始化：設第 1 關
setEnvironmentLevel(1);