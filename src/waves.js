// ============================================================
//  waves.js — 波次排程（M3a）。
//  讀 config.js 的 WAVE.level1 腳本，逐波生成敵機。
//  每波 = 一組 { t, type, x?, y? } 事件（t 相對波次開始的幀）。
//  波完成（所有事件發完）→ 間歇 WAVE.gap → 下一波。
//  一關波次跑完 → 回波 0 循環（M3a 先跑通，M6 再分關）。
// ============================================================
import { WAVE } from './config.js';
import { spawnEnemy } from './enemies.js';
import { G } from './game.js';

// wave 狀態
let waves = [];      // 當前關的波次腳本
let waveIdx = 0;     // 當前波索引
let waveTime = 0;    // 波內已流逝幀
let inGap = false;   // 是否在波間歇
let gapTimer = 0;    // 間歇倒數

/** 重置（重開遊戲時）。深拷貝腳本（避免 _fired 污染 config）。 */
export function resetWaves() {
  waves = WAVE.level1.map(w => w.map(ev => ({ ...ev })));
  waveIdx = 0;
  waveTime = 0;
  inGap = true;      // 開場先間歇一下
  gapTimer = 60;     // 1s 後第一波
}

/** 當前波次（1 起算，供 HUD）。 */
export function getWave() {
  return waveIdx + 1;
}

/** 每幀驅動。dt 為幀單位。 */
export function updateWaves(dt) {
  if (!waves || waves.length === 0) return;

  if (inGap) {
    gapTimer -= dt;
    if (gapTimer <= 0) {
      inGap = false;
      waveTime = 0;
      // 標記本波所有事件未發
      for (const ev of waves[waveIdx]) ev._fired = false;
    }
    return;
  }

  const wave = waves[waveIdx];
  waveTime += dt;
  for (const ev of wave) {
    if (!ev._fired && waveTime >= ev.t) {
      ev._fired = true;
      spawnEnemy(ev.type, { x: ev.x, y: ev.y });
    }
  }

  // 波完成：所有事件發完（boss 存活時不推進，等 boss 死）
  const bossAlive = G.enemies.some(e => e.type === 'boss');
  if (wave.every(ev => ev._fired) && !bossAlive) {
    waveIdx = (waveIdx + 1) % waves.length; // 循環
    inGap = true;
    gapTimer = WAVE.gap;
  }
}