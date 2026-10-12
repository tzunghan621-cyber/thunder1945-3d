// ============================================================
//  config.js — 所有可調參數（3D 版）。
//  座標慣例：x=左右, y=上下, z=前後（+z = 玩家機前方 / 前進方向）。
//  世界捲動：玩家機 z 固定於 0，世界/敵機/海面朝 -z 推進。
// ============================================================

// 玩家機（3D）。speed 單位：world units / frame（60fps 幀單位，dt=1 為 1 幀）。
export const PLAYER = {
  speed: 1.1,          // 最大移動速度（world units / frame；飛機沉重感，比 1.4 慢）
  inertia: 0.12,       // 慣性（速度朝目標 lerp 係數，越大越靈敏；0.12 ≈ 0.3s 達到全速，飛機 banking 感）
  bounds: { xMin: -30, xMax: 30, yMin: 0.5, yMax: 18 }, // x/y 活動邊界框
  z: 0,                // 玩家機 z 固定（世界捲動模型：世界朝玩家推進）
  hitboxRadius: 0.6,   // 碰撞球半徑（小於視覺模型，貼 2D 公平感）
  // 射擊（飛彈式：手動發射 + 冷卻）
  bulletSpeed: 11,     // 飛彈速度（比子彈慢，飛彈感）
  bulletLifetime: 90,  // 飛彈生命（幀）
  missileCooldown: 24, // 發射冷卻（幀，0.4s；M9.13 由 0.5s 縮短）
  cooldownPerLevel: 4, // 火力升級每級冷卻減少（幀；≈ 0.067s）
};

// 導引射擊：發射時鎖前方圓錐內最近敵機，子彈帶轉向率彎過去。
export const HOMING = {
  turnRate: 0.78,      // 導引轉向率（每幀 lerp 係數，越大越跟手；0.78 鎖定感強）
  lockConeCos: 0.707,  // 鎖定圓錐 ±45°（cos45°；M9.13 收窄 55→45，瞄準更精準）
  lockRange: 140,      // 最大鎖定距離（拉遠配合敵機遠距生成）
};

// 鏡頭（chase cam：機後向前視角）。
export const CAMERA = {
  fov: 70,
  near: 0.1,
  far: 500,
  offset: { x: 0, y: 7.5, z: -20 }, // 相對玩家機的鏡頭偏移（機尾後上方；拉遠增深度感）
  lookAhead: 8,                    // 鏡頭看向玩家機前方（+z）多遠
  lerp: 0.4,                       // 跟隨阻尼（0-1，越大越緊）
};

// 世界 / 環境（M5 細化）。
export const WORLD = {
  seaY: 0,        // 海面高度
  scrollSpeed: 1.2, // 背景朝 -z 推進速度（world units / frame，提供前進感）
  fog: { color: 0x0a1428, near: 30, far: 220 },
};

// 子彈。
export const BULLET = {
  radius: 0.25,        // 碰撞球半徑
  visualLength: 1.0,   // 視覺模型長度（沿 z）
  maxCount: 64,        // 子彈池上限
};

// 飛彈傷害（傷害：單發 2（M9.12 強化），遠距離衰減——鼓勵逼近打。
// dmg = base × (1 - (dist/falloffDist) × falloffMax)，下限 minMult。
export const BULLET_DMG = {
  base: 2,            // 近距離單發傷害
  falloffDist: 140,   // 衰減距離（≈鎖定範圍；140 外全按 140 算）
  falloffMax: 0.5,    // 最遠衰減 50%
  minMult: 0.5,       // 傷害下限倍率
};

