# 開發指南（DEV-GUIDE）

給要改這個專案的人：先讀「必知慣例」，再照「常見修改」找到要動的地方。
設計意圖看 `docs/GDD.md`，歷史看 `docs/CHANGELOG.md`。

---

## 1. 必知慣例（不知道會踩雷）

| 慣例 | 說明 |
|---|---|
| **時間單位是「幀」** | `dt` = 經過幾個 60fps 幀（60fps 時 dt=1，掉幀時最大 3）。所有速度是「單位/幀」、所有計時是「幀數」（120 = 2 秒）。寫平滑/衰減要用 `1 - Math.pow(1 - k, dt)`，**不要** `k * dt`（dt>1 時係數會 >1，曾造成飛彈亂甩）。 |
| **座標** | x 左右、y 上下、z 前後，**+z = 玩家前方**。玩家 z 固定 0，世界往 -z 捲動。注意 chase cam 從後面看，**螢幕右 = 世界 -x**。 |
| **模型朝向** | 敵機/boss/道具模型的機頭朝 **-z**（朝玩家）。`models.js` 的玩家機也用 -z 建，最後整體轉 180°。 |
| **碰撞與模型分離** | 邏輯只讀 `e.pos`（Vector3）+ `e.radius`（球半徑），從不讀 mesh。換模型不影響碰撞。 |
| **高速物體要 swept** | 會一幀移動很多的東西（子彈、飛彈）用「上一幀位置 `prev` → 這一幀 `pos`」的線段判碰撞，自己存 `prev`，**不要**用 `pos - vel`。 |
| **單一狀態 `G`** | `game.js` 的 `G` 是全部共享狀態（分數、命、集合陣列、輸入旗標）。 |
| **數值都在 `config.js`** | 血量、速度、冷卻、波次腳本、boss 模式…改數值不用碰邏輯檔。 |
| **回饋走事件** | 邏輯模組 `emit('kill', …)`，`main.js` 的 `on(...)` 播音效/震動/提示。邏輯模組**不要** import `ui.js`/`audio.js`（會循環依賴）。現有事件見 `main.js` 檔頭。 |
| **效能預算** | 不要每顆子彈/粒子一個 Mesh（用 `fx.js` 光點層）；新模型用 `models.js` 的零件合併；改完跑 `perf-stress` 比對（§4）。 |

## 2. 每幀流程

```
main.js loop()
 ├─ adaptQuality()            依幀時間自動調解析度（three-setup.js）
 ├─ update(dt)                只在 playing 時跑
 │   ├─ updatePlayer / updatePlayerTimers     移動、翻滾、受擊閃爍（player.js）
 │   ├─ updateLock / updateGun                 鎖定齊射、機砲（bullets.js / gun.js）
 │   ├─ updateWaves                            波次排程、生成敵機（waves.js）
 │   ├─ updateBullets / updateEnemies          飛彈導引、敵機行為、boss（bosses.js）
 │   ├─ updateEnemyBullets / Missiles / Powerups
 │   ├─ checkCollisions                        所有碰撞、傷害、擊落（collisions.js）
 │   └─ updateParticles / updateEnvironment    爆炸、場景捲動
 └─ draw()                    永遠跑（暫停時畫面也正常）
     ├─ chase cam 跟隨
     ├─ updateShadows / updateEngineGlow / flushFx   影子、噴焰、上傳光點
     └─ render + HUD
```

## 3. 常見修改

### 調數值（最常見）
全部在 `src/config.js`：

| 想改 | 改哪裡 |
|---|---|
| 玩家速度、活動範圍 | `PLAYER` |
| 機砲射速/傷害/管數 | `GUN`（陣列 = 依火力等級 0~3） |
| 鎖定圓錐、鎖數、飛彈傷害、裝填 | `LOCK` |
| 翻滾無敵/冷卻 | `ROLL` |
| 敵機血量/速度/分數/開火間隔 | `ENEMIES.<型別>`；整體隨關卡變硬：`ENEMY_HP_SCALE` |
| 波次內容 | `WAVE.level1` ~ `WAVE.level6` |
| boss 血量/移動/彈型/狂暴 | `BOSS_MODES[關卡]`、`BOSS_ENRAGE`、`BOSS_ARMOR` |
| boss 弱點位置/血量 | `src/bosses.js` 的 `BOSS_PODS`（跟幾何綁在一起，所以放這裡） |
| 機砲瞄準輔助角度 | `GUN.assistCos`（cos 值，0.9962 ≈ ±5°）|
| boss 停下的距離 / 要塞門推進下限 | `ENEMIES.boss.stopZ` / `GATE.minZ` |
| 道具掉率/彈出/飛行速度 | `POWERUP` |
| 音樂（每關曲子：速度/調/和弦/鼓型） | `src/audio.js` 的 `MOODS`、`DRUMS`、`BASS` |
| 操作手感（觸控輕點判定等） | `INPUT` |

改完用 bot 量一下（§4 `balance-bosses`），難度曲線應該逐關上升。

### 編排波次
`config.js` 的 `WAVE.levelN` = 6 個陣列（6 波），每波是事件清單：
```js
{ t: 30, type: 'diver', x: 5, y: 10 }   // 波次開始後第 30 幀，在 x=5,y=10 生成 diver（x/y 可省略 = 隨機）
```
最後一波放 `{ t: 0, type: 'boss' }`。一波要「事件全出完 + 該波敵人全部離場」才進下一波。

### 新增敵機型別
1. `config.js` → `ENEMIES` 加一筆（`hp score speed hitboxRadius spawnZ spawnZSpread despawnZ xRange`，要開火再加 `fireInterval` 等）。
2. `models.js` → `ENEMY_BUILDERS` 加造型函式 `(g, hull, dark, mid, glow) => {...}`（用 `body/part/wingPair` 拼，機頭 -z），
   `ENEMY_ENGINES` 加噴口位置（沒有就 `[]`）。
3. `enemies.js` → `updateEnemies` 的 `switch (e.type)` 加行為（**沒加 case 的型別不會動**）。
4. 排進 `WAVE`。測試模式快捷鍵在 `input.js` 的 `TEST_TYPES`。
鎖定、碰撞、影子、計分、掉落都是通用的，不用改。

### 新增 / 修改 boss
- 幾何：`bosses.js` 寫 `buildXxx()`（零件 Group，機頭 -z），登記到 `BOSS_BUILDERS`，
  再補 `BOSS_HITBOX`、`BOSS_BAR_Y`、`BOSS_ALT`、`BOSS_PODS` 同名 key。
- 出場關卡：`LEVEL_BOSS`（陣列 index = 關卡-1）。名字：`config.js` 的 `BOSS_NAMES`。
- 數值：`config.js` 的 `BOSS_MODES[關卡]`；護衛：`enemies.js` 的 `BOSS_GUARDS`。
- 種別專屬行為（推進、放飛機、公轉）在 `updateBoss()` 用 `e.kind === '...'` 判斷。

### 新增關卡（第 7 關）
1. `config.js`：`LEVEL_NAMES` 加名字（總關數自動跟著變）、`WAVE.level7`、`BOSS_MODES[7]`、`BOSS_NAMES` 加一筆。
2. `bosses.js`：`LEVEL_BOSS` 加 boss 種別。`enemies.js`：`BOSS_GUARDS[7]`。
3. `environment.js`：`THEMES` 加主題（天空/霧/地面模式/燈光/雲/影子高度）、`LAYOUTS` 加場景布局。

### 新增場景道具
`environment.js`：
1. `PROPS` 加 `name() { const g = new THREE.Group(); part(g, 幾何, M(顏色), x, y, z); …; return { obj: g, length }; }`
   - `M(色)` = 受光材質、`B(色)` = 自發光（窗燈、警示燈）。合併、共用材質是自動的。
   - `length` = 沿 z 佔多長（連續排列用）。要碰撞再回傳 `hitR`。
2. 在 `LAYOUTS[關卡-1]` 加一列：`{ types: ['name'], side: 0, x: [36, 50], gap: [5, 20] }`。
   臨航道邊 |x| 要 ≥ 34（玩家活動 ±30），`mounted: true` 表示道具本地 x=0 是臨航道邊（左側自動鏡像）。

### 換成 GLTF 外部模型
模型函式只要回傳一個 Three.js `Group`：玩家 `models.js buildPlayerJet`、敵機 `buildEnemyModel`、
boss `bosses.js BOSS_BUILDERS`。改成回傳 GLTFLoader 載入的場景即可，邏輯層不動
（注意：載入是非同步的，要在遊戲開始前預載）。

### 改音樂
`audio.js` 的 `MOODS.<曲>`：`bpm`、`root`（MIDI 音高，60 = 中央 C）、`scale`（`SCALES` 的 key）、
`prog`（4 小節和弦的音階級數，0 = 主和弦）、`drums`（`DRUMS` 的鼓型）、`bass`（`BASS` 的節奏）、`seed`（換旋律）。
哪個時機播哪首在 `main.js`（每關開始 `startMusic('L'+關卡)`、`bossSpawn` 切 boss 曲、狀態切換播短樂句）。
改完用 `tools/record-music.mjs` 錄樣本來聽，並看峰值（≥ 1.0 = 破音）。

### 加回饋（音效/震動/提示）
邏輯處 `emit('名字', 資料)` → `main.js` 加 `on('名字', …)`；新音效在 `audio.js` 的 `sfx()` 加一個 case（WebAudio 合成，無音檔）。

## 4. 測試與工具

所有工具都要先開本地伺服器（ES module 不能用 file://）：
```bash
python -m http.server 8766
```

**除錯網址參數**
- `?debug=1`：開放 `window.__G`（狀態）、`__aim()`（準星位置）、`__audio`（音樂狀態）、`__spawnEnemy(型別, {x,y,z})`、`__killEnemy`、`__resetWaves(關卡)`、
  `__jumpWave(波次 0~5)`、`__setEnvLevel(關卡)`、`__restart(全新?)`、`__scene`、`__renderer`、`__config`。
  另可設 `__G.debugNoWaves = true` 停止波次生成。
- `?test=1&debug=1`：遊戲中按數字鍵生成敵機（1-9 一般敵機、0 = 當關 boss）。

**headless 自動化**（`tools/cdp.mjs`：Chrome headless + SwiftShader 軟體渲染，可在無 GPU 的環境跑）
```bash
node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/verify-m10.mjs
```

| 腳本 | 用途 |
|---|---|
| `verify-m10.mjs` | **回歸測試**（13 項 assert：扇形彈、鎖定齊射、翻滾無敵、boss 弱點、波次、道具送達、機砲瞄準輔助 ±5°、準星連動、觸控、暫停按鈕），失敗 exit 1。改完程式先跑這個。 |
| `balance-bosses.mjs` | bot 打 6 關 boss，印每關秒數/掉命（`PW=0..3` 固定火力） |
| `balance-run.mjs` | bot 從第 1 關打到全破，檢查會不會卡關、整場多長 |
| `shots-levels.mjs` / `shots-models.mjs` | 6 關場景 / 模型展示截圖（`TAG=xxx` 加檔名後綴，做前後對比） |
| `perf-stress.mjs` | 壓力場景（15 敵機 + 50 敵彈 + 連續爆炸）的 draw call 與幀時間 |
| `perf-breakdown.mjs` | 逐項關閉天空/地面/雲/道具，量每項成本（`LEVEL=1..6`） |
| `record-music.mjs` | 錄每首 BGM 樣本（webm，可直接聽）+ 量響度/峰值 |
| `autopilot.js` | 規則型 bot（頁面注入，走真人輸入路徑），上面 balance 腳本用 |
| `legacy/` | M10 以前的舊腳本，已不適用 |

環境變數：`CHROME`（Chrome 路徑）、`CDP_PORT`（同時跑兩個要錯開，但兩個 SwiftShader 同時跑可能初始化失敗）、
`SCRATCH`（截圖目錄，預設系統暫存資料夾）。
軟體渲染的幀時間只能做**新舊相對比較**，不代表實機 fps。

## 5. 部署

- 正式站：https://thunder3d-zeta.vercel.app （Vercel 專案 `thunder3d`，CLI 綁定在主 checkout 的 `.vercel/`）
- 本 repo **沒有 git remote**，主分支是 `master`。流程：合併進 `master` → 在主 checkout 執行
  ```bash
  vercel --prod
  ```
- `.vercelignore` 讓部署只上傳 `index.html` + `src/`（tools/docs/.claude 不上傳）。
- 純靜態：沒有 serverless function，不吃 Vercel 運算額度。
