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

// 海面（y=0 平面，M5 加波浪/紋理）
const seaGeo = new THREE.PlaneGeometry(1000, 1000);
const seaMat = new THREE.MeshStandardMaterial({ color: 0x1a4a6e, roughness: 0.35, metalness: 0.1 });
const sea = new THREE.Mesh(seaGeo, seaMat);
sea.rotation.x = -Math.PI / 2;
sea.position.y = WORLD.seaY;
scene.add(sea);

// 地面格線（視覺參考，M1 用；M5 可移除）
const grid = new THREE.GridHelper(400, 80, 0x2a6a9e, 0x1a3a5e);
grid.position.y = WORLD.seaY + 0.02;
scene.add(grid);

// 遠景島嶼（程序化錐體，M1 視覺參考；M5 細化）
const islandMat = new THREE.MeshStandardMaterial({ color: 0x3a5a3a, roughness: 1 });
for (let i = 0; i < 6; i++) {
  const r = 6 + Math.random() * 10;
  const h = 4 + Math.random() * 8;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), islandMat);
  cone.position.set((Math.random() - 0.5) * 160, WORLD.seaY + h / 2 - 0.5, 60 + Math.random() * 140);
  scene.add(cone);
}

// 鏡頭初始位置（玩家機在 (0,8,0)）
camera.position.set(0, 8 + CAMERA.offset.y, CAMERA.offset.z);
camera.lookAt(0, 8, CAMERA.lookAhead);

export function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);