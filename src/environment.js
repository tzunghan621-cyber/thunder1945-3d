// ============================================================
//  environment.js — 環境細化：海面波浪動畫、天空、島嶼細節、各關色調。
//  由 three-setup.js 建立基礎場景，此模組在其上疊加動態效果。
// ============================================================
import * as THREE from 'three';
import { scene, sea, islands } from './three-setup.js';
import { WORLD } from './config.js';

// ---- 各關環境色調 ----
const LEVEL_THEMES = [
  { sky: 0x87ceeb, sea: 0x1a4a6e, fog: 0x87ceeb, fogNear: 80, fogFar: 300 },   // L1 太平洋（明亮）
  { sky: 0x6bb8d4, sea: 0x15405e, fog: 0x6bb8d4, fogNear: 70, fogFar: 280 },   // L2 珊瑚海（略深）
  { sky: 0x4a90b8, sea: 0x0e3050, fog: 0x4a90b8, fogNear: 60, fogFar: 250 },   // L3 中途島（灰藍）
  { sky: 0x3a7090, sea: 0x0a2540, fog: 0x3a7090, fogNear: 50, fogFar: 220 },   // L4 瓜達卡納爾（陰沉）
  { sky: 0x2a5070, sea: 0x081e35, fog: 0x2a5070, fogNear: 45, fogFar: 200 },   // L5 萊特灣（暗）
  { sky: 0x1a3050, sea: 0x051525, fog: 0x1a3050, fogNear: 40, fogFar: 180 },   // L6 沖繩（最暗）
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

// ---- 海面波浪動畫（vertex displacement）----
// sea 已在 three-setup.js 建立為 64×64 分段平面
let waveTime = 0;
function updateWaves(dt) {
  waveTime += dt * 0.02;
  const pos = sea.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const wave = Math.sin(x * 0.05 + waveTime) * 0.3
              + Math.cos(z * 0.03 + waveTime * 0.7) * 0.2
              + Math.sin((x + z) * 0.02 + waveTime * 1.3) * 0.15;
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

// ---- 各關色調切換 ----
export function setEnvironmentLevel(level) {
  const theme = LEVEL_THEMES[Math.min(level - 1, LEVEL_THEMES.length - 1)];
  // 天空
  scene.background = new THREE.Color(theme.fog);
  scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar);
  // 海面
  sea.material.color.set(theme.sea);
  // 天空穹頂
  skyDome.material.uniforms.topColor.value.set(theme.sky);
  skyDome.material.uniforms.bottomColor.value.set(theme.fog);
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
      isl.position.x = (Math.random() - 0.5) * 160;
      if (isl.userData.veg) {
        isl.userData.veg.position.x = isl.position.x;
        isl.userData.veg.position.z = isl.position.z;
      }
    }
  }
  // 雲漂移
  for (const c of clouds) {
    c.position.z -= WORLD.scrollSpeed * 0.3 * dt;
    if (c.position.z < -50) c.position.z = 200;
  }
  // 天空穹頂跟隨玩家（保持中心）
  skyDome.position.z = 0;
}

// 初始化：設第 1 關色調
setEnvironmentLevel(1);