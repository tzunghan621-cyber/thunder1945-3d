// ============================================================
//  enemyBullets.js — 敵機子彈（資料陣列 G.enemyBullets + 發光點渲染）。
//  任何敵方單位（gunship/turret/boss/弱點）都用這裡發射：
//    fireSingle(位置, 單位方向, 速度)            — 單發
//    fireFan(位置, 目標位置, 發數, 夾角, 速度)    — 朝目標的水平扇形（n=1 即瞄準單發）
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { ENEMY_BULLET } from './config.js';
import { createGlowLayer } from './fx.js';

// M11：敵彈改成發光點（GPU Points），全部子彈 1 次 draw call（原本每顆一個 Mesh）。
// 外圈紅暈 + 白熱核心，比實心紅球更好辨識，也不會擋住後面的東西。
const glow = createGlowLayer(ENEMY_BULLET.maxCount * 2);

/** 發一發朝指定方向的敵機子彈（方向為單位向量）。 */
export function fireSingle(x, y, z, dirX, dirY, dirZ, speed) {
  if (G.enemyBullets.length >= ENEMY_BULLET.maxCount) return;
  G.enemyBullets.push({
    pos: new THREE.Vector3(x, y, z),
    prev: new THREE.Vector3(x, y, z), // 上一幀位置（swept 碰撞；不能用 pos-vel，低幀率 dt 可到 3）
    vel: new THREE.Vector3(dirX, dirY, dirZ).multiplyScalar(speed ? speed : ENEMY_BULLET.speed),
    life: ENEMY_BULLET.lifetime,
    radius: ENEMY_BULLET.radius,
  });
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

/** 更新敵機子彈 + 重建發光點。dt 為幀單位。 */
export function updateEnemyBullets(dt) {
  glow.begin();
  for (let i = G.enemyBullets.length - 1; i >= 0; i--) {
    const b = G.enemyBullets[i];
    b.prev.copy(b.pos);
    b.pos.addScaledVector(b.vel, dt);
    b.life -= dt;
    if (b.life <= 0 || b.pos.z < -20) { G.enemyBullets.splice(i, 1); continue; }
    glow.add(b.pos.x, b.pos.y, b.pos.z, 0xff2244, 2.6, 0.9); // 紅暈
    glow.add(b.pos.x, b.pos.y, b.pos.z, 0xffe0e8, 0.9, 1.0); // 白熱核心
  }
}

/** 清空敵機子彈。 */
export function resetEnemyBullets() {
  G.enemyBullets.length = 0;
  glow.begin();
}
