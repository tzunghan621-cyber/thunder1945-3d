// ============================================================
//  collisions.js — 3D 球碰撞。
//  所有高速物體（機砲彈/飛彈/敵彈/敵方飛彈）一律 swept（線段 vs 球）：
//  用各物體自己記錄的「上一幀位置 prev」，不能用 pos - vel（dt 可到 3，
//  低幀率裝置上線段只涵蓋實際路徑 1/3 → tunneling）。
//  玩家 vs 敵機/島嶼/道具用端點（玩家慢）。只用 hitbox（pos + radius），不碰視覺模型。
// ============================================================
import { G } from './game.js';
import { GUN, LOCK, BOSS_ARMOR } from './config.js';
import { killBullet } from './bullets.js';
import { killRound } from './gun.js';
import { killEnemy } from './enemies.js';
import { spawnExplosion, spawnHitSpark } from './particles.js';
import { player, playerHitFeedback } from './player.js';
import { islands } from './environment.js';
import { consumeShield, tryPickup } from './powerups.js';
import { hitFlash, screenShake } from './ui.js';
import { emit } from './events.js';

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

/** 對敵機造成傷害（裝甲減傷 + 火花 + 擊落）。salvo = 飛彈所屬齊射（機砲 null）。
 *  src = 'gun' | 'missile'（回饋用：機砲命中要有自己的手感）。 */
function damageEnemy(e, dmg, salvo, src) {
  e.hitFlash = 7; // 受擊閃白 + 抖動（enemies.js / engineGlow.js）
  if (e.type === 'boss' && e.podsAlive > 0) {
    dmg *= BOSS_ARMOR.dmgMul;
    e.armorFlash = 8;
    spawnHitSpark(e.pos.x, e.pos.y + 1, e.pos.z - e.radius * 0.8, 0x66bbff); // 藍色火花 = 打在裝甲上
  }
  e.hp -= dmg;
  if (e.hp <= 0) {
    let mult = 1;
    if (salvo) { salvo.kills++; mult = Math.min(salvo.kills, LOCK.salvoMultCap); }
    killEnemy(e, mult, src);
  } else {
    emit('hit', { enemy: e, src });
    // 火花朝玩家方向噴（-z）：從機尾視角才看得到「打中了」
    if (src === 'gun') spawnHitSpark(e.pos.x, e.pos.y, e.pos.z - e.radius * 0.6, 0xfff0a0, 7, 1.1, -0.5);
    else spawnHitSpark(e.pos.x, e.pos.y, e.pos.z);
  }
}

/** 線段 p→q 打到的敵機。多個同時命中時偏好「非 boss 本體」（弱點/護衛在 boss 碰撞球內外重疊）。 */
function sweptHit(p, q, r) {
  let hit = null;
  for (let j = G.enemies.length - 1; j >= 0; j--) {
    const e = G.enemies[j];
    if (segHitsSphere(p.x, p.y, p.z, q.x, q.y, q.z, e.pos.x, e.pos.y, e.pos.z, r + e.radius)) {
      if (e.type !== 'boss') return e;
      hit = e;
    }
  }
  return hit;
}

/** 本幀玩家是否可被打中（受擊無敵 / 翻滾無敵）。 */
function playerVulnerable() { return G.pInvincible <= 0 && G.rollInv <= 0; }

/** 每幀碰撞檢測。 */
export function checkCollisions() {
  // ---- 機砲 vs 敵機 ----
  const rounds = G.gunRounds;
  for (let i = rounds.length - 1; i >= 0; i--) {
    const r = rounds[i];
    const e = sweptHit(r.prev, r.pos, r.radius);
    if (e) { killRound(i); damageEnemy(e, GUN.dmg[G.powerLevel], null, 'gun'); }
  }

  // ---- 鎖定飛彈 vs 敵機：有鎖定目標的飛彈只會打到自己的目標（鎖定 = 保證命中，
  //      不會被途中的 boss 裝甲球「吃掉」）；目標已死的飛彈直線飛、打到誰算誰 ----
  for (let i = G.bullets.length - 1; i >= 0; i--) {
    const b = G.bullets[i];
    const p = b.prev || b.pos;
    let e = null;
    if (b.target) {
      const t = b.target;
      if (segHitsSphere(p.x, p.y, p.z, b.pos.x, b.pos.y, b.pos.z, t.pos.x, t.pos.y, t.pos.z, b.radius + t.radius)) e = t;
    } else {
      e = sweptHit(p, b.pos, b.radius);
    }
    if (e) { killBullet(b); damageEnemy(e, LOCK.missileDmg, b.salvo, 'missile'); }
  }

  if (!playerVulnerable()) { pickups(); return; }

  // ---- 玩家 vs 敵機（弱點長在 boss 身上，不另算撞擊）----
  for (let j = G.enemies.length - 1; j >= 0; j--) {
    const e = G.enemies[j];
    if (e.type === 'pod') continue;
    const dx = player.pos.x - e.pos.x;
    const dy = player.pos.y - e.pos.y;
    const dz = player.pos.z - e.pos.z;
    const rr = player.hitboxRadius + e.radius;
    if (dx * dx + dy * dy + dz * dz < rr * rr) {
      playerHit(e.pos.x, e.pos.y);
      break;
    }
  }

  // ---- 敵彈 / 敵方導引飛彈 vs 玩家（swept）----
  for (const list of [G.enemyBullets, G.enemyMissiles]) {
    if (!playerVulnerable()) break;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      const rr = player.hitboxRadius + b.radius;
      if (segHitsSphere(b.prev.x, b.prev.y, b.prev.z, b.pos.x, b.pos.y, b.pos.z,
                        player.pos.x, player.pos.y, player.pos.z, rr)) {
        if (b.mesh) b.mesh.visible = false; // 敵方飛彈是 mesh；敵彈是發光點（無 mesh）
        list.splice(i, 1);
        playerHit(b.pos.x, b.pos.y);
        break;
      }
    }
  }

  // ---- 玩家 vs 島嶼 ----
  if (playerVulnerable()) {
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
  }
  pickups();
}

/** 玩家 vs 道具（拾取；無敵中也能撿）。 */
function pickups() {
  for (let i = G.powerups.length - 1; i >= 0; i--) {
    const p = G.powerups[i];
    const dx = player.pos.x - p.pos.x;
    const dy = player.pos.y - p.pos.y;
    const dz = player.pos.z - p.pos.z;
    const rr = player.hitboxRadius + p.radius;
    if (dx * dx + dy * dy + dz * dz < rr * rr) tryPickup(p);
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
  emit('playerHit');
  G.pInvincible = 90; // 1.5s 無敵
  if (G.lives > 0) { G.combo = 0; G.comboTimer = 0; } // 非致命受擊中斷 combo；致命（死）保留 combo 供接關
  spawnExplosion(player.pos.x, player.pos.y, player.pos.z, 0x66aaff);
  hitFlash('#ff5544');
  screenShake(6);
  playerHitFeedback(sx, sy); // 擊退 + 機身紅閃
  if (G.lives <= 0) {
    G.state = 'gameover';
  } else {
    G.powerLevel = Math.max(0, G.powerLevel - 1); // 被擊落掉一級火力（死亡要有代價）
  }
  return true;
}