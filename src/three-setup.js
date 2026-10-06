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

// 海面（y=0 平面，64×64 分段供波浪動畫）
const seaGeo = new THREE.PlaneGeometry(1000, 1000, 64, 64);
seaGeo.rotateX(-Math.PI / 2);
const seaMat = new THREE.MeshStandardMaterial({ color: 0x1a4a6e, roughness: 0.35, metalness: 0.1 });
export const sea = new THREE.Mesh(seaGeo, seaMat);
sea.position.y = WORLD.seaY;
scene.add(sea);

// 遠景島嶼（程序化錐體，朝 -z 推進並循環）
const islandMat = new THREE.MeshStandardMaterial({ color: 0x3a5a3a, roughness: 1 });
export const islands = [];
window.__islands = islands;
for (let i = 0; i < 6; i++) {
  const r = 6 + Math.random() * 10;
  const h = 4 + Math.random() * 8;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), islandMat);
  // 島嶼放兩側（|x| > 25），中間航道留給船（L1/L4 boss 擺動範圍 ±12）
  const side = Math.random() < 0.5 ? -1 : 1;
  const ix = side * (28 + Math.random() * 52); // 28~80
  cone.position.set(ix, WORLD.seaY + h / 2 - 0.5, 60 + Math.random() * 140);
  cone.userData.hitR = r * 0.5; // hitbox 半徑（cone 尖頂，用底半徑一半）
  scene.add(cone);
  islands.push(cone);
}

// 鏡頭初始位置（玩家機在 (0,8,0)）
camera.position.set(0, 8 + CAMERA.offset.y, CAMERA.offset.z);
camera.lookAt(0, 8, CAMERA.lookAhead);

// 環境動態推進（波浪/島嶼/雲/色調）由 environment.js 的 updateEnvironment 負責。

export function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);