// 敵機（10 種：基礎 strafe/diver/weaver/sweeper/kamikaze + 近未來 drone/missile/gunship/turret + boss 大型）。
export const ENEMIES = {
  strafe: {
    hp: 3,
    score: 100,
    speed: 0.5,          // 朝 -z 推進速度（world units / frame）
    hitboxRadius: 1.0,
    spawnZ: 180,
    spawnZSpread: 50,    // 生成深度隨機範圍（±，打破固定距離感）
    despawnZ: -40,
    xRange: 16,
  },
  diver: {
    hp: 3,
    score: 200,
    speed: 1.8,          // 衝鋒速度（直線飛，快但有預警可閃）
    hitboxRadius: 0.9,
    spawnZ: 200,
    spawnZSpread: 60,
    despawnZ: -40,
    xRange: 16,
  },
  weaver: {
    hp: 3,
    score: 150,
    speed: 0.7,
    hitboxRadius: 1.0,
    spawnZ: 180,
    spawnZSpread: 50,
    despawnZ: -40,
    xRange: 10,
    weaveAmp: 10,
    weaveFreq: 0.05,
  },
  sweeper: {
    hp: 2,
    score: 80,
    speed: 2.0,          // 橫掃速度（x 方向）
    hitboxRadius: 0.8,
    spawnZ: 160,
    spawnZSpread: 40,
    despawnZ: -40,
    xRange: 24,
  },
  kamikaze: {
    hp: 2,
    score: 120,
    speed: 3.0,          // 快速直線衝
    hitboxRadius: 0.7,
    spawnZ: 200,
    spawnZSpread: 60,
    despawnZ: -40,
    xRange: 12,
  },
  boss: {
    // 注意：boss 血量/移動/發射/狂暴全走 BOSS_MODES（依關卡），這裡只有
    // spawnEnemy 通用邏輯需要的生成參數（hp/score 會被 initBoss 依關卡覆蓋）。
    hp: 50,
    score: 2000,
    speed: 0.3,          // 推進速度（推到 z=80 停；門 L5 走 GATE）
    hitboxRadius: 3.0,   // 初始碰撞盒（initBoss 依關卡覆蓋成 bossHitbox）
    spawnZ: 160,
    despawnZ: -999,      // boss 不 despawn
    xRange: 0,
  },
  // ---- 近未來新增（曙光合眾國）----
  drone: {
    hp: 2,
    score: 60,
    speed: 1.4,          // 快
    hitboxRadius: 0.5,
    spawnZ: 190,
    spawnZSpread: 40,
    despawnZ: -40,
    xRange: 14,
    swarmCount: 4,       // 群生成數量（V 字；M9.16 3→4）
  },
  missile: {
    hp: 4,
    score: 300,
    speed: 0.6,
    hitboxRadius: 1.2,
    spawnZ: 190,
    spawnZSpread: 50,
    despawnZ: -40,
    xRange: 14,
    fireInterval: 90,    // 每 90 幀（1.5s）發一發導引飛彈
  },
  gunship: {
    hp: 12,
    score: 500,
    speed: 0.35,         // 慢
    hitboxRadius: 2.0,
    spawnZ: 170,
    spawnZSpread: 40,
    despawnZ: -40,
    xRange: 10,
    fireInterval: 70,    // 每 70 幀（1.17s）發 spread
    spreadCount: 5,
    spreadAngle: 0.4,
    bulletSpeed: 3.5,
  },
  turret: {
    hp: 10,
    score: 400,
    speed: 0,            // 固定不推進
    hitboxRadius: 1.5,
    spawnZ: 140,
    spawnZSpread: 30,
    despawnZ: -40,         // 跟世界推進、過頭 despawn
    xRange: 18,
    aimCooldown: 30,     // 瞄準預警幀
    fireInterval: 60,    // 每 60 幀（1s）發一發
    bulletSpeed: 4.5,
  },
};

// 敵機血量關卡遞增（M9.16）：L1 ×1.0 → L6 ×2.0（每關 +0.2），後期敵機變硬、
// 防「火力吃滿清場太快」。boss 不適用（BOSS_MODES 各關獨立 HP）。
export const ENEMY_HP_SCALE = { base: 1.0, perLevel: 0.2 };

// 敵方導引飛彈（missile 戰機發，朝玩家導引、可閃避）。
export const ENEMY_MISSILE = {
  maxCount: 12,
  speed: 1.6,            // 比玩家慢（可閃）
  turnRate: 0.08,        // 導引轉向率
  homing: 120,           // 導引窗口（幀，2s；之後直線飛，防繞圈追殺閃不過）
  lifetime: 300,         // 5s
  radius: 0.5,
};

