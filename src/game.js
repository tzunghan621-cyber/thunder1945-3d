// ============================================================
//  game.js — 3D 版共享遊戲狀態（G）。
//  座標慣例：x=左右, y=上下, z=前後（+z = 玩家機前方）。
//  世界捲動：玩家機 z 固定於 0，世界/敵機/海面朝 -z 推進。
// ============================================================
import { PLAYER, STORAGE_KEY } from './config.js';

// ---- 共用數學/storage helper（沿用前作 utils.js 慣例）----
export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
export function safeGetStorage(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } }
export function safeSetStorage(k, v) { try { localStorage.setItem(k, v); } catch {} }

// ---- 共享遊戲狀態（單一事實來源）----
export const G = {
  state: 'menu', // menu, playing, paused（M1 最小集；完整狀態機見 state.js，後續里程碑）
  testMode: false,
  score: 0,
  highScore: parseInt(safeGetStorage(STORAGE_KEY, '0'), 10) || 0,
  lives: 3,
  level: 1,
  time: 0,        // 已流逝幀（60fps 幀單位，驅動動畫）
  lastTime: 0,
  dt: 1,          // 正規化 dt（幀單位，60fps 時 = 1）
  paused: false,

  // 玩家
  px: 0, py: 8, pz: PLAYER.z,   // 世界座標（pz 固定 0）
  pSpeed: PLAYER.speed,
  pPowerLevel: 0,
  pShootTimer: 0,
  pInvincible: 0,
  pShieldTimer: 0,
  pSpreadTimer: 0,
  pBombCount: 3,

  // 集合（M2+ 填充）
  bullets: [],
  enemies: [],
  enemyBullets: [],
  particles: [],
  powerups: [],

  // 輸入
  keys: {},
  joy: { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0 },
  fireQueued: false, // 本幀發射請求（空白鍵/觸右半屏），main.js 讀完清
  touchShooting: false,
};