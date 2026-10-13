// ============================================================
//  enemyBullets.js — 敵機子彈（object pool）。
//  獨立於 enemies.js / bosses.js：任何敵方單位（gunship/turret/boss）
//  都 import fireSingle 發射，共用同一池。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { ENEMY_BULLET } from './config.js';
import { scene } from './three-setup.js';

const ebPool = [];
const ebGeo = new THREE.SphereGeometry(ENEMY_BULLET.radius * 2, 8, 8);
const ebMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });
for (let i = 0; i < ENEMY_BULLET.maxCount; i++) {
  const m = new THREE.Mesh(ebGeo, ebMat);
  m.visible = false;
  scene.add(m);
  ebPool.push(m);
}
let ebCursor = 0;

/** 發一發朝指定方向的敵機子彈（方向為單位向量）。 */
export function fireSingle(x, y, z, dirX, dirY, dirZ, speed) {
  let mesh = null;
  for (let i = 0; i < ebPool.length; i++) {
    const idx = (ebCursor + i) % ebPool.length;
    if (!ebPool[idx].visible) { mesh = ebPool[idx]; ebCursor = (idx + 1) % ebPool.length; break; }
  }
  if (!mesh) return;
  const b = {
    mesh,
    pos: new THREE.Vector3(x, y, z),
    prev: new THREE.Vector3(x, y, z), // 上一幀位置（swept 碰撞；不能用 pos-vel，低幀率 dt 可到 3）
    vel: new THREE.Vector3(dirX, dirY, dirZ).multiplyScalar(speed ? speed : ENEMY_BULLET.speed),
    life: ENEMY_BULLET.lifetime,
    radius: ENEMY_BULLET.radius,
  };
  mesh.visible = true;
  mesh.position.copy(b.pos);
  G.enemyBullets.push(b);
}

// ---- 扇形彈（M10 修正）----
// 舊寫法在 x-y 平面旋轉「朝玩家」的單位向量：敵機在正前方時該向量 ≈ (0,0,-1)，
// x/y 分量 ≈ 0，旋轉後幾乎不變 → 扇形彈疊成一發。改成以瞄準方向建立正交基底，
// 在「瞄準方向 + 水平右向量」平面內展開。
const _aim = new THREE.Vector3();
const _right = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0);
/** 從 (x,y,z) 朝 (tx,ty,tz) 發 n 發水平扇形彈，相鄰夾角 angle（rad）。n=1 即單發瞄準。 */
export function fireFan(x, y, z, tx, ty, tz, n, angle, speed) {
  _aim.set(tx - x, ty - y, tz - z);
  if (_aim.lengthSq() < 1e-6) _aim.set(0, 0, -1);
  _aim.normalize();
  _right.crossVectors(_aim, _UP);
  if (_right.lengthSq() < 1e-6) _right.set(1, 0, 0); // 正上/正下方瞄準的退化情況
  _right.normalize();
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * angle;
    const c = Math.cos(a), s = Math.sin(a);
    fireSingle(x, y, z,
      _aim.x * c + _right.x * s,
      _aim.y * c + _right.y * s,
      _aim.z * c + _right.z * s, speed);
  }
}

/** 更新敵機子彈。dt 為幀單位。 */
export function updateEnemyBullets(dt) {
  for (let i = G.enemyBullets.length - 1; i >= 0; i--) {
    const b = G.enemyBullets[i];
    b.prev.copy(b.pos);
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0 || b.pos.z < -20) {
      b.mesh.visible = false;
      G.enemyBullets.splice(i, 1);
      continue;
    }
    b.mesh.position.copy(b.pos);
  }
}

/** 清空敵機子彈。 */
export function resetEnemyBullets() {
  for (const b of G.enemyBullets) b.mesh.visible = false;
  G.enemyBullets.length = 0;
}