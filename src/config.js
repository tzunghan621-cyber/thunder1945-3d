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
  // 射擊（M2.6 飛彈式：手動發射 + 冷卻）
  bulletSpeed: 11,     // 飛彈速度（比子彈慢，飛彈感）
  bulletLifetime: 90,  // 飛彈生命（幀）
  missileCooldown: 30, // 發射冷卻（幀，0.5s）
};

// 導引射擊（M2 現代戰機化）：發射時鎖前方圓錐內最近敵機，子彈帶轉向率彎過去。
export const HOMING = {
  turnRate: 0.65,      // 導引轉向率（每幀 lerp 係數；0.45 在 50 單位內近距離仍差一點橫距，0.65 穩命中）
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
  scrollSpeed: 1.2, // 世界朝 -z 推進速度（world units / frame）
  fog: { color: 0x0a1428, near: 30, far: 220 },
};

// 子彈（M2）。
export const BULLET = {
  radius: 0.25,        // 碰撞球半徑
  length: 1.0,         // 視覺模型長度（沿 z）
  maxCount: 64,        // 子彈池上限
};

// 敵機（M2 先 1 種 strafe；M3a 擴 3 種）。
export const ENEMIES = {
  strafe: {
    hp: 2,
    score: 100,
    speed: 0.5,          // 朝 -z 推進速度（world units / frame；0.9 太快，0.5 讓玩家有反應時間）
    hitboxRadius: 1.0,
    spawnZ: 140,         // 進場 z（玩家前方遠處）
    despawnZ: -40,       // 過頭後 despawn
    xRange: 16,          // 生成 x 範圍 ±
    spawnInterval: 110,  // 生成間隔（幀）
  },
};

// 高紀錄 / 存檔 key。
export const STORAGE_KEY = 'thunder1945_3d_highscore';
export const SAVE_KEY = 'thunder1945_3d_save';