// 波次（6 關）。每關 6 波（前 5 波雜兵 + 第 6 波 boss；M9.12 起 boss 前多一波壓場）。
// 事件：{ t: 相對波次開始的幀, type: 敵機型, x: 生成 x（可選）, y: 生成 y（可選） }
// 波間歇：WAVE.gap（幀）。
// 敵機配置依關卡主題：L1-2 外海/風暴（drone/missile）、L3-4 港口/城市（gunship/turret）、L5-6 要塞（全型混戰）。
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
    // 波 3：diver 衝鋒 + drone 無人機群
    [
      { t: 0, type: 'diver' },
      { t: 50, type: 'diver' },
      { t: 80, type: 'drone' },
    ],
    // 波 4：混成（外海巡邏）：混成 + drone
    [
      { t: 0, type: 'strafe' },
      { t: 15, type: 'weaver' },
      { t: 30, type: 'diver' },
      { t: 45, type: 'strafe' },
      { t: 60, type: 'drone' },
      { t: 75, type: 'weaver' },
      { t: 90, type: 'strafe' },
      { t: 105, type: 'diver' },
      { t: 120, type: 'diver' },
    ],
    // 波 5：boss 前最後一波（strafe/weaver 壓場 + drone）
    [
      { t: 0, type: 'strafe' },
      { t: 0, type: 'weaver' },
      { t: 20, type: 'strafe' },
      { t: 40, type: 'weaver' },
      { t: 60, type: 'strafe' },
      { t: 80, type: 'drone' },
    ],
    // 波 6：BOSS（哨兵・旗艦）
    [
      { t: 0, type: 'boss' },
    ],
  ],
  level2: [
    // 波 1：strafe + weaver 混成
    [
      { t: 0, type: 'strafe' },
      { t: 0, type: 'weaver' },
      { t: 30, type: 'strafe' },
      { t: 30, type: 'weaver' },
      { t: 60, type: 'strafe' },
    ],
    // 波 2：diver 雙衝 + drone
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'diver' },
      { t: 60, type: 'strafe' },
      { t: 60, type: 'drone' },
    ],
    // 波 3：sweeper + missile 飛彈戰機
    [
      { t: 0, type: 'sweeper' },
      { t: 30, type: 'sweeper' },
      { t: 60, type: 'missile' },
      { t: 90, type: 'strafe' },
    ],
    // 波 4（風暴走廊）：混成壓力 + drone/missile
    [
      { t: 0, type: 'weaver' },
      { t: 0, type: 'diver' },
      { t: 25, type: 'strafe' },
      { t: 25, type: 'sweeper' },
      { t: 50, type: 'drone' },
      { t: 65, type: 'missile' },
      { t: 80, type: 'diver' },
      { t: 95, type: 'strafe' },
      { t: 110, type: 'drone' },
      { t: 125, type: 'diver' },
    ],
    // 波 5：boss 前最後（diver 雙衝 + sweeper + missile）
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'diver' },
      { t: 30, type: 'sweeper' },
      { t: 30, type: 'sweeper' },
      { t: 60, type: 'missile' },
      { t: 90, type: 'strafe' },
    ],
    // 波 6（颶風・飛艇）
    [
      { t: 0, type: 'boss' },
    ],
  ],
  level3: [
    // 波 1：kamikaze 登場 + drone
    [
      { t: 0, type: 'kamikaze' },
      { t: 30, type: 'strafe' },
      { t: 30, type: 'strafe' },
      { t: 60, type: 'drone' },
    ],
    // 波 2：多 diver + gunship 炮艇
    [
      { t: 0, type: 'diver' },
      { t: 30, type: 'diver' },
      { t: 60, type: 'diver' },
      { t: 40, type: 'gunship' },
    ],
    // 波 3：sweeper + turret 炮台
    [
      { t: 0, type: 'sweeper' },
      { t: 0, type: 'sweeper' },
      { t: 40, type: 'turret' },
      { t: 70, type: 'strafe' },
    ],
    // 波 4（港口接舷）：高壓混成 + gunship/turret
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'weaver' },
      { t: 15, type: 'kamikaze' },
      { t: 30, type: 'gunship' },
      { t: 30, type: 'sweeper' },
      { t: 50, type: 'turret' },
      { t: 65, type: 'diver' },
      { t: 80, type: 'strafe' },
      { t: 95, type: 'kamikaze' },
      { t: 110, type: 'diver' },
      { t: 125, type: 'sweeper' },
      { t: 140, type: 'diver' },
    ],
    // 波 5：boss 前最後（kamikaze 連發 + gunship + turret）
    [
      { t: 0, type: 'kamikaze' },
      { t: 20, type: 'kamikaze' },
      { t: 40, type: 'gunship' },
      { t: 60, type: 'turret' },
      { t: 80, type: 'diver' },
    ],
    // 波 6（堡壘・轟炸機）
    [
      { t: 0, type: 'boss' },
    ],
  ],
  level4: [
    // 波 1：密集 strafe + weaver + turret
    [
      { t: 0, type: 'strafe' },
      { t: 0, type: 'strafe' },
      { t: 0, type: 'weaver' },
      { t: 20, type: 'strafe' },
      { t: 20, type: 'weaver' },
      { t: 50, type: 'turret' },
    ],
    // 波 2：kamikaze 連發 + gunship
    [
      { t: 0, type: 'kamikaze' },
      { t: 20, type: 'kamikaze' },
      { t: 40, type: 'kamikaze' },
      { t: 60, type: 'gunship' },
    ],
    // 波 3：sweeper 夾擊 + turret
    [
      { t: 0, type: 'sweeper' },
      { t: 0, type: 'sweeper' },
      { t: 0, type: 'sweeper' },
      { t: 50, type: 'diver' },
      { t: 80, type: 'turret' },
    ],
    // 波 4（城市深處）：全型混戰 + gunship/missile
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'weaver' },
      { t: 10, type: 'kamikaze' },
      { t: 20, type: 'sweeper' },
      { t: 30, type: 'gunship' },
      { t: 40, type: 'missile' },
      { t: 50, type: 'strafe' },
      { t: 60, type: 'diver' },
      { t: 70, type: 'kamikaze' },
      { t: 85, type: 'weaver' },
      { t: 100, type: 'kamikaze' },
      { t: 115, type: 'diver' },
    ],
    // 波 5：boss 前最後（kamikaze 暴雨 + gunship + turret）
    [
      { t: 0, type: 'kamikaze' },
      { t: 15, type: 'kamikaze' },
      { t: 30, type: 'kamikaze' },
      { t: 45, type: 'gunship' },
      { t: 60, type: 'turret' },
      { t: 80, type: 'diver' },
    ],
    // 波 6（利維坦・航母）
    [
      { t: 0, type: 'boss' },
    ],
  ],
  level5: [
    // 波 1：kamikaze + sweeper + missile
    [
      { t: 0, type: 'kamikaze' },
      { t: 0, type: 'sweeper' },
      { t: 30, type: 'kamikaze' },
      { t: 30, type: 'sweeper' },
      { t: 60, type: 'missile' },
    ],
    // 波 2：diver 三連 + gunship
    [
      { t: 0, type: 'diver' },
      { t: 20, type: 'diver' },
      { t: 40, type: 'diver' },
      { t: 20, type: 'weaver' },
      { t: 60, type: 'gunship' },
    ],
    // 波 3：weaver 陣 + turret
    [
      { t: 0, type: 'weaver' },
      { t: 0, type: 'weaver' },
      { t: 0, type: 'weaver' },
      { t: 40, type: 'kamikaze' },
      { t: 70, type: 'turret' },
    ],
    // 波 4（天穹外環）：極高壓 + 全型
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'kamikaze' },
      { t: 10, type: 'sweeper' },
      { t: 20, type: 'diver' },
      { t: 30, type: 'weaver' },
      { t: 40, type: 'kamikaze' },
      { t: 50, type: 'gunship' },
      { t: 60, type: 'missile' },
      { t: 70, type: 'diver' },
      { t: 80, type: 'strafe' },
      { t: 90, type: 'kamikaze' },
      { t: 105, type: 'diver' },
      { t: 120, type: 'kamikaze' },
    ],
    // 波 5：boss 前最後（weaver 陣 + kamikaze + gunship + missile）
    [
      { t: 0, type: 'weaver' },
      { t: 0, type: 'weaver' },
      { t: 20, type: 'kamikaze' },
      { t: 40, type: 'gunship' },
      { t: 60, type: 'missile' },
      { t: 80, type: 'diver' },
    ],
    // 波 6（守門人・要塞門）
    [
      { t: 0, type: 'boss' },
    ],
  ],
  level6: [
    // 波 1：全型開場
    [
      { t: 0, type: 'strafe' },
      { t: 0, type: 'weaver' },
      { t: 0, type: 'kamikaze' },
      { t: 20, type: 'diver' },
      { t: 40, type: 'sweeper' },
      { t: 60, type: 'drone' },
    ],
    // 波 2：kamikaze 暴雨 + gunship
    [
      { t: 0, type: 'kamikaze' },
      { t: 15, type: 'kamikaze' },
      { t: 30, type: 'kamikaze' },
      { t: 45, type: 'kamikaze' },
      { t: 60, type: 'kamikaze' },
      { t: 30, type: 'gunship' },
    ],
    // 波 3：diver + sweeper 夾擊 + turret
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'sweeper' },
      { t: 20, type: 'diver' },
      { t: 20, type: 'sweeper' },
      { t: 40, type: 'diver' },
      { t: 60, type: 'turret' },
    ],
    // 波 4（天穹核心）：全型混戰（9 型）
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'kamikaze' },
      { t: 10, type: 'sweeper' },
      { t: 20, type: 'weaver' },
      { t: 30, type: 'diver' },
      { t: 40, type: 'kamikaze' },
      { t: 50, type: 'strafe' },
      { t: 60, type: 'sweeper' },
      { t: 70, type: 'weaver' },
      { t: 80, type: 'diver' },
      { t: 90, type: 'gunship' },
      { t: 100, type: 'missile' },
      { t: 110, type: 'kamikaze' },
      { t: 120, type: 'diver' },
      { t: 135, type: 'sweeper' },
      { t: 150, type: 'kamikaze' },
    ],
    // 波 5：boss 前最後（全型混戰 + gunship + missile + turret）
    [
      { t: 0, type: 'diver' },
      { t: 0, type: 'kamikaze' },
      { t: 20, type: 'sweeper' },
      { t: 40, type: 'gunship' },
      { t: 60, type: 'missile' },
      { t: 80, type: 'turret' },
      { t: 100, type: 'diver' },
    ],
    // 波 6（天降・軌道核心 FINAL BOSS）
    [
      { t: 0, type: 'boss' },
    ],
  ],
};

