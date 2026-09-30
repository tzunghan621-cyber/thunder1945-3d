# 雷電1945 3D (Thunder 1945 3D)

雷電1945 的 3D 進化版。二戰風格射擊，Three.js（WebGL）渲染，機後向前視角（chase cam）。
純靜態 HTML5，Three.js + importmap（無 build、無框架），Vercel 靜態部署。

**前作**：`C:\Users\USER\ClaudeCode\thunder1945`（2D Canvas，已上線 Vercel）

## 狀態

M1 完成（2026-09-30）：3D 骨架 + chase cam + 玩家機可移動 + 渲染迴圈，已上線 Vercel（https://thunder3d-zeta.vercel.app）。
- 修正：chase cam 鏡頭擺錯邊（+z→-z 機尾後）、左右反（x 反號）、全速偏擺（rigid-body 跟隨）、NaN 崩潰（lookOffset Vector3）。
- 自測工具：`tools/cdp.mjs`（headless 無 GPU，用 Chrome SwiftShader 軟體渲染 + CDP 按鍵/觸控/截圖）。
M2 起：射擊 + 子彈 + 1 種敵機 + 3D 球碰撞。

## 架構原則

- 遊戲邏輯全走世界座標（world-space），與鏡頭無關。
- 鏡頭獨立一層（`camera.js`），目前只做 chase cam。
- 模型抽象層（`models.js`）：程序化幾何起步，可換 GLTF 外部模型（只改載入層）。
- 碰撞盒與視覺模型分離。

## 怎麼跑

ES module 需要 HTTP server：

```bash
python -m http.server 8000
# 或
npx serve .
```

開 `http://localhost:8000`。

## 部署

Vercel 靜態部署（零 serverless、零伺服器 CPU）：

```bash
vercel          # 或 vercel --prod
```

## 結構

```
index.html          # 入口薄殼（M1）
sw.js               # Service Worker（離線快取，M6）
src/
  main.js           # 遊戲迴圈、Three.js scene/renderer（M1）
  camera.js         # chase cam（M1）
  models.js         # 模型抽象層（程序化 ↔ GLTF）
  player.js         # 3D 機體 + 移動盒
  enemies.js        # 3D 模型 + 軌跡
  bullets.js        # 3D 速度向量
  collisions.js     # 3D 球碰撞
  waves.js          # 波次排程
  powerups.js       # 道具
  effects.js        # 3D 粒子/爆炸
  environment.js    # 3D 海/天/島
  audio.js          # WebAudio SFX + 音樂
  input.js          # 鍵盤 + 觸控
  ui.js             # HUD
  config.js         # 所有可調參數 + ENEMIES + LEVELS + CAMERA
  utils.js          # 共用數學/storage
assets/
  models/           # GLTF 模型（M7，可選）
docs/
  GDD.md            # 遊戲設計文件
  roadmap.md        # 里程碑
```