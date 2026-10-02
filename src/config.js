// ============================================================
//  config.js — 所有可調參數（3D 版）。
//  座標慣例：x=左右, y=上下, z=前後（+z = 玩家機前方 / 前進方向）。
//  世界捲動：玩家機 z 固定於 0，世界/敵機/海面朝 -z 推進。
// ============================================================

// 玩家機（3D）。speed 單位：world units / frame（60fps 幀單位，dt=1 為 1 幀）。
export const PLAYER = {
  speed: 1.4,          // 移動速度（world units / frame；2.2 太靈敏，1.4 約 0.6s 橫穿全場）
  bounds: { xMin: -24, xMax: 24, yMin: 0.5, yMax: 16 }, // x/y 活動邊界框
  z: 0,                // 玩家機 z 固定（世界捲動模型：世界朝玩家推進）
  hitboxRadius: 0.6,   // 碰撞球半徑（小於視覺模型，貼 2D 公平感）
  // 射擊（飛彈式：手動發射 + 冷卻）
  bulletSpeed: 11,     // 飛彈速度（比子彈慢，飛彈感）
  bulletLifetime: 90,  // 飛彈生命（幀）
  missileCooldown: 30, // 發射冷卻（幀，0.5s）
};

// 導引射擊：發射時鎖前方圓錐內最近敵機，子彈帶轉向率彎過去。
export const HOMING = {
  turnRate: 0.65,      // 導引轉向率（每幀 lerp 係數，越大越急）
  lockConeCos: 0.707,  // 鎖定圓錐 ±45°（cos45°；dot(forward, dir) 需大於此值）
  lockRange: 120,      // 最大鎖定距離
};

// 鏡頭（chase cam：機後向前視角）。
export const CAMERA = {
  fov: 70,
  near: 0.1,
  far: 500,
  offset: { x: 0, y: 6.5, z: -16 }, // 相對玩家機的鏡頭偏移（機尾後上方；-z = 機尾側）
  lookAhead: 6,                    // 鏡頭看向玩家機前方（+z）多遠
  lerp: 0.4,                       // 跟隨阻尼（0-1，越大越緊；0.4 時全速落後≈3.3 單位，機體不出畫面）
};

// 世界 / 環境（M5 細化）。
export const WORLD = {
  seaY: 0,        // 海面高度
  fog: { color: 0x0a1428, near: 30, far: 220 },
};

// 子彈。
export const BULLET = {
  radius: 0.25,        // 碰撞球半徑
  visualLength: 1.0,   // 視覺模型長度（沿 z）
  maxCount: 64,        // 子彈池上限
};

// 敵機（3 種：strafe 直線、diver 衝鋒、weaver 蛇行；後續擴 boss）。
export const ENEMIES = {
  strafe: {
    hp: 2,
    score: 100,
    speed: 0.5,          // 朝 -z 推進速度（world units / frame）
    hitboxRadius: 1.0,
    spawnZ: 140,
    despawnZ: -40,
    xRange: 16,
  },
  diver: {
    hp: 2,
    score: 200,
    speed: 1.8,          // 衝鋒速度（直線飛，快但有預警可閃）
    hitboxRadius: 0.9,
    spawnZ: 140,
    despawnZ: -40,
    xRange: 16,
  },
  weaver: {
    hp: 2,
    score: 150,
    speed: 0.7,          // 推進速度
    hitboxRadius: 1.0,
    spawnZ: 140,
    despawnZ: -40,
    xRange: 10,          // 生成 x 範圍 ±
    weaveAmp: 10,        // 蛇行振幅（x 方向）
    weaveFreq: 0.05,     // 蛇頻率（每幀相位增量）
  },
};

// 波次（M3a：第一關 wave 腳本）。每波 = 一組敵機生成事件。
// 事件：{ t: 相對波次開始的幀, type: 敵機型, x: 生成 x（可選，預設隨機）, y: 生成 y（可選） }
// 波間歇：WAVE.gap（幀）。
export const WAVE = {
  gap: 120, // 波間歇（幀，2s）
  level1: [
    // 波 1：strafe 暖身
    [
      { t: 0, type: 'strafe' },
      { t: 30, type: 'strafe' },
      { t: 60, type: 'strafe' },
    ],
    // 波 2：strafe + weaver
    [
      { t: 0, type: 'strafe' },
      { t: 0, type: 'weaver' },
      { t: 40, type: 'strafe' },
      { t: 40, type: 'weaver' },
    ],
    // 波 3：diver 衝鋒
    [
      { t: 0, type: 'diver' },
      { t: 50, type: 'diver' },
      { t: 100, type: 'strafe' },
    ],
    // 波 4：混成
    [
      { t: 0, type: 'strafe' },
      { t: 20, type: 'weaver' },
      { t: 40, type: 'diver' },
      { t: 60, type: 'strafe' },
      { t: 80, type: 'weaver' },
    ],
  ],
};

// 高紀錄 / 存檔 key。
export const STORAGE_KEY = 'thunder1945_3d_highscore';