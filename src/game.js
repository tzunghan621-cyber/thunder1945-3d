// ============================================================
//  game.js — 3D 版共享遊戲狀態（G）。
//  座標慣例：x=左右, y=上下, z=前後（+z = 玩家機前方）。
//  世界捲動：玩家機 z 固定於 0，世界/敵機/海面朝 -z 推進。
// ============================================================
import { PLAYER, STORAGE_KEY, COMBO } from './config.js';

// ---- storage helper ----
export function safeGetStorage(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } }
export function safeSetStorage(k, v) { try { localStorage.setItem(k, v); } catch {} }

// combo 倍率：1 + floor(combo/5)，上限 COMBO.maxMult
export function comboMult() {
  return Math.min(1 + Math.floor(G.combo / 5), COMBO.maxMult);
}

// ---- 共享遊戲狀態（單一事實來源）----
export const G = {
  state: 'menu', // menu, playing, levelclear, victory, gameover, paused
  score: 0,
  highScore: parseInt(safeGetStorage(STORAGE_KEY, '0'), 10) || 0,
  combo: 0,        // 連續擊落數
  comboTimer: 0,   // combo 倒數（歸零前）
  killCount: 0,    // 累計擊落數（特效偵測增量用）
  hitCount: 0,     // 累計命中數（含未擊落；打擊回饋偵測增量用）
  enrageCount: 0,  // 累計 boss 狂暴觸發數（特效偵測增量用）
  lives: 3,
  level: 1,
  waveTag: 0,      // 目前波次標記（waves.js）
  time: 0,        // 已流逝幀（60fps 幀單位，驅動動畫）
  lastTime: 0,
  dt: 1,          // 正規化 dt（幀單位，60fps 時 = 1）
  paused: false,

  // 玩家
  px: 0, py: 8, pz: PLAYER.z,   // 世界座標（pz 固定 0）
  pInvincible: 0,   // 受擊後無敵期倒數（閃爍）
  rollT: 0,         // 翻滾剩餘幀（>0 = 翻滾中）
  rollInv: 0,       // 翻滾無敵剩餘幀
  rollCd: 0,        // 翻滾冷卻倒數
  rollCount: 0,     // 累計翻滾次數（統計 / 測試用）
  gunTimer: 0,      // 機砲射擊倒數
  lockReload: 0,    // 齊射重新裝填倒數

  // 集合（各模組填充）
  bullets: [],       // 導引飛彈（bullets.js）
  gunRounds: [],     // 機砲彈（gun.js）
  enemies: [],
  enemyBullets: [],
  enemyMissiles: [],

  // 輸入
  keys: {},
  joy: { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0 },
  lockHeld: false,   // 鎖定鍵按住中（放開 = 齊射）
  rollQueued: false, // 本幀有翻滾請求（input.js 設、player.js 消耗）
  locks: [],         // 目前鎖定清單（同一目標可重複出現 = 多鎖）
  continues: 0,      // 接關次數

  // 道具
  powerups: [],      // 道具集合（powerups.js 填充）
  powerLevel: 0,     // 火力等級（0-3）
  shield: false,     // 護盾（擋一次撞擊）
  rapidBuff: 0,      // 機砲射速 ×2 倒數（幀）
};