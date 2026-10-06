// ============================================================
//  collisions.js — 3D 球碰撞。
//  子彈 vs 敵機用 swept（線段 vs 球）：飛彈 11 單位/幀、碰撞帶
//  只有 ~2.5 單位，端點判定會跳過（tunneling）→ 用「上一幀→這一幀」
//  線段判穿。玩家 vs 敵機用端點（玩家慢，不會 tunneling）。
//  只用 hitbox（pos + radius），不碰視覺模型。
// ============================================================
import { G } from './game.js';
import { BULLET_DMG } from './config.js';
import { killBullet } from './bullets.js';
import { killEnemy } from './enemies.js';
import { spawnExplosion, spawnHitSpark } from './particles.js';
import { player, playerHitFeedback } from './player.js';
import { islands } from './three-setup.js';
import { consumeShield, tryPickup } from './powerups.js';
import { hitFlash, screenShake } from './ui.js';

/** 線段（a→b）是否穿過以 c 為中心、半徑 r 的球。 */
function segHitsSphere(ax, ay, az, bx, by, bz, cx, cy, cz, r) {
  // 線段向量
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const abLen2 = abx * abx + aby * aby + abz * abz;
  if (abLen2 < 1e-8) {
    // 幾乎靜止：退回端點判定
    const dx = bx - cx, dy = by - cy, dz = bz - cz;
    return dx * dx + dy * dy + dz * dz < r * r;
  }
  // 線段上最接近球心的參數 t（clamp 0-1）
  let t = (acx * abx + acy * aby + acz * abz) / abLen2;
  t = Math.max(0, Math.min(1, t));
  const px = ax + abx * t, py = ay + aby * t, pz = az + abz * t;
  const dx = px - cx, dy = py - cy, dz = pz - cz;
  return dx * dx + dy * dy + dz * dz < r * r;
}

/** 每幀碰撞檢測。 */
export function checkCollisions() {
  // ---- 子彈 vs 敵機（swept：防高速跳過）----
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    const p = b.prev || b.pos; // 上一幀位置（首幀 = 當前）
    for (let j = G.enemies.length - 1; j >= 0; j--) {
      const e = G.enemies[j];
      const rr = b.radius + e.radius;
      if (segHitsSphere(p.x, p.y, p.z, b.pos.x, b.pos.y, b.pos.z,
                        e.pos.x, e.pos.y, e.pos.z, rr)) {
        killBullet(b);
        // 遠距離衰減：命中時距離越遠傷害越低（鼓勵逼近；近距 2 / 遠距 1）
        const hd = Math.hypot(e.pos.x - G.px, e.pos.y - G.py, e.pos.z - G.pz);
        const mult = Math.max(
          1 - (Math.min(hd, BULLET_DMG.falloffDist) / BULLET_DMG.falloffDist) * BULLET_DMG.falloffMax,
          BULLET_DMG.minMult
        );
        e.hp -= BULLET_DMG.base * mult;
        G.hitCount++; // 命中計數（打擊回饋）
        if (e.hp <= 0) {
          spawnExplosion(e.pos.x, e.pos.y, e.pos.z, 0xff8844);
          killEnemy(e);
        } else {
          spawnHitSpark(e.pos.x, e.pos.y, e.pos.z); // 命中火花（未擊落）
        }
        break; // 這枚子彈已消耗
      }
    }
  }

  // ---- 玩家 vs 敵機（無敵期跳過）----
  if (G.pInvincible > 0) return;
  for (let j = G.enemies.length - 1; j >= 0; j--) {
    const e = G.enemies[j];
    const dx = player.pos.x - e.pos.x;
    const dy = player.pos.y - e.pos.y;
    const dz = player.pos.z - e.pos.z;
    const rr = player.hitboxRadius + e.radius;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      playerHit(e.pos.x, e.pos.y);
      break;
    }
  }

  // ---- 敵機子彈 vs 玩家（swept：boss 子彈 4~6 單位/幀、碰撞帶 ~0.9，端點判定會跳過）----
  if (G.pInvincible > 0) return;
  for (let i = G.enemyBullets.length - 1; i >= 0; i--) {
    const b = G.enemyBullets[i];
    const px = b.pos.x - b.vel.x, py = b.pos.y - b.vel.y, pz = b.pos.z - b.vel.z; // 上一幀
    const rr = player.hitboxRadius + b.radius;
    if (segHitsSphere(px, py, pz, b.pos.x, b.pos.y, b.pos.z,
                      player.pos.x, player.pos.y, player.pos.z, rr)) {
      b.mesh.visible = false;
      G.enemyBullets.splice(i, 1);
      playerHit(b.pos.x, b.pos.y);
      break;
    }
  }

  // ---- 敵方導引飛彈 vs 玩家（swept：飛彈會轉向、防跳過）----
  if (G.pInvincible > 0) return;
  for (let i = G.enemyMissiles.length - 1; i >= 0; i--) {
    const b = G.enemyMissiles[i];
    const px = b.pos.x - b.vel.x, py = b.pos.y - b.vel.y, pz = b.pos.z - b.vel.z; // 上一幀
    const rr = player.hitboxRadius + b.radius;
    if (segHitsSphere(px, py, pz, b.pos.x, b.pos.y, b.pos.z,
                      player.pos.x, player.pos.y, player.pos.z, rr)) {
      b.mesh.visible = false;
      G.enemyMissiles.splice(i, 1);
      playerHit(b.pos.x, b.pos.y);
      break;
    }
  }

  // ---- 玩家 vs 島嶼（無敵期跳過）----
  if (G.pInvincible > 0) return;
  for (const isl of islands) {
    const dx = player.pos.x - isl.position.x;
    const dy = player.pos.y - isl.position.y;
    const dz = player.pos.z - isl.position.z;
    const rr = player.hitboxRadius + isl.userData.hitR;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      playerHit(isl.position.x, isl.position.y, false); // 島撞擊不消耗護盾
      break;
    }
  }

  // ---- 玩家 vs 道具（拾取）----
  for (let i = G.powerups.length - 1; i >= 0; i--) {
    const p = G.powerups[i];
    const dx = player.pos.x - p.pos.x;
    const dy = player.pos.y - p.pos.y;
    const dz = player.pos.z - p.pos.z;
    const rr = player.hitboxRadius + p.radius;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      tryPickup(p);
    }
  }
}

/** 玩家被擊中：扣命 + 無敵期 + 爆炸 + combo 歸零 + 擊退/紅閃。回傳 true（命扣完）。
 *  shielded=false 時不消耗護盾（島撞擊）。sx/sy = 擊點（擊退方向）。 */
function playerHit(sx, sy, shielded = true) {
  // 護盾擋擊（不扣命、不中斷 combo）
  if (shielded && consumeShield()) {
    spawnExplosion(player.pos.x, player.pos.y, player.pos.z, 0x44aaff);
    hitFlash('#44aaff');
    screenShake(3);
    playerHitFeedback(sx, sy);
    G.pInvincible = 45; // 短無敵防連撞
    return false;
  }
  G.lives -= 1;
  G.pInvincible = 90; // 1.5s 無敵
  if (G.lives > 0) { G.combo = 0; G.comboTimer = 0; } // 非致命受擊中斷 combo；致命（死）保留 combo 供接關
  spawnExplosion(player.pos.x, player.pos.y, player.pos.z, 0x66aaff);
  hitFlash('#ff5544');
  screenShake(6);
  playerHitFeedback(sx, sy); // 擊退 + 機身紅閃
  if (G.lives <= 0) {
    G.state = 'gameover';
  }
  return true;
}