// 敵機子彈。
export const ENEMY_BULLET = {
  speed: 4,
  lifetime: 120,
  radius: 0.3,
  maxCount: 64,
};

// boss 模式（6 關各不同）。
// move: sine 橫擺 / figure8 八字 / circle 圓周
// fire: single 單發 / spread 三向扇 / burst 連發 / ring 環形
// enrage: 殘血狂暴模式（hp ≤ 30% 觸發，換用更兇的彈型）
export const BOSS_MODES = {
  1: { hp: 50,  move: 'sine',    fire: 'single', sineAmp: 12, sineFreq: 0.02, fireInterval: 45, bulletSpeed: 4, enrage: { fire: 'spread', spreadCount: 3, spreadAngle: 0.5 } },
  2: { hp: 70,  move: 'sine',    fire: 'spread', sineAmp: 16, sineFreq: 0.025, fireInterval: 40, bulletSpeed: 4.5, spreadAngle: 0.5, spreadCount: 3, enrage: { fire: 'spread', spreadCount: 5, spreadAngle: 0.6 } },
  3: { hp: 90,  move: 'figure8', fire: 'burst',  amp: 14, freq: 0.03, fireInterval: 35, bulletSpeed: 5, burstCount: 3, burstGap: 8, enrage: { fire: 'burst', burstCount: 5 } },
  4: { hp: 120, move: 'circle',  fire: 'spread', radius: 8, freq: 0.02, fireInterval: 40, bulletSpeed: 5, spreadAngle: 0.7, spreadCount: 4, enrage: { fire: 'ring', ringCount: 8 } },
  5: { hp: 70,  move: 'figure8', fire: 'ring',   amp: 4, freq: 0.035, fireInterval: 50, bulletSpeed: 5.5, ringCount: 8, enrage: { fire: 'ring', ringCount: 12 } },
  6: { hp: 200, move: 'circle',  fire: 'burst',  radius: 20, freq: 0.025, fireInterval: 30, bulletSpeed: 6, burstCount: 4, burstGap: 6, enrage: { fire: 'burst', burstCount: 6 } },
};

