// ============================================================
//  three-setup.js — renderer / scene / camera / 燈光 / 畫質自動調整。
//  鏡頭為獨立一層（chase cam），遊戲邏輯全走世界座標。
//  海面/天空/雲/場景道具在 environment.js（各關切換）。
// ============================================================
import * as THREE from 'three';
import { CAMERA, WORLD } from './config.js';

// ---- 畫質：裝置像素比上限（M11）----
// 手機（粗指標）預設 1.5、桌機 2；之後依實際幀時間自動升降（adaptQuality）。
// 高 DPI 手機用原生 3x 渲染 = 9 倍像素，是低階機掉幀的頭號原因。
const COARSE = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const DPR_MAX = Math.min(window.devicePixelRatio || 1, COARSE ? 1.5 : 2);
const DPR_MIN = 0.75;
let dpr = DPR_MAX;

export const renderer = new THREE.WebGLRenderer({
  canvas: document.getElementById('game'),
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
// 電影感色調映射：亮部（爆炸/噴焰/太陽反光）不會死白、暗部保留層次
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(WORLD.fog.color);
scene.fog = new THREE.Fog(WORLD.fog.color, WORLD.fog.near, WORLD.fog.far);

export const camera = new THREE.PerspectiveCamera(
  CAMERA.fov, window.innerWidth / window.innerHeight, CAMERA.near, CAMERA.far
);

// ---- 燈光（各關色調由 environment.js 設定）----
// 半球光：天空色從上、海面反射色從下 → 機身上下有冷暖差，比單一環境光立體
export const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x24384a, 1.1);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xfff2d0, 2.2);
sun.position.set(0, 90, -70); // 主光在鏡頭後上方（environment.js 依關卡調色/角度）
scene.add(sun);
// 輪廓光：沿畫面上太陽的方向（前方）打，勾出機身邊緣
export const rim = new THREE.DirectionalLight(0x9fb8ff, 0.7);
rim.position.set(20, 30, -60);
scene.add(rim);

// 鏡頭初始位置（玩家機在 (0,8,0)）
camera.position.set(0, 8 + CAMERA.offset.y, CAMERA.offset.z);
camera.lookAt(0, 8, CAMERA.lookAhead);

const _resizeCbs = [];
/** 尺寸/像素比變動時要重算的東西（例如發光點像素大小）。 */
export function onRenderSizeChange(fn) { _resizeCbs.push(fn); }

export function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  for (const fn of _resizeCbs) fn();
}
window.addEventListener('resize', onResize);

// ---- 自動畫質（M11）----
// 每幀餵實際幀時間（ms）。連續 ~1.5s 平均 > 22ms（<45fps）→ 降 0.25 像素比；
// 連續 ~5s 平均 < 13ms（>75fps 有餘裕）→ 升回去。遊戲邏輯有 dt 正規化，掉幀只是不順，
// 這裡是讓低階機「順」比「銳利」優先。
let _acc = 0, _n = 0, _cool = 0;
export function adaptQuality(frameMs) {
  if (frameMs <= 0 || frameMs > 250) return; // 切分頁回來的大跳幀不算
  _acc += frameMs; _n++;
  if (_cool > 0) { _cool--; return; }
  if (_n >= 90) {
    const avg = _acc / _n;
    if (avg > 22 && dpr > DPR_MIN) { setDpr(Math.max(DPR_MIN, dpr - 0.25)); }
    else if (avg < 13 && dpr < DPR_MAX && _n >= 300) { setDpr(Math.min(DPR_MAX, dpr + 0.25)); }
    else if (_n < 300) return; // 升級要更長的觀察窗
    _acc = 0; _n = 0;
  }
}
function setDpr(v) {
  dpr = v;
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  for (const fn of _resizeCbs) fn();
  _acc = 0; _n = 0; _cool = 60; // 換解析度後冷卻 1s 再量
}
export function getDpr() { return dpr; }
