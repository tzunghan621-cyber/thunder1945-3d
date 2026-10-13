// ============================================================
//  shadows.js — 海面投影影子（M10 景深提示）。
//  chase cam 從機尾看出去，前方物體的「遠近」跟「高低」很難分：
//  影子在海面上的位置直接告訴玩家敵機的 x/z，跟自己影子對比就知道會不會撞上。
//  正朝玩家衝來、預計會擦撞的（diver/kamikaze/敵方飛彈）影子變紅 = 威脅預警。
//  單一 InstancedMesh（1 次 draw call），不用 shadow map（手機 GPU 友善）。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { scene } from './three-setup.js';
import { ENEMIES } from './config.js';

const MAX = 128;
// 各關影子高度：L1 外海 / L2 大浪 / L3 港灣 / L4 運河 / L5 甲板 / L6 格網
const SHADOW_Y = [0.8, 1.8, 0.45, 0.25, 0.08, 0.08];
// 柔邊圓形貼圖（canvas 產生，無外部資源）
const tex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const geo = new THREE.PlaneGeometry(1, 1);
geo.rotateX(-Math.PI / 2); // 平躺在海面
const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
const mesh = new THREE.InstancedMesh(geo, mat, MAX);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.frustumCulled = false;
mesh.count = 0;
scene.add(mesh);

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const DARK = new THREE.Color(0x000814);
const WARN = new THREE.Color(0xff2a10);
const SELF = new THREE.Color(0x0a3a55);

/** 預測物體（pos, 每幀速度 vx/vy/vz）飛到玩家 z 時，跟玩家的 x/y 距離。 */
function missDistance(px, py, pz, vx, vy, vz) {
  if (vz >= -0.05) return Infinity; // 不是朝玩家飛
  const t = (G.pz - pz) / vz;
  if (t < 0 || t > 90) return Infinity; // 已飛過 / 還很遠（1.5s 外不警告）
  return Math.hypot(px + vx * t - G.px, py + vy * t - G.py);
}

let n = 0;
function put(x, y, z, r, color) {
  if (n >= MAX) return;
  const seaY = SHADOW_Y[G.level - 1] ?? 0.8; // 略高於浪頭（風暴大浪最高），平地貼地
  const k = Math.max(0.25, 1 - y / 30); // 越高影子越小
  _p.set(x, seaY, z);
  _s.set(r * 2.4 * k, 1, r * 2.4 * k);
  _m.compose(_p, _q, _s);
  mesh.setMatrixAt(n, _m);
  mesh.setColorAt(n, color);
  n++;
}

/** 每幀重建影子（玩家 + 敵機 + 敵方飛彈）。 */
export function updateShadows() {
  n = 0;
  if (G.state !== 'playing' && G.state !== 'levelclear') { mesh.count = 0; return; }
  put(G.px, G.py, G.pz, 1.4, SELF);
  for (const e of G.enemies) {
    if (e.type === 'pod') continue;
    let c = DARK;
    if (e.dir) {
      const sp = ENEMIES[e.type].speed;
      if (missDistance(e.pos.x, e.pos.y, e.pos.z, e.dir.x * sp, e.dir.y * sp, e.dir.z * sp) < 3) c = WARN;
    }
    put(e.pos.x, e.pos.y, e.pos.z, Math.min(e.radius, 6), c);
  }
  for (const b of G.enemyMissiles) {
    put(b.pos.x, b.pos.y, b.pos.z, 0.8, missDistance(b.pos.x, b.pos.y, b.pos.z, b.vel.x, b.vel.y, b.vel.z) < 3 ? WARN : DARK);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
