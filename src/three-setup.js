// ============================================================
//  three-setup.js — Three.js scene / renderer / camera / 環境。
//  鏡頭為獨立一層（chase cam），遊戲邏輯全走世界座標。
// ============================================================
import * as THREE from 'three';
import { CAMERA, WORLD } from './config.js';

export const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById('game'),
  antialias: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

export const scene = new THREE.Scene();
scene.background = new THREE.Color(WORLD.fog.color);
scene.fog = new THREE.Fog(WORLD.fog.color, WORLD.fog.near, WORLD.fog.far);

export const camera = new THREE.PerspectiveCamera(
  CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far
);

// 燈光
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const sun = new THREE.DirectionalLight(0xfff2d0, 1.1);
sun.position.set(30, 60, 20);
scene.add(sun);

// 海面（y=0 平面）
const seaGeo = new THREE.PlaneGeometry(1000, 1000);
const seaMat = new THREE.MeshStandardMaterial({ color: 0x1a4a6e, roughness: 0.35, metalness: 0.1 });
const sea = new THREE.Mesh(seaGeo, seaMat);
sea.rotation.x = -Math.PI / 2;
sea.position.y = WORLD.seaY;
scene.add(sea);

// 地面格線（CanvasTexture 重複紋理，offset 流動 → 無跳動的前進感）
function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a1428';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#2a6a9e';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40); // 400 單位 / 40 = 每格 10 單位
  return tex;
}
const gridTex = makeGridTexture();
const grid = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400),
  new THREE.MeshBasicMaterial({ map: gridTex }),
);
grid.rotation.x = -Math.PI / 2;
grid.position.y = WORLD.seaY + 0.02;
scene.add(grid);

// 遠景島嶼（程序化錐體，朝 -z 推進並循環）
const islandMat = new THREE.MeshStandardMaterial({ color: 0x3a5a3a, roughness: 1 });
export const islands = [];
window.__islands = islands;
for (let i = 0; i < 6; i++) {
  const r = 6 + Math.random() * 10;
  const h = 4 + Math.random() * 8;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), islandMat);
  cone.position.set((Math.random() - 0.5) * 160, WORLD.seaY + h / 2 - 0.5, 60 + Math.random() * 140);
  cone.userData.hitR = r * 0.5; // hitbox 半徑（cone 尖頂，用底半徑一半）
  scene.add(cone);
  islands.push(cone);
}

// 鏡頭初始位置（玩家機在 (0,8,0)）
camera.position.set(0, 8 + CAMERA.offset.y, CAMERA.offset.z);
camera.lookAt(0, 8, CAMERA.lookAhead);

// ---- 背景推進（提供前進感）----
// 格線：texture offset 沿世界 -z 流動（plane 旋轉後 local y = 世界 z），無跳動。
// 島嶼：朝 -z 推進，過頭後回 +z 遠處。
let _WORLD_SCROLL = 0;
window.__WORLD_SCROLL = () => _WORLD_SCROLL;
export function updateWorld(dt) {
  // 格線流動：offset 減少 → 紋理朝 local +y（世界 -z）移動 → 朝玩家推進
  const cell = 10; // 每格 10 單位
  _WORLD_SCROLL -= (WORLD.scrollSpeed * dt) / cell;
  gridTex.offset.y = _WORLD_SCROLL % 1;
  // 島嶼推進 + 循環
  for (const isl of islands) {
    isl.position.z -= WORLD.scrollSpeed * dt;
    if (isl.position.z < -60) {
      isl.position.z = 200 + Math.random() * 60;
      isl.position.x = (Math.random() - 0.5) * 160;
    }
  }
}

export function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);