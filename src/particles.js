// ============================================================
//  particles.js — 爆炸粒子（3D）。
//  簡單小球噴射 + 重力 + 淡出；object pool。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { scene } from './three-setup.js';

const MAX = 128;
const pool = [];
const pGeo = new THREE.SphereGeometry(0.25, 6, 6);
const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

for (let i = 0; i < MAX; i++) {
  const m = new THREE.Mesh(pGeo, pMat.clone());
  m.visible = false;
  scene.add(m);
  pool.push({ mesh: m, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, maxLife: 0 });
}
let cursor = 0;

/** 生成一團爆炸粒子。 */
export function spawnExplosion(x, y, z, color) {
  for (let n = 0; n < 12; n++) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX;
    p.pos.set(x, y, z);
    const a = Math.random() * Math.PI * 2;
    const sp = 0.3 + Math.random() * 0.8;
    p.vel.set(Math.cos(a) * sp, Math.sin(a) * sp, (Math.random() - 0.5) * sp);
    p.life = p.maxLife = 20 + Math.random() * 15;
    p.mesh.position.copy(p.pos);
    p.mesh.material.color.setHex(color);
    p.mesh.visible = true;
  }
}

/** 更新粒子。dt 為幀單位。 */
export function updateParticles(dt) {
  for (const p of pool) {
    if (!p.mesh.visible) continue;
    p.life -= dt;
    if (p.life <= 0) { p.mesh.visible = false; continue; }
    p.pos.addScaledVector(p.vel, dt);
    p.vel.y -= 0.01 * dt; // 輕微重力
    p.mesh.position.copy(p.pos);
    p.mesh.material.opacity = p.life / p.maxLife;
    p.mesh.material.transparent = true;
  }
}

/** 重置。 */
export function resetParticles() {
  for (const p of pool) p.mesh.visible = false;
}