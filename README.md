# 雷電1945 3D (Thunder 1945 3D)

雷電1945 的 3D 進化版。二戰風格射擊，Three.js（WebGL）渲染，機後向前視角（chase cam）。
純靜態 HTML5，Three.js + importmap（無 build、無框架），Vercel 靜態部署。

**前作**：`C:\Users\USER\ClaudeCode\thunder1945`（2D Canvas，已上線 Vercel）

## 狀態

M1 完成（2026-09-30）：3D 骨架 + chase cam + 玩家機可移動 + 渲染迴圈，已上線 Vercel（https://thunder3d-zeta.vercel.app）。
- 修正：chase cam 鏡頭擺錯邊（+z→-z 機尾後）、左右反（x 反號）、全速偏擺（rigid-body 跟隨）、NaN 崩潰（lookOffset Vector3）。
- 自測工具：`tools/cdp.mjs`（headless 無 GPU，用 Chrome SwiftShader 軟體渲染 + CDP 按鍵/觸控/截圖）。
M2 完成（2026-09-30）：射擊 + 子彈 + strafe 敵機 + 3D 球碰撞 + 爆炸粒子 + gameover 重開。
- 子彈：object pool（64）、自動朝前射擊（+z）、lifetime 消滅。
- 敵機：strafe 型（+z 遠處生成、-z 推進、過頭 despawn），程序化幾何（紅褐色）。
- 碰撞：sphere-sphere（hitbox 與視覺模型分離）；子彈 vs 敵機、玩家 vs 敵機（無敵期 1.5s + 閃爍）。
- 驗證：CDP 實測（子彈命中 +100 分、敵機消失、玩家被撞扣命 + 無敵期觸發）。
M2.5 現代戰機化（2026-10-01）：全彈導引射擊。
- 發射時鎖「前方圓錐 ±45° 內最近敵機」，子彈帶轉向率彎過去（導引軌跡），被鎖敵機套紅色 reticle。
- 玩家降速 2.2→1.4（原太靈敏）。
- 坑：`Vector3.sub()` 只吃一個 Vector3，傳三個數字會 NaN（鎖定永遠失敗）→ 改用 `_dir.set(dx,dy,dz)`。
M3a 起：wave 系統 + 3 種敵機。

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
index.html          # 入口薄殼
sw.js               # Service Worker（離線快取，M6）
src/
  main.js           # 遊戲迴圈、Three.js scene/renderer、chase cam、重開（M1+）
  three-setup.js    # renderer/scene/燈光/海面/格線（M1）
  player.js         # 玩家機模型 + 移動 + 射擊 + 無敵（M1+M2）
  enemies.js        # 敵機模型 + 生成/推進/despawn（M2）
  bullets.js        # 子彈 object pool（M2）
  collisions.js     # 3D 球碰撞（M2）
  particles.js      # 爆炸粒子（M2）
  input.js          # 鍵盤 + 觸控
  ui.js             # HUD + 選單/gameover overlay
  config.js         # 所有可調參數 + ENEMIES + CAMERA
  game.js           # 共享狀態 G + storage helper
  waves.js          # 波次排程（M3a）
  powerups.js       # 道具（M4）
  environment.js    # 3D 海/天/島細化（M5）
  audio.js          # WebAudio SFX + 音樂（M5）
  state.js          # 完整狀態機 + 存檔（M3+）
assets/
  models/           # GLTF 模型（M7，可選）
tools/
  cdp.mjs           # headless 自測 harness（SwiftShader + CDP）
docs/
  GDD.md            # 遊戲設計文件
```