# GDD — Storm Strike（風暴突擊）

> 版本 v0.1（M0 規劃階段，隨開發持續更新）
> 前作：`C:\Users\USER\ClaudeCode\thunder1945`（2D Canvas，已上線 Vercel）

## 定位

Storm Strike（風暴突擊）。現代空軍/近未來風格 3D 射擊，機體/地形/特效全 3D。
核心體驗：**駕駛戰機擊退一波波敵機，擊落關卡 Boss**（6 關：外海→風暴→港口→城市→天穹要塞）。
> 由 2D 前作 `thunder1945` 演化而來，玩法架構沿用，視覺/音效全面 3D 化。

## 與 2D 前作的關鍵差異

| 面向 | 2D 前作 | 3D 本作 |
|---|---|---|
| 渲染 | Canvas 2D | Three.js（WebGL） |
| 視角 | 俯視 | **機後向前視角（chase cam）**，鏡頭在飛機後上方朝前看 |
| 素材 | 2D sprite | **程序化幾何**起步，架構可換 **GLTF 外部模型** |
| 座標 | 2D (x,y) | 3D 世界座標 (x=左右, y=上下, z=前後) |
| 碰撞 | AABB + 空間格網 | 3D 球/AABB（sphere）碰撞，hitbox 與視覺模型分離 |
| 玩法骨架 | wave/boss/powerup/火力曲線/6 關 | **沿用**（3D 化） |

## 架構原則（重要）

1. **遊戲邏輯全走世界座標（world-space）**：玩家機/敵機/子彈/碰撞皆用 3D 座標，與鏡頭無關。
2. **鏡頭獨立一層**：只負責 Three.js 鏡頭擺放與朝向（chase cam 實作在 `main.js`，參數在 `config.js` 的 `CAMERA`）。目前只做 chase cam 一種（不做俯視）。
3. **模型抽象層**：每個機體/敵機 = 一個「模型物件」，對外只暴露可渲染 Object3D 與 `hitbox`（碰撞用）。
   - 現階段：程序化幾何組裝在 `player.js`（`playerModel.getMesh()`）與 `enemies.js`（`buildEnemyMesh()`）。
   - 未來（M8）：抽成獨立 `models.js`，`getMesh()` 改回 GLTFLoader 載入的 Object3D，**只改此層**，player/enemies/collisions 零改動。
4. **碰撞盒與視覺模型分離**：碰撞用簡易球/盒，視覺模型可任意複雜。換 GLTF 時碰撞邏輯零影響。

## 視角（chase cam）

- 鏡頭位置：玩家機後上方（`player.pos + (0, +h, +d)`），h=高度偏移、d=後退距離。
- 鏡頭朝向：朝玩家機前方（+z 方向，即前進方向）。
- 平滑跟隨：鏡頭位置 lerp 跟隨玩家，避免震動。
- 參數集中於 `config.js`（`CAMERA` 區塊）。

## 3D 化核心決策（2026-09-30 拍板）

1. **世界捲動模型**：玩家機 z 固定，世界/敵機/海面朝玩家推進（-z 方向）；玩家機不沿 z 前進。
2. **玩家活動範圍**：鎖 z、只在 x/y 平面移動；x/y 邊界框定義於 `config.js`（PLAYER bounds）。
3. **敵機進場**：從玩家前方 +z 遠處生成、朝 -z 推進、過頭後 despawn（z < 玩家後方閾值）；sweeper 橫掃走 x 向。
4. **射擊（M10 雙武器）**：
   - **機砲**：常駐自動射擊、直線往 +z 飛（瞄準 = 開飛機對準；機頭前 z=30/z=70 雙準星畫出彈道）。單發 0.5、10 發/秒，PW 決定管數（1/2/3/3）與射速。
   - **鎖定齊射**：按住鎖定鍵 → 準星圈（±10° 圓錐、半徑畫在 z=70）掃過的敵機每 0.1s 鎖一個，同一目標最多鎖到「打死它所需的發數」；放開 → 一鎖一發逐發齊射導引飛彈（傷害 3），裝填 0.75s。PW 決定最大鎖數（4/5/6/8）。同一齊射擊落第 n 架分數 ×n（上限 ×8）。
   - 設計理由：舊版「連射 toggle + 自動鎖最近敵機」射擊零技術、只剩閃避；機砲給「瞄準」、鎖定給「掃描 + 時機 + 一網打盡」的取捨。
   - 已移除：遠距離傷害衰減（玩家 z 固定、無法主動逼近，規則不成立）。
   - **翻滾閃避**：26 幀無敵 + 朝輸入方向衝刺（約 16 單位），冷卻 1.5s；翻滾中機砲停火。chase cam 景深難判斷，給「時機型」閃避工具。
