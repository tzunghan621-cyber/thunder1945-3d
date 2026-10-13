# Storm Strike (風暴突擊)

現代空軍/近未來風格 3D 射擊遊戲。Three.js（WebGL）渲染，機後向前視角（chase cam）。
純靜態 HTML5，Three.js + importmap（無 build、無框架），Vercel 靜態部署。
由 2D 前作 `thunder1945` 演化而來，視覺/音效全面 3D 化。

**前作**：`C:\Users\USER\ClaudeCode\thunder1945`（2D Canvas，已上線 Vercel）

## 狀態

M1 完成（2026-09-30）：3D 骨架 + chase cam + 玩家機可移動 + 渲染迴圈，已上線 Vercel（https://thunder3d-zeta.vercel.app）。
- 修正：chase cam 鏡頭擺錯邊（+z→-z 機尾後）、左右反（x 反號）、全速偏擺（rigid-body 跟隨）、NaN 崩潰（lookOffset Vector3）。
- 自測工具：`tools/cdp.mjs`（headless 無 GPU，用 Chrome SwiftShader 軟體渲染 + CDP 按鍵/觸控/截圖）。
M2 完成（2026-09-30）：射擊 + 子彈 + strafe 敵機 + 3D 球碰撞 + 爆炸粒子 + gameover 重開。
M2.5 現代戰機化（2026-10-01）：全彈導引射擊（發射鎖前方圓錐 ±45° 最近敵機、子彈帶轉向率彎軌 + 紅色 reticle；玩家降速 2.2→1.4）。
M2.6 飛彈式手動發射（2026-10-01）：空白鍵/觸右半屏發射 + 冷卻 0.5s + HUD MISSILE RDY/CD。
M2.7 飛彈拖尾 + 敵機降速（2026-10-01）：拖尾 object pool（256）+ 橘色尾焰；敵機 0.9→0.5。
M2.8 拖尾加大加亮 + swept collision（2026-10-01）：拖尾 0.8 半徑/每幀 2 顆；子彈 vs 敵機改線段 vs 球修 tunneling（飛彈 11 單位/幀、碰撞帶 ~2.5 單位，端點判定會跳過）。
M3a wave 系統 + 3 種敵機（2026-10-01）：waves.js 波次排程（讀 WAVE.level1 腳本逐波生成、波間歇、循環）+ strafe 直線/diver 直線衝鋒/weaver 蛇行；HUD 顯示 WAVE。
M3b boss + 剩餘敵機 + 測試模式（2026-10-01）：boss（hp50、sine 擺動、定時朝玩家發子彈）、sweeper 橫掃、kamikaze 快速直衝、敵機子彈碰撞、LEVEL CLEAR 畫面、?test=1&debug=1 按 1-6 生成各型敵機。
M4a combo 計分（2026-10-02）：擊落 combo+1、3s 內沒擊落/受擊歸零、倍率 1+floor(combo/5) 上限 x5、HUD COMBO 顯示。
M4b 道具掉落（2026-10-02）：powerups.js 新模組；擊落 25% 掉 1 個、飄向玩家、碰到拾取；power 火力升級（多發時間差 + 多目標散射 1/2/3/4 發 + 冷卻-0.08s/級上限3）/shield 護盾（擋一次撞擊）/cooldown 冷卻減半10s；HUD PW/SHIELD。
M4c 特效（2026-10-02）：屏幕震動（擊落/受擊/護盾）、受擊閃白、道具拾取提示；index.html 加 #flash/#toast 層。
M6 6 關完整 + 接關（2026-10-03）：config WAVE.level1-6 逐關加難、waves.js 多關推進、boss 死→LEVEL CLEAR→下一關、第 6 關→ALL CLEAR 勝利畫面；gameover 接關（保留分數/火力/護盾、從死掉那關重開）、victory 重開全新第 1 關；HUD LV+WAVE/總波數。
M6+ 6 關 boss 各異模式 + 擴大活動範圍（2026-10-03）：BOSS_MODES 表（血量 50→200、移動 sine/figure8/circle、發子彈 single/spread/burst/ring）；玩家 bounds x±30/y0.5-18。
fix 擊落畫面靜止（2026-10-03）：main.js 漏 import screenShake 致每幀 ReferenceError 殺死 rAF；cdp harness 加 console 錯誤捕捉 + 禁用快取（--user-data-dir）。
refactor 整理（2026-10-03）：修冷卻單位 bug（0.08→4.8 幀/級）、移除死代碼 setBossDefeatedCallback、ui 用 TOTAL_LEVELS。
M5 環境細化 + 音效（2026-10-04）：environment.js（海面波浪 vertex displacement、天空穹頂漸層 shader、雲層、島嶼植被、6 關色調切換）、audio.js（WebAudio 純合成 SFX 發射/爆炸/受擊/道具 + 簡易 BGM 琶音，首次手勢解鎖 AudioContext）；移除地面格線。
M5.5 改名 + 體驗細化（2026-10-04）：改名 Storm Strike（風暴突擊）（瀏覽器標題/選單主標/WebGL fallback/STORAGE_KEY）；音樂跟隨暫停（pauseAudio/resumeAudio 凍結 AudioContext）；切關大字 banner（showLevelBanner，顯示 LEVEL N + 關卡名稱 2s）+ 過關/GameOver 顯示關卡名稱（LEVEL_NAMES 表）。
M6.5 手感調整（2026-10-04）：①距離感——鏡頭拉遠（offset z-16→-20/y6.5→7.5、lookAhead 6→8）+ 敵機生成距離拉遠（strafe/weaver 180、diver/kamikaze 200、sweeper 160、boss 160）增預警；②移動——玩家加慣性（inertia 0.12，速度朝目標 lerp，飛機 banking 感）+ 降速 1.4→1.1 + 機身 banking 傾斜；③打擊回饋+鎖定——命中火花 spawnHitSpark + impact 音效 + 輕微震動（hitCount 增量偵測）、reticle 加大+脈動+中心點+四角刻度、導引更跟手（turnRate 0.65→0.78、鎖定圓錐 ±45→±55°、lockRange 120→140）。
M6.6 距離隨機 + boss 護衛（2026-10-04）：①敵機生成深度隨機化（ENEMIES.spawnZSpread ±40~60，打破「都同一距離出現」的固定感；diver/kamikaze 朝玩家方向改用實際生成 z）；②boss 伴隨護衛雜兵（BOSS_GUARDS 表：L1 2 架→L6 5 架，boss 登場時分散在兩側同深度生成，boss 死時 clearGuards 清場剩餘護衛）。
M6.7 飛彈拖線 + 敵機姿態（2026-10-04）：①飛彈拖尾改「拖尾帶」（bullets.js 每發配一條 ribbon Mesh：一串面向鏡頭的梯形、頭寬尾窄、頭亮尾暗漸淡 vertexColors、fog:false 不被霧淡化；取代原 1px THREE.Line——WebGL lineWidth 多數平台被忽略、永遠 1px，手機解析度下看不見；移除 particles.js 的 spawnTrail/updateTrails 點狀拖尾池）；②敵機姿態（banking：橫向速度→機身傾斜 rot.z=-dx*0.5；pitch：垂直速度→機頭俯仰 rot.x=dy*0.3；diver/kamikaze 衝鋒額外機頭朝下 +0.35）。
M6.8 boss 殘血狂暴（2026-10-04）：boss 血量 ≤ 30%（BOSS_ENRAGE.hpThreshold）觸發狂暴（只一次、到死為止）——換更兇彈型（BOSS_MODES 各關 enrage：L1 single→spread3、L2 spread3→spread5、L3 burst3→burst5、L4 spread4→ring8、L5 ring8→ring12、L6 burst4→burst6）+ 發射間隔減半 + 移動 ×1.5 + 子彈速度 ×1.3；視覺 boss 頭上血條（billboard bar、狂暴變黃）+ 機身變紅閃爍、警報音（sfx 'enrage' 低頻下墜雙音）、震動 screenShake(4)；重開時血條清空。
M6.9 劇情落地（2026-10-05）：現代空軍/近未來背景進程式——①LEVEL_NAMES 改中文 6 關（外海巡邏/風暴走廊/港口接舷/城市深處/天穹外環/天穹核心）；②新增 BOSS_NAMES（6 關 6 種 boss 名+種別：哨兵旗艦/颶風飛艇/堡壘轟炸機/利維坦航母/守門人要塞門/天降軌道核心）；③STORY 選單加劇情背景（STORY：曙光合眾國/天穹要塞/玩家呼號風暴）、過關顯示下一 boss 名、boss 登場 toast 顯示名字（⚠ 堡壘（轟炸機））、victory/gameover 加劇情結尾（天穹核心擊破・曙光合眾國瓦解 / 風暴中彈）。
M7 近未來敵機 4 型（2026-10-05）：drone（小型無人機，V 字編隊群生成、1 發死）、missile（飛彈戰機，發導引飛彈朝玩家追蹤）、gunship（炮艇，大體高血量、spread 重彈）、turret（防空炮台，固定位置瞄準玩家發射）。程序化幾何各異（drone 四旋翼 / missile 修長噴射 / gunship 重型機 / turret 圓柱底座+砲管）。已排進 6 關 WAVE（依關卡主題：L1-2 外海/風暴 drone/missile、L3-4 港口/城市 gunship/turret、L5-6 要塞全型混戰）。
M7.5 boss 獨立模組 + 6 關各異模型（2026-10-05）：boss 幾何/行為從 enemies.js 抽出到 `bosses.js`——6 關各異程序化幾何（旗艦長船身+桅杆+砲 / 飛艇氣囊+吊艙 / 轟炸機寬翼+4 引擎 / 航母長平甲板+側艦島+斜角跑道 / 要塞門巨型門體+核心 / 軌道核心球+雙環+環砲）+ 獨立行為（initBoss/updateBoss：移動/發射/狂暴/血條）；敵機子彈池抽到 `enemyBullets.js`（fireSingle 共用）；enemies.js 的 type==='boss' delegate 過去，碰撞/kill/main.js 零改動。
M7.5+ boss review 修正（2026-10-05）：①材質污染 bug（6 關 boss 共享材質、狂暴染色跨 boss 持久化）→ 每 boss 獨立 clone 材質；②高關 boss 鑽海面 → y clamp ≥3；③船/門/球 banking 不自然 → boss 排除 banking；④hitbox 貼幾何（航母/要塞門 r=7）；⑤ring 彈固定 -z 離散 → 繞 y 軸朝玩家環射；⑥血條高度依 boss 頂端（BOSS_BAR_Y）。
M9 可玩性 review 修正（2026-10-05）：①高紀錄不存檔（safeSetStorage 定義了但從沒呼叫）→ gameover/victory 時寫入 localStorage；②敵機子彈 tunneling（boss 子彈 4~6 單位/幀、碰撞帶 ~0.9，端點判定跳過 → 子彈穿過玩家不命中）→ 改 swept 碰撞（segHitsSphere，跟玩家子彈/敵方飛彈一致）。
M9.5 可玩性手感（2026-10-05）：①受擊回饋——擊退（獨立 _knock 位移、快速衰減、不衝邊界）+ 機身紅閃（材質疊紅衰減），撞擊/被子彈打中不再「原地爆一下」；②接關保留 combo（致命擊不歸零、接關給新 combo 窗口）；③全破重開分數續計（不歸零、從第 1 關、火力/護盾/combo 重置）；④boss 前波次加密（每關第 4 波）敵機增加（L1 7→L6 14，遞增壓力）。
M9.6 導引飛彈可閃避（2026-10-05）：敵方導引飛彈（missile 戰機發）原全程 5s 導引→繞圈追殺閃不過；改導引窗口（ENEMY_MISSILE.homing=120 幀/2s 內導引、之後直線飛）→ 可閃避。
M9.7 boss 高度依種別（2026-10-05）：原所有 boss 寫死 y=10 高空→船（旗艦/航母）看起來在飛；改 BOSS_ALT 每 boss 獨立高度——船/門貼水面（baseY≈0.6 小幅浮動、吃水線）、飛艇/轟炸機/軌道核心高空（baseY=10 大幅擺動）。
M9.8 boss 外觀+行為巡 6 關（2026-10-05）：外觀——L2 飛艇吊艙/尾/下砲放大（chase cam 看得見）、L4 航母船身加厚+亮色+艦艏（吃水線看得見）、L6 軌道核心放大+雙環角度錯開（太空核心感、非茶壺）；行為——L4 航母擺幅 16→8（太大不該大幅擺）、L5 要塞門擺幅 18→4（固定結構近乎不動）；BOSS_BAR_Y 跟新幾何對齊。
M9.9 連射切換 + 航母放飛機（2026-10-05）：①射擊改手遊式連射——空白鍵/觸右半屏 toggle（按一次開、再按一次停），fireHeld 時每幀 tryFireMissile（冷卻中自動跳過）、HUD 顯示 FIRE●/FIRE○；②L4 航母定期放 diver（diver 從甲板朝玩家衝，正常 150 幀/狂暴 90 幀；bosses.js setCarrierSpawnCallback + enemies.js 註冊回呼）。
M9.10 L5 門持續推進（2026-10-06）：門是固定建築、飛機不能懸停→門不停在 z=80，持續朝玩家推進（collisions.js 處理撞擊）。
M9.11 subagent review 修正（2026-10-06）：①門不可勝（原 0.1/幀 27s 接觸 vs PW0 需 75s 打死）→ 門 HP 150→70 + 推進 0.1→0.05（GATE 表進 config：speed 0.05、minZ 12，z160→minZ 約 49s，PW0 35s 可打死）；②門 z 下限 clamp minZ（到航道邊緣停、繼續開火，不穿到背後變無法攻擊的 softlock）；③島嶼回收 bug（回收時重新隨機 ±80 會漂進中央航道）→ 回收仍放兩側 |x|≥28；④空白鍵長按 auto-repeat 高速切換連射 → 擋 e.repeat。
M9.12 波次加密 + 飛彈傷害（2026-10-06）：①每關 5→6 波（boss 前多一波雜兵壓場，boss 改第 6 波登場；每關雜兵量 31~43 架遞增，全破共 ~207 架）；②飛彈單發火力 1→2（BULLET_DMG.base）；③遠距離傷害衰減（BULLET_DMG：140 距離內線性衰減 50%、下限 50%——近距 2 / 遠距 1，鼓勵逼近打、遠射不再無腦）。
M9.13 瞄準收窄 + 冷卻縮短（2026-10-07）：①鎖定圓錐 ±55°→±45°（HOMING.lockConeCos 0.574→0.707，瞄準更精準、不亂鎖旁邊敵機）；②冷卻是計時（幀倒數、每幀 -1），PW0 30→24 幀（0.5s→0.4s）、cooldownPerLevel 4.8→4（PW3 0.26s→0.2s）。
M9.14 失焦/切離直接凍結音訊（2026-10-07）：切離/收掉瀏覽器時 rAF 停跳、main.js 迴圈的暫停偵測不執行→BGM 照播。修：input.js 失焦 handler（visibilitychange/pagehide/blur）直接調 pauseAudio()（不靠迴圈）；audio.js 加 getAudioState() debug hook；cdp.mjs eval 加 awaitPromise 修 async 回傳序列化問題。
M9.15 程式碼整理（2026-10-07）：清 dead code + 文件對齊——①config.js `ENEMIES.boss` 移除 4 個 dead fields（fireInterval/bulletSpeed/sineAmp/sineFreq，boss 行為全走 BOSS_MODES、通用 spawn 邏輯不讀）；②game.js 移除 dead `G.pSpeed`（定義但無讀取）；③config.js WAVE 註解 5 波→6 波（M9.12 漏改）；④README 結構段對齊實際檔案（移除不存在的 state.js/空 assets/、補 BULLET_DMG/GATE/ENEMY_BULLET 參數、補 verify-*.mjs）。冒煙測試確認遊戲正常（載入無錯/boss 生成 hp50 radius5/發射/移動）。
M9.16 後期敵機血量上調（2026-10-07）：火力吃滿（PW3 近距 DPS 40）清敵太快（基礎型 1 發死）。修：①敵機血量上調（strafe/diver/weaver 2→3、sweeper/kamikaze/drone 1→2、missile 3→4、gunship 8→12、turret 6→10）；②血量隨關卡遞增 ENEMY_HP_SCALE（L1 ×1.0→L6 ×2.0，每關 +0.2，後期敵機變硬；boss 不適用）；③drone 群 3→4 架。
M8.5 場景 6 關視覺差異化（2026-10-05）：environment.js 加道具池 prop pool——L1 外海航浮標（上下浮動）、L2 風暴（80 雨絲 + 閃電方向光 + 大浪振幅×2.2 + 灰雲 + 無島嶼）、L3 港口（礁石 + 燈塔 + 起重機 + 防波堤，無島嶼）、L4 城市深處（黃昏：18 高樓 + 發光窗燈 + 6 天線塔）、L5 天穹外環（暗要塞：8 要塞結構 + 6 尖塔）、L6 天穹核心（深空：4 懸浮環 + 發光核心球、無島嶼）；波浪振幅/雲色/島嶼顯示依關卡；`buildPropMesh` 抽象層可換 GLTF（M8）。
M10 玩法重構（2026-10-13）：診斷——原本是 2D 縱向射擊搬進 3D 鏡頭，「連射 toggle + 自動鎖最近敵機」讓射擊零技術、只剩閃避，M9.x 的數值調整多在補這個洞。改動：①**雙武器**——機砲常駐自動射擊、直線飛（開飛機對準 = 瞄準，Star Fox 式雙準星）+ **鎖定齊射**（按住空白鍵/右半屏，±10° 準星圈掃過的敵機依序鎖定，同目標最多鎖到致死所需發數；放開齊射，同齊射第 n 架擊落分數 ×n）；②**翻滾閃避**（Shift/右半屏輕點，26 幀無敵 + 衝刺，冷卻 1.5s）；③**boss 弱點**（每關 2~4 個 pod 對齊砲塔/雷達/引擎/彈射器；弱點在時核心只吃 20% 且不可鎖；打掉必掉火力；航母彈射器全毀停止放飛機；L6 環砲公轉）+ boss 放大 1.6 倍；④**海面影子景深提示**（衝撞路線上變紅）；⑤代價——被擊落火力 -1、接關分數歸零；道具改漂來 + 近距吸附；移除不成立的「遠距衰減」；敵機血量成長減半。bug：**波次只看事件發完就推進（6 波 + boss 約 15 秒全疊上場）→ 等該波敵機離場**；扇形彈在正前方疊成一發；burstGap 從未被讀；導引 lerp(k·dt) 在 <47fps 外插打不中；敵彈 swept 用 pos−vel；敵機移除未 dispose。架構：`events.js` 事件匯流排。測試：`verify-m10.mjs`（7 項 assert、失敗 exit 1）、`autopilot.js` bot + `balance-bosses.mjs`/`balance-run.mjs` 量化平衡。
M11 場景合理化 + 畫面全面升級（2026-10-13）：**場景**——L3/L4 boss 對調（航母停在「港口接舷」、轟炸機空襲「城市深處」；boss 表改以種別為 key，`LEVEL_BOSS` 一行決定順序）；L2 兩側海蝕柱夾出「走廊」+ 鋸齒閃電；L3 連續碼頭（貨櫃堆/岸橋吊車/倉庫）+ 繫泊貨輪 + 燈塔；L4 黃昏運河（堤岸路燈 + 兩排窗燈高樓 + 高空跨河橋）；L5 要塞金屬甲板（不再是海）+ 碉堡/尖塔/航道邊燈；L6 能量格網 + 星空 + 可穿越能量環 + 遠方核心光暈；炮台改固定在海面浮台（原本浮在半空、而且 lookAt 讓砲管背對玩家）；敵方導引飛彈原本橫著飛（圓柱軸 y vs lookAt 對 z）；隱藏關卡的島仍會撞（碰撞不看 visible）。**畫面**——玩家機改近未來雙發三角翼戰機（原本二戰螺旋槳機，跟「現代空軍」設定不符）、敵機 8 型近未來剪影；ACES 色調映射 + 半球光 + 主光在鏡頭後（敵機正面受光）+ 太陽方向 rim 光；地面 shader（GPU 解析波浪/菲涅耳/太陽碎光/白沫；甲板/格網模式）；天空 shader（地平線 = 霧色修掉白色三角接縫、太陽、星星、閃電）；雲 Points 公告板；引擎噴焰/彈頭/敵彈/爆炸全改 GPU 發光點。**效能**——`models.js` 零件合併（一架敵機 6~10 → 2 draw call，同型共用幾何）；場景道具分段合併（L4 城市 194 → ~20 draw call）；地面網格依模式降密度、shader 模式改編譯期 `#define`、天空/地面最後畫吃 early-z；自動畫質（幀時間 >22ms 降像素比、手機上限 1.5）。軟體渲染壓力場景：draw call 200 → 68，幀時間 +10%（畫面量大幅增加）。工具：`shots-levels/shots-models`（視覺回歸截圖）、`perf-stress/perf-breakdown`（新舊對比、逐項成本）。
M8 GLTF 模型替換（可選；bosses.js 的 buildBossMesh + environment.js 的 buildPropMesh 改回 GLTFLoader）。

## 架構原則

- 遊戲邏輯全走世界座標（world-space），與鏡頭無關。
- 鏡頭獨立一層（chase cam 實作在 `main.js`，參數在 `config.js` 的 `CAMERA`），目前只做 chase cam。
- 模型抽象層：程序化幾何起步（`player.js`/`enemies.js`），可換 GLTF 外部模型（M8 抽成 `models.js`，只改載入層）。
- 碰撞盒與視覺模型分離（sphere-sphere；子彈 vs 敵機用 swept 防 tunneling）。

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
index.html          # 入口薄殼（importmap three@0.186.1）
src/
  main.js           # 遊戲迴圈 + chase cam + 狀態切換 + 重開
  three-setup.js    # renderer/scene/camera/燈光 + 自動畫質（依幀時間調像素比）
  models.js         # 模型層：零件合併（mergeParts/assemble）+ 玩家/敵機/炮台程序化模型
  fx.js             # GPU 發光點層（敵彈/爆炸/噴焰，每層 1 draw call）
  engineGlow.js     # 引擎噴焰 / 飛彈尾焰（每幀依模型姿態算噴口位置）
  player.js         # 玩家機模型 + 移動 + 翻滾閃避 + 受擊回饋/無敵
  enemies.js        # 敵機模型 + 生成/推進/despawn + 敵方導引飛彈池
  bosses.js         # boss 獨立模組：6 關各異幾何（旗艦/飛艇/轟炸機/航母/要塞門/軌道核心）+ 行為（移動/發射/狂暴/血條）
  enemyBullets.js   # 敵機子彈 object pool + fireSingle/fireFan（正交基底扇形）
  bullets.js        # 鎖定齊射：鎖定累積/放開齊射 + 導引飛彈 pool + 鎖定 reticle + 拖尾帶
  gun.js            # 機砲：常駐自動射擊、InstancedMesh 彈體 + 雙準星/鎖定範圍圈
  shadows.js        # 海面影子（InstancedMesh 景深提示，衝撞路線變紅）
  events.js         # 事件匯流排（邏輯 emit、表現層 on）
  collisions.js     # 球碰撞（機砲/飛彈/敵彈全 swept、boss 裝甲減傷、玩家 vs 敵機/島嶼/道具）
  particles.js      # 爆炸（閃光 + 火球碎片）+ 命中火花（資料陣列 → 發光點層）
  input.js          # 鍵盤 + 觸控（左半屏搖桿 / 右半屏按住鎖定・輕點翻滾）
  ui.js             # HUD + 選單/gameover overlay（DOM）
  config.js         # 所有可調參數（PLAYER/GUN/LOCK/HOMING/ROLL/CAMERA/WORLD/BULLET/ENEMIES/ENEMY_MISSILE/WAVE/ENEMY_BULLET/BOSS_MODES/GATE/BOSS_ARMOR/BOSS_ENRAGE/LEVEL_NAMES/BOSS_NAMES/STORY/COMBO/POWERUP/CONTINUE）
  game.js           # 共享狀態 G + storage helper
  waves.js          # 波次排程（讀 WAVE 腳本逐波生成）
  powerups.js       # 道具（掉落/漂移 + 近距吸附/拾取：power/shield/rapid）
  environment.js    # 環境：地面 shader（海/港灣/甲板/格網）、天空 shader、雲、雨/閃電、6 關場景分段合併
  audio.js          # WebAudio SFX + 簡易 BGM（M5，純合成）
tools/
  cdp.mjs           # headless 自測 harness（SwiftShader + CDP，跑完殺 process tree）
  test_*.mjs        # CDP 測試腳本（swept/dodge/levels/boss/killpath）
  verify-*.mjs      # 版本驗證腳本（verify-m911~m916；verify-m10 有 assert，失敗 exit 1）
  autopilot.js      # 規則型 bot（頁面注入，走真人輸入路徑），平衡測試用
  balance-*.mjs     # bot 打 6 關 boss / 全破一輪，量時長與掉命
  shots-*.mjs       # 6 關場景 / 模型展示截圖（TAG=xxx 做前後對比）
  perf-*.mjs        # 壓力場景效能、逐項關閉量成本
docs/
  GDD.md            # 遊戲設計文件
```