// L5 要塞門：固定建築持續朝玩家推進（飛機不能懸停，門會逼過來）。
// 到 minZ 停在航道邊緣（純 DPS 賽，不會穿到背後變無法攻擊）。
export const GATE = {
  speed: 0.05,   // 推進速度（world units / frame；z160→minZ 約 49s，PW0 35s 可打死、PW1 15s）
  minZ: 12,      // 推進下限（到航道邊緣就停，繼續開火）
};

// boss 狂暴通用倍率（hp ≤ 30% 觸發，只一次，到死為止）。
export const BOSS_ENRAGE = {
  hpThreshold: 0.3,     // 血量降到 30% 觸發
  intervalMul: 0.5,     // 發射間隔減半（火力翻倍）
  moveMul: 1.5,         // 移動速度 ×1.5
  bulletSpeedMul: 1.3,  // 子彈速度 ×1.3
};

// 關卡名稱（顯示用）——劇情：外海→風暴→港口→城市→天穹要塞。
export const LEVEL_NAMES = [
  '外海巡邏',
  '風暴走廊',
  '港口接舷',
  '城市深處',
  '天穹外環',
  '天穹核心',
];

// boss 名稱 + 種別（顯示用）——6 關 6 種。
export const BOSS_NAMES = [
  { name: '哨兵', kind: '旗艦' },
  { name: '颶風', kind: '飛艇' },
  { name: '堡壘', kind: '轟炸機' },
  { name: '利維坦', kind: '航母' },
  { name: '守門人', kind: '要塞門' },
  { name: '天降', kind: '軌道核心' },
];

// 劇情背景（選單顯示）。
export const STORY = {
  enemy: '曙光合眾國',
  fort: '天穹要塞',
  player: '風暴',
  tagline: '曙光合眾國啟動「天穹要塞」\n盟軍王牌「風暴」突入',
};

// 高紀錄 / 存檔 key。
export const STORAGE_KEY = 'stormstrike_highscore';

// combo 計分：擊落 +1，window 內沒擊落/受擊歸零；倍率 1+floor(combo/5)，上限 maxMult
export const COMBO = {
  window: 180,   // 3s（60fps 幀單位）
  maxMult: 5,
};

// 道具（擊落掉落、飄向玩家、碰到拾取）。
export const POWERUP = {
  dropRate: 0.25,  // 擊落掉落機率
  speed: 1.5,      // 朝玩家飄移速度
  types: ['power', 'shield', 'cooldown'],
  power:    { radius: 0.6, color: 0x44ff88 }, // 火力升級（冷卻 -0.08s/級，上限 3 級）
  shield:   { radius: 0.6, color: 0x44aaff }, // 護盾（擋一次撞擊）
  cooldown: { radius: 0.6, color: 0xffcc44 }, // 冷卻減半 10s
};