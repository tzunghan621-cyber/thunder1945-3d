// ============================================================
//  collisions.js — 3D 球碰撞（sphere-sphere）。
//  只用 hitbox（pos + radius），不碰視覺模型。
//  兩類：子彈 vs 敵機、玩家 vs 敵機。
// ============================================================
import { G } from './game.js';
import { killBullet } from './bullets.js';
import { killEnemy } from './enemies.js';
import { spawnExplosion } from './particles.js';
import { player } from './player.js';

/** 每幀碰撞檢測。 */
export function checkCollisions() {
  // ---- 子彈 vs 敵機 ----
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    for (let j = G.enemies.length - 1; j >= 0; j--) {
      const e = G.enemies[j];
      const dx = b.pos.x - e.pos.x;
      const dy = b.pos.y - e.pos.y;
      const dz = b.pos.z - e.pos.z;
      const rr = b.radius + e.radius;
      if (dx * dx + dy * dy + dz * dz < rr * rr) {
        killBullet(b);
        e.hp -= 1;
        if (e.hp <= 0) {
          spawnExplosion(e.pos.x, e.pos.y, e.pos.z, 0xff8844);
          killEnemy(e);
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
      playerHit();
      break;
    }
  }
}

/** 玩家被擊中：扣命 + 無敵期 + 爆炸。回傳 true（命扣完）。 */
function playerHit() {
  G.lives -= 1;
  G.pInvincible = 90; // 1.5s 無敵
  spawnExplosion(player.pos.x, player.pos.y, player.pos.z, 0x66aaff);
  if (G.lives <= 0) {
    G.state = 'gameover';
  }
  return true;
}