5. **hitbox 數值**：sphere-sphere；玩家 hitbox 半徑小於視覺模型（偏機身，貼 2D 公平感）；各敵機/子彈半徑定義於 `config.js`。
6. **海軍艦 3D**：海面 y≈0、艦放海面、玩家機 y>0 飛行（最低飛行高度防穿海）；艦 hitbox 不與玩家機碰撞、只被子彈命中。

## 玩家

- 機體：程序化幾何近未來雙發三角翼戰機（M11，models.js；後續可換 GLTF）
- 生命：3（接關後重設 3）
- 火力：power level 0-3（機砲管數 1/2/3/3 + 射速、最大鎖數 4/5/6/8）；被擊落 -1 級
- 增益：shield（擋一次撞擊）、rapid（機砲射速 ×2 10s）
- 道具：擊落 20% 掉落，隨世界漂來、進入 6 單位才吸附（要主動飛過去拿）；boss 弱點必掉 power
- 接關：命數歸零 → GAME OVER，Enter/觸控 從當前關重開（分數歸零、火力 -1、保留護盾、重置 3 命）；第 6 關 boss 死 → ALL CLEAR

## 敵機（10 種，3D 化）

- 基礎 5 型：strafe 直線 / diver 直線衝鋒 / weaver 蛇行 / sweeper 橫掃 / kamikaze 快速直衝
- 近未來 4 型（M7，曙光合眾國）：drone 無人機（V 字編隊群生成）/ missile 飛彈戰機（發導引飛彈）/ gunship 炮艇（spread 重彈）/ turret 防空炮台（固定瞄準）
- boss 大型（6 關各異模式）
- 皆與玩家機碰撞（sphere-sphere）
- 數據驅動：`config.js` 的 `ENEMIES` 定義 HP/分數/行為，`enemies.js` 解譯 3D 軌跡與射擊
- HP 隨關卡遞增（M9.16 `ENEMY_HP_SCALE`：L1 ×1.0→L6 ×2.0、每關 +0.2，後期敵機變硬；boss 除外）
- **boss 弱點（M10）**：每關 2~4 個 pod（`bosses.js` BOSS_PODS，對齊砲塔/雷達/引擎/彈射器/塔頂砲/環砲），是獨立 enemy 實體（鎖定/碰撞/計分沿用一般流程）。弱點在時核心只吃 20%（`BOSS_ARMOR`）、不可被鎖、外罩藍色裝甲；全毀 → 「核心暴露」。部分弱點自己開火（打掉少一個火源）；L4 航母兩座彈射器全毀即停止放飛機；L6 環砲繞核心公轉（轉到背面被擋）。boss 整體放大 1.6 倍（`BOSS_SCALE`）。
- boss 依關卡用 `BOSS_MODES` 表（血量/移動 sine/figure8/circle、發子彈 single/spread/burst/ring）；**6 關各異幾何 + 行為折在 `bosses.js`**（旗艦/飛艇/轟炸機/航母/要塞門/軌道核心），enemies.js 的 type==='boss' delegate 過去

## 關卡系統（6 關：外海→風暴→港口→城市→天穹要塞）

