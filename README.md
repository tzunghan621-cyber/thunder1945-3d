# Storm Strike（風暴突擊）

近未來空戰 3D 射擊遊戲。機尾後方視角，6 關：外海 → 風暴 → 港口 → 城市 → 要塞外環 → 要塞核心。
純靜態網頁（Three.js + ES module，無 build、無框架、無伺服器運算），手機/桌機瀏覽器直接玩。

- **線上版**：https://thunder3d-zeta.vercel.app
- 由 2D 前作 `thunder1945`（`C:\Users\USER\ClaudeCode\thunder1945`）演化而來。

## 文件

| 文件 | 內容 | 什麼時候看 |
|---|---|---|
| 本檔 | 怎麼跑、怎麼玩、檔案地圖 | 第一次接觸 |
| [`docs/DEV-GUIDE.md`](docs/DEV-GUIDE.md) | 必知慣例、每幀流程、**常見修改步驟**、測試工具、部署 | 要改程式 |
| [`docs/GDD.md`](docs/GDD.md) | 遊戲設計：武器、敵人、boss、關卡、美術、效能預算 | 想知道「為什麼這樣設計」 |
| [`docs/CHANGELOG.md`](docs/CHANGELOG.md) | 每個里程碑做了什麼、踩過哪些 bug | 追歷史 |

## 怎麼跑

ES module 需要 HTTP server（不能直接雙擊 index.html）：

```bash
python -m http.server 8000
```

開 http://localhost:8000 。加 `?debug=1` 開除錯掛勾、`?test=1&debug=1` 可用數字鍵生成敵機（見 DEV-GUIDE）。

## 怎麼玩

| 操作 | 鍵盤 | 觸控 |
|---|---|---|
| 移動 | WASD / 方向鍵 | 左半屏搖桿 |
| 機砲 | 自動射擊——**開飛機大致對準敵人**（±5° 瞄準輔助，準星會滑到目標上變黃） | 同左 |
| 鎖定齊射 | **按住**空白鍵掃過敵人、**放開**發射 | 右半屏按住 / 放開 |
| 翻滾閃避 | Shift | 右半屏輕點 |
| 暫停 | P / Esc | 右上角 Ⅱ |
| 音樂開關 | M | 右上角 ♪ |

一次齊射擊落越多架，分數倍率越高。Boss 先打掉發光弱點，核心才打得動。地面上的紅色影子 = 會撞上你。

## 檔案地圖

```
index.html            入口（importmap 指向 CDN 的 three@0.186.1）+ HUD 的 DOM/CSS
src/
  main.js             ★ 從這裡開始讀：遊戲迴圈、狀態切換、鏡頭、事件 → 音效/震動/提示
  config.js           ★ 所有數值：玩家、武器、敵機、波次腳本、boss 模式、道具、關卡名稱
  game.js             共享狀態 G（分數、命、各種集合、輸入旗標）
  events.js           事件匯流排（邏輯 emit、表現層 on）

  ── 玩家與武器 ──
  input.js            鍵盤 / 觸控 → G 的輸入旗標
  player.js           移動（慣性）、翻滾、受擊回饋
  gun.js              機砲（自動射擊、彈道、準星）
  bullets.js          鎖定齊射（鎖定、齊射、導引飛彈、鎖定框）

  ── 敵人 ──
  waves.js            波次排程（讀 config 的 WAVE 腳本）
  enemies.js          一般敵機的生成 / 行為 / 擊落；敵方導引飛彈
  bosses.js           6 種 boss：幾何、行為、弱點、血條；哪關出哪隻（LEVEL_BOSS）
  enemyBullets.js     敵彈（fireSingle / fireFan）

  ── 規則 ──
  collisions.js       所有碰撞與傷害（高速物體用 swept 線段判定）
  powerups.js         道具掉落、漂移、拾取

  ── 畫面 ──
  three-setup.js      renderer / 鏡頭 / 燈光 / 自動畫質
  models.js           玩家機、敵機、炮台模型 + 零件合併工具
  environment.js      地面與天空 shader、雲、雨、閃電、6 關場景布局
  shadows.js          地面影子（景深提示）
  fx.js               GPU 光點層（敵彈、爆炸、噴焰共用）
  particles.js        爆炸、火花
  engineGlow.js       引擎噴焰、飛彈尾焰
  ui.js               HUD、選單、過關、GameOver、toast
  audio.js            WebAudio 即時合成音效 + 程序生成 BGM（每關一首、boss 曲；無音檔）
tools/                測試、平衡 bot、截圖、效能量測（說明見 DEV-GUIDE §4）
docs/                 GDD / DEV-GUIDE / CHANGELOG
```

## 測試

```bash
python -m http.server 8766
node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/verify-m10.mjs
```
13 項回歸測試，失敗會 exit 1。需要本機有 Chrome（headless 軟體渲染，不需要 GPU）。

## 部署

Vercel 靜態部署，只上傳 `index.html` + `src/`（`.vercelignore`）。在主 checkout（`master` 分支）執行：

```bash
vercel --prod
```
