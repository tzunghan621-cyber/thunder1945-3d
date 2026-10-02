// ============================================================
//  waves.js — 波次排程（6 關推進）。
//  讀 config.js 的 WAVE.levelN 腳本，逐波生成敵機。
//  每波 = 一組 { t, type, x?, y? } 事件（t 相對波次開始的幀）。
//  波完成 → 間歇 WAVE.gap → 下一波。
//  最後一波完成（boss 死）→ 呼叫 onLevelComplete（main.js 推進關卡/勝利）。
// ============================================================
import { WAVE } from './config.js';
import { spawnEnemy } from './enemies.js';
import { G } from './game.js';

export const TOTAL_LEVELS = 6;

// wave 狀態
let waves = [];
let waveIdx = 0;
let waveTime = 0;
let inGap = false;
let gapTimer = 0;
let currentLevel = 1;

// 關卡完成回呼（main.js 註冊）
let onLevelComplete = null;
export function setLevelCompleteCallback(fn) { onLevelComplete = fn; }

/** 重置到指定關。深拷貝腳本（避免 _fired 污染 config）。 */
export function resetWaves(level = 1) {
  currentLevel = level;
  G.level = level;
  waves = (WAVE['level' + level] || WAVE.level1).map(w => w.map(ev => ({ ...ev })));
  waveIdx = 0;
  waveTime = 0;
  inGap = true;
  gapTimer = 60;
}

/** 當前關卡（1-6）。 */
export function getLevel() { return currentLevel; }

/** 當前波次（1 起算，供 HUD）。 */
export function getWave() {
  return waveIdx + 1;
}

/** 當前關總波數（供 HUD）。 */
export function getWaveTotal() {
  return waves.length;
}

/** 每幀驅動。dt 為幀單位。 */
export function updateWaves(dt) {
  if (!waves || waves.length === 0) return;

  if (inGap) {
    gapTimer -= dt;
    if (gapTimer <= 0) {
      inGap = false;
      waveTime = 0;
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
    if (waveIdx === waves.length - 1) {
      // 最後一波完成 → 關卡完成
      if (onLevelComplete) onLevelComplete(currentLevel);
      return;
    }
    waveIdx++;
    inGap = true;
    gapTimer = WAVE.gap;
  }
}