- 外海巡邏→風暴走廊→港口接舷→城市深處→天穹外環→天穹核心（`LEVEL_NAMES`）
- **場景設定（M11）**：L1 晴天外海（島嶼/浮標，boss 旗艦）／L2 暴風雨海峽，兩側海蝕柱成走廊（雨/閃電，boss 飛艇）／L3 港灣，兩側連續碼頭 + 繫泊貨輪 + 燈塔（boss 航母在港內）／L4 黃昏運河城市，堤岸 + 兩排高樓 + 高空跨河橋（boss 轟炸機空襲）／L5 天穹要塞外環金屬甲板，碉堡/尖塔/航道邊燈（boss 要塞門）／L6 天穹核心能量格網 + 星空，航道上的能量環、遠方核心（boss 軌道核心）
- boss 出場順序：`bosses.js` 的 `LEVEL_BOSS`（M11 L3/L4 對調：航母 ↔ 轟炸機）
- 每關 6 波（前 5 波雜兵、第 6 波 boss；M9.12 起 boss 前多一波壓場）；**M10 起一波要「事件發完 + 該波敵機全部擊落或飛離」才進波間歇**（之前只看事件發完，6 波 + boss 約 15 秒內全疊上場）：波次腳本（`config.js` WAVE.levelN）→ 關卡 boss → LEVEL CLEAR → 下一關
- 各關：boss 依 `BOSS_MODES` 不同模式（血量/移動/發子彈）+ `BOSS_NAMES` 名字/種別
- 環境色調 + 道具池（海/天/島/浮標/風暴/港口）+ 音效：M5 色調 + M8.5 道具池（L1-3：外海浮標/風暴雨+閃電/港口礁石+燈塔+起重機+防波堤；L4-6 待補）
- 起步 scope：先 1 關 + 3~5 種敵機 + 1 boss 跑通，再擴 6 關（已完成）

## 計分 / 道具 / 操作

- 計分：基礎分 × combo 倍率（1+floor(combo/5)，上限 x5）× 齊射倍率（同齊射第 n 架 ×n）；combo 只在射程內有敵機時倒數（波間空檔不扣）
- 道具掉落（擊落 25%）：power 火力升級 / shield 護盾 / cooldown 冷卻減半
- 操作：鍵盤 WASD/方向鍵移動、**按住空白鍵（或 J）鎖定／放開齊射**、Shift（或 K）翻滾、P/ESC 暫停；觸控：左半屏浮動搖桿、右半屏按住鎖定／放開齊射、右半屏輕點（<0.18s）翻滾。機砲自動射擊。
- 景深提示（M10）：海面影子（越高越小）；預計擦撞玩家的 diver/kamikaze/敵方飛彈影子變紅。
- **不引入滑鼠瞄準**（沿用前作輸入邏輯）。

## 技術

- Three.js **0.186.1**（鎖死版本，importmap 指向 `https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js`）+ importmap（無 build），純靜態，Vercel CDN 部署（零 serverless、零伺服器 CPU）。
- ES module，無框架。
- dt 正規化到 60fps，cap 3x 防 spiral of death。
- 高紀錄：localStorage（`STORAGE_KEY`）。
- 離線快取：Service Worker（規劃中，尚未實作；前作 `thunder1945` 有 `sw.js`，本專案待補）。
- 碰撞：3D 球碰撞（sphere-sphere），hitbox 與視覺模型分離。

## 模組規劃（一模組一做，沿用雷電1945 節奏）

> 現階段：`camera.js`/`models.js`/`state.js`/`utils.js` 尚未獨立拆檔——chase cam 折在 `main.js`、模型抽象層折在 `player.js`/`enemies.js`/`bosses.js`、狀態機折在 `game.js`、storage helper 在 `game.js`。M3+ 視複雜度再拆。

| 模組 | 狀態 | 職責 |
|---|---|---|
| `main.js` | ✅ | 遊戲迴圈（Three.js render loop）+ chase cam + 狀態切換 + 重開 |
| `three-setup.js` | ✅ | renderer/scene/燈光/海面/島嶼 |
| `player.js` | ✅ | 玩家機模型（程序化幾何）+ 移動 + 飛彈發射 + 冷卻/無敵 |
| `enemies.js` | ✅ | 敵機模型（程序化幾何）+ 生成/推進/despawn + 敵方導引飛彈池 |
| `bosses.js` | ✅ | boss 獨立模組：6 關各異幾何（旗艦/飛艇/轟炸機/航母/要塞門/軌道核心）+ 行為（移動/發射/狂暴/血條） |
| `enemyBullets.js` | ✅ | 敵機子彈 object pool + fireSingle（gunship/turret/boss 共用） |
| `bullets.js` | ✅ | 玩家導引飛彈 object pool + 鎖定 reticle + 拖尾帶 |
| `collisions.js` | ✅ | 球碰撞（子彈 vs 敵機用 swept 防 tunneling、玩家 vs 敵機） |
| `particles.js` | ✅ | 爆炸粒子 + 命中火花（單一 object pool；拖尾帶在 `bullets.js`） |
| `input.js` | ✅ | 鍵盤 + 觸控（左半屏搖桿 / 右半屏發射） |
| `ui.js` | ✅ | HUD + 選單/gameover overlay（DOM） |
| `config.js` | ✅ | 所有可調參數（PLAYER/HOMING/CAMERA/WORLD/BULLET/ENEMIES/ENEMY_MISSILE/BOSS_MODES/BOSS_ENRAGE/BOSS_NAMES/WAVE/LEVEL_NAMES/STORY/COMBO/POWERUP） |
| `game.js` | ✅ | 共享狀態 G + storage helper |
| `waves.js` | ✅ | 波次排程（讀 WAVE.levelN 腳本逐波生成、波間歇、多關推進、關卡完成回呼） |
| `powerups.js` | ✅ | 道具（擊落掉落、飄向玩家、拾取：power/shield/cooldown） |
| `environment.js` | ✅ | 環境：海面波浪（振幅依關卡）、天空穹頂、雲、島嶼植被、各關色調 + 道具池（L1 浮標 / L2 風暴雨+閃電+大浪 / L3 港口礁石+燈塔+起重機+防波堤 / L4 城市高樓+窗燈+天線 / L5 要塞結構+尖塔 / L6 深空懸浮環+核心球）（M5/M8.5） |
| `audio.js` | ✅ | WebAudio SFX（發射/爆炸/受擊/道具）+ 簡易 BGM（M5，純合成無外部音檔） |
| `state.js` | 規劃 | 完整狀態機 + 存檔（M3+） |

測試模式（沿用前作）：觀察各敵機 3D 軌跡，M3b 後保留。

## 里程碑

- **M0**：規劃（本文件）
- **M1**：3D 骨架 — Three.js scene + chase cam + 玩家機可移動 + 渲染迴圈 ✅（2026-09-30，含 rigid-body 跟隨修正）
- **M2**：射擊 + 子彈 + 1 種敵機 + 碰撞 ✅（2026-09-30，strafe 敵機 + sphere 碰撞 + 爆炸粒子 + gameover 重開）
- **M2.5**：現代戰機化 — 全彈導引射擊 ✅（2026-10-01，發射鎖前方圓錐 ±45° 最近敵機、子彈帶轉向率彎軌 + 紅色 reticle；玩家降速 2.2→1.4）
- **M2.6**：飛彈式手動發射 ✅（2026-10-01，空白鍵/觸右半屏發射 + 冷卻 0.5s + HUD MISSILE RDY/CD）
- **M2.7**：飛彈拖尾 + 敵機降速 ✅（2026-10-01，拖尾 object pool 256 + 橘色尾焰；敵機 0.9→0.5）
- **M2.8**：拖尾加大加亮 + swept collision ✅（2026-10-01，拖尾 0.8 半徑/每幀 2 顆；子彈 vs 敵機改線段 vs 球修 tunneling）
- **M3a**：wave 系統 + 3 種敵機 ✅（2026-10-01，waves.js 波次排程 + strafe/diver 衝鋒/weaver 蛇行；HUD WAVE）
- **M3b**：boss + 剩餘敵機 + 測試模式 ✅（2026-10-01，boss hp50 sine擺動+發子彈、sweeper/kamikaze、LEVEL CLEAR、?test=1 按1-6生成各型）
- **M4**：道具 + 計分 + 特效
  - **M4a**：combo 計分 ✅（2026-10-02，擊落 combo+1、3s 內沒擊落/受擊歸零、倍率 1+floor(combo/5) 上限 x5、HUD COMBO 顯示）
  - **M4b**：道具掉落 ✅（2026-10-02，powerups.js 新模組；擊落 25% 掉 1 個、飄向玩家、碰到拾取；power 火力升級(多發時間差+多目標散射1/2/3/4發+冷卻-0.08s/級上限3)/shield 護盾(擋一次撞擊)/cooldown 冷卻減半10s；HUD PW/SHIELD）
  - **M4c**：特效 ✅（2026-10-02，屏幕震動 screenShake+getShake、受擊閃白 hitFlash、擊落震動、道具拾取提示 showToast；index.html 加 #flash/#toast 層）
- **M5**：環境（海/天/島）+ 音效 ✅（2026-10-04，environment.js：海面波浪 vertex displacement、天空穹頂漸層 shader、雲層、島嶼植被、6 關色調切換；audio.js：WebAudio 純合成 SFX 發射/爆炸/受擊/道具 + 簡易 BGM 琶音，首次手勢解鎖 AudioContext；移除地面格線）
- **M5.5**：改名 + 體驗細化 ✅（2026-10-04，改名 Storm Strike（風暴突擊）；音樂跟隨暫停 pauseAudio/resumeAudio；切關大字 banner 顯示 LEVEL N + 關卡名稱；LEVEL_NAMES 表）
- **M6**：6 關完整 + 接關 ✅（2026-10-03，config WAVE.level1-6 逐關加難、waves.js 多關推進、boss 死→LEVEL CLEAR→下一關、第 6 關 boss 死→ALL CLEAR 勝利畫面；gameover 接關：保留分數/火力/護盾、從死掉那關重開；victory 重開：全新第 1 關；HUD LV+WAVE/總波數）
- **M6+**：6 關 boss 各異模式 + 擴大活動範圍 ✅（2026-10-03，BOSS_MODES 表：血量 50→200、移動 sine/figure8/circle、發子彈 single/spread/burst/ring；玩家 bounds x±30/y0.5-18）
- **M6.5**：手感調整 ✅（2026-10-04，①距離感：鏡頭拉遠 + 敵機遠距生成；②移動：玩家慣性 + 降速 + banking 傾斜；③打擊回饋+鎖定：命中火花/impact 音效/輕震動 + reticle 脈動加大 + 導引更跟手）
- **M6.6**：距離隨機 + boss 護衛 ✅（2026-10-04，①敵機生成深度隨機化 spawnZSpread ±40~60；②boss 伴隨護衛雜兵 BOSS_GUARDS 表 L1 2 架→L6 5 架、boss 死時 clearGuards 清場）
- **M6.7**：飛彈拖線 + 敵機姿態 ✅（2026-10-04，①飛彈拖尾改拖尾帶（每發一條 ribbon Mesh、面向鏡頭梯形、頭寬尾窄漸淡、fog:false，取代 1px Line——WebGL lineWidth 多數平台被忽略、手機看不見）；②敵機 banking + pitch 姿態、diver/kamikaze 衝鋒機頭朝下）
- **M6.8**：boss 殘血狂暴 ✅（2026-10-04，hp≤30% 觸發：換更兇彈型 + 發射間隔減半 + 移動×1.5 + 子彈×1.3；boss 頭上血條（billboard bar、狂暴變黃）+ 機身變紅閃爍 + 警報音 + 震動；重開時血條清空）
- **M6.9**：劇情落地 ✅（2026-10-05，現代空軍/近未來背景進程式：LEVEL_NAMES 中文 6 關 + BOSS_NAMES 6 種 boss 名/種別 + STORY 選單背景 + 過關顯示下一 boss + boss 登場 toast 名字 + victory/gameover 劇情結尾）
- **M7**：近未來敵機 4 型 ✅（2026-10-05，drone V 字編隊 / missile 導引飛彈 / gunship spread 重彈 / turret 固定瞄準；程序化幾何各異；已排進 6 關 WAVE 依關卡主題配置）
- **M7.5**：boss 獨立模組 + 6 關各異模型 ✅（2026-10-05，boss 幾何/行為從 enemies.js 抽出到 `bosses.js`：6 關各異程序化幾何（旗艦長船身+桅杆+砲 / 飛艇氣囊+吊艙 / 轟炸機寬翼+4 引擎 / 航母長平甲板+側艦島+斜角跑道 / 要塞門巨型門體+核心 / 軌道核心球+雙環+環砲）+ 獨立行為（initBoss/updateBoss：移動/發射/狂暴/血條）；敵機子彈池抽到 `enemyBullets.js`（fireSingle 共用）；enemies.js 的 type==='boss' delegate 過去，碰撞/kill/main.js 零改動）
- **M7.5+**：boss review 修正 ✅（2026-10-05，①材質污染 bug：6 關 boss 共享材質、狂暴染色跨 boss 持久化 → 每 boss 獨立 clone 材質；②高關 boss 鑽海面 → y clamp ≥3；③船/門/球 banking 不自然 → boss 排除 banking；④hitbox 貼幾何（航母/要塞門 r=7）；⑤ring 彈固定 -z 離散 → 繞 y 軸朝玩家環射；⑥血條高度依 boss 頂端（BOSS_BAR_Y））
- **M8.5**：場景 6 關視覺差異化 ✅（2026-10-05，environment.js 加道具池 prop pool：L1 外海航浮標（上下浮動）/ L2 風暴（80 雨絲+閃電方向光+大浪振幅×2.2+灰雲+無島嶼）/ L3 港口（礁石+燈塔+起重機+防波堤，無島嶼）/ L4 城市深處（黃昏：18 高樓+窗燈+6 天線塔）/ L5 天穹外環（暗要塞：8 要塞結構+6 尖塔）/ L6 天穹核心（深空：4 懸浮環+發光核心球、無島嶼）；波浪振幅/雲色/島嶼顯示依關卡；buildPropMesh 抽象層可換 GLTF（M8））
- **M9**：可玩性 review 修正 ✅（2026-10-05，①高紀錄不存檔→gameover/victory 寫入 localStorage；②敵機子彈 tunneling→改 swept 碰撞）
- **M9.5**：可玩性手感 ✅（2026-10-05，①受擊回饋：擊退（獨立 _knock 位移快速衰減）+ 機身紅閃；②接關保留 combo（致命擊不歸零、接關給新窗口）；③全破重開分數續計（不歸零、從第 1 關、火力/護盾/combo 重置）；④boss 前波次加密（每關第 4 波敵機增加 L1 7→L6 14））
- **M9.6**：導引飛彈可閃避 ✅（2026-10-05，敵方導引飛彈原全程 5s 導引→繞圈追殺閃不過；改導引窗口 ENEMY_MISSILE.homing=120 幀/2s 內導引、之後直線飛→可閃避）
- **M9.7**：boss 高度依種別 ✅（2026-10-05，原所有 boss 寫死 y=10 高空→船看起來在飛；改 BOSS_ALT 每 boss 獨立高度：船/門貼水面 baseY≈0.6 小幅浮動（吃水線）、飛艇/轟炸機/軌道核心高空 baseY=10 大幅擺動）
- **M9.8**：boss 外觀+行為巡 6 關 ✅（2026-10-05，外觀：L2 飛艇吊艙/尾/下砲放大（chase cam 看得見）、L4 航母船身加厚+亮色+艦艏（吃水線看得見）、L6 軌道核心放大+雙環角度錯開（太空核心感、非茶壺）；行為：L4 航母擺幅 16→8（太大不該大幅擺）、L5 要塞門擺幅 18→4（固定結構近乎不動）；BOSS_BAR_Y 跟新幾何對齊）
- **M9.9**：連射切換 + 航母放飛機 ✅（2026-10-05，①射擊改手遊式連射：空白鍵/觸右半屏 toggle（按一次開、再按一次停），fireHeld 時每幀 tryFireMissile（冷卻中自動跳過）；HUD 顯示 FIRE●/FIRE○；②L4 航母定期放 diver（diver 從甲板朝玩家衝，正常 150 幀/狂暴 90 幀；bosses.js setCarrierSpawnCallback + enemies.js 註冊回呼））
- **M9.10**：L5 門持續推進 ✅（2026-10-06，門是固定建築、飛機不能懸停→門不停在 z=80，持續朝玩家推進）
- **M9.11**：subagent review 修正 ✅（2026-10-06，①門不可勝（0.1/幀 27s 接觸 vs PW0 需 75s 打死）→ 門 HP 150→70 + 推進 0.1→0.05（GATE 表進 config：speed 0.05、minZ 12，z160→minZ 約 49s，PW0 35s 可打死）；②門 z 下限 clamp minZ（不穿到背後變無法攻擊）；③島嶼回收仍放兩側 |x|≥28（原回收隨機 ±80 會漂進中央航道）；④空白鍵擋 e.repeat 防長按連切）
- **M9.12**：波次加密 + 飛彈傷害 ✅（2026-10-06，①每關 5→6 波：boss 前多一波雜兵壓場、boss 改第 6 波登場（每關雜兵 31~43 架遞增、全破 ~207 架）；②飛彈單發 1→2（BULLET_DMG.base）；③遠距離傷害衰減（BULLET_DMG：140 距離內線性衰減 50%、下限 50%——近距 2 / 遠距 1，鼓勵逼近））
- **M9.13**：瞄準收窄 + 冷卻縮短 ✅（2026-10-07，①鎖定圓錐 ±55°→±45°（lockConeCos 0.574→0.707，瞄準更精準、不亂鎖旁邊敵機）；②冷卻是計時（幀倒數），PW0 30→24 幀（0.5s→0.4s）、cooldownPerLevel 4.8→4（PW3 0.26s→0.2s））
- **M9.14**：失焦/切離直接凍結音訊 ✅（2026-10-07，切離/收掉瀏覽器時 rAF 停跳、main.js 迴圈的暫停偵測不會執行→BGM 照播。修：input.js 失焦 handler 直接調 pauseAudio()（不靠迴圈）；audio.js 加 getAudioState() debug hook；cdp.mjs eval 加 awaitPromise 修 async 回傳序列化問題）
- **M9.15**：程式碼整理 ✅（2026-10-07，清 dead code + 文件對齊：①config.js `ENEMIES.boss` 移除 4 個 dead fields（fireInterval/bulletSpeed/sineAmp/sineFreq，boss 行為全走 BOSS_MODES）；②game.js 移除 dead `G.pSpeed`；③config.js WAVE 註解 5→6 波（M9.12 漏改）；④README 結構段對齊實際檔案（移除不存在的 state.js/空 assets/、補 BULLET_DMG/GATE/ENEMY_BULLET 參數、補 verify-*.mjs））
- **M9.16**：後期敵機血量上調 ✅（2026-10-07，火力吃滿清敵太快（PW3 近距 DPS 40、基礎型 1 發死）：①敵機血量上調（strafe/diver/weaver 2→3、sweeper/kamikaze/drone 1→2、missile 3→4、gunship 8→12、turret 6→10）；②血量隨關卡遞增（ENEMY_HP_SCALE：L1 ×1.0→L6 ×2.0、每關 +0.2，後期敵機變硬；boss 不適用）；③drone 群 3→4 架）
- **M8**：GLTF 模型替換（可選，美化；bosses.js 的 buildBossMesh + environment.js 的 buildPropMesh 改回 GLTFLoader）
- **M10**：玩法重構 ✅（2026-10-13，雙武器（機砲 + 鎖定齊射）、翻滾閃避、boss 弱點 + 放大、海面影子景深提示、道具漂來 + 吸附、擊落/接關代價、波次等清場；bug：扇形彈退化、burstGap 未讀、導引 lerp 低幀率外插、敵彈 swept prev、資源未 dispose；架構 events.js；測試 verify-m10（assert）+ autopilot bot 平衡量測）
- **M11**：場景合理化 + 畫面升級 ✅（2026-10-13，L3/L4 boss 對調、各關場景重做（港口碼頭/運河城市/要塞甲板/能量格網）、炮台落地、近未來戰機模型、ACES + 半球光 + 主光在鏡頭後、地面/天空 shader、GPU 發光點特效；效能：零件合併 + 場景分段合併（draw call −67%）、編譯期 shader 模式、自動畫質）
