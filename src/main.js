// ============================================================
//  main.js — 遊戲迴圈 + 狀態切換 + chase cam + 事件 → 回饋（音效/震動/toast）。
//  每幀：loop() → update(dt)（遊戲邏輯，只在 playing 時跑）→ draw()（鏡頭/影子/特效/渲染/HUD，永遠跑）。
//  update 順序：玩家 → 鎖定/機砲 → 波次 → 子彈 → 敵機 → 敵彈 → 道具 → 碰撞 → 粒子 → 環境。
//  dt 單位是「幀」（60fps 時 dt=1；所有速度/計時都以幀為單位），cap 3 防 spiral of death。
//  回饋走 events.js：邏輯模組 emit('kill' | 'hit' | 'lock' | 'salvo' | 'roll' | 'enrage' |
//  'bossSpawn' | 'podDestroyed' | 'coreExposed' | 'playerHit')，本檔 on() 播音效/震動/提示。
// ============================================================
import * as THREE from 'three';
import { G, safeSetStorage } from './game.js';
import { CAMERA, BOSS_NAMES, STORAGE_KEY, CONTINUE } from './config.js';
import { updateUI, getShake, tickShake, tickFlash, tickToast, showToast, screenShake, showLevelBanner } from './ui.js';
import './input.js'; // 鍵盤 + 觸控 listener（module 頂層掛上）
import { updateBullets, resetBullets, updateLock } from './bullets.js';
import { updateGun, resetGun } from './gun.js';
import { updateShadows } from './shadows.js';
import { flushFx, setFxViewport } from './fx.js';
import { on } from './events.js';
import { updateEnemies, resetEnemies, updateEnemyBullets, updateEnemyMissiles } from './enemies.js';
import { checkCollisions } from './collisions.js';
import { updateParticles, resetParticles } from './particles.js';
import { updateWaves, resetWaves, getLevel, setLevelCompleteCallback, TOTAL_LEVELS, debugJumpWave } from './waves.js';
import { updatePowerups, resetPowerups, setPickupCallback } from './powerups.js';
import { updatePlayerTimers, resetPlayer } from './player.js';

// WebGL 能力偵測（無 WebGL 時顯示明確訊息，不靜默黑屏）
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}
function showWebGLFallback() {
  const el = document.getElementById('menu');
  if (el) {
    el.style.display = 'block';
    el.innerHTML = '此裝置不支援 WebGL<br><span style="font-size:14px">Storm Strike（風暴突擊）需要 WebGL 才能渲染 3D 場景<br>請改用支援 WebGL 的瀏覽器</span>';
  }
}

async function init() {
  if (!webglAvailable()) { showWebGLFallback(); return; }
  // WebGL 可用才載入 3D 模組（three-setup 在 module 頂層建立 renderer）
  const { renderer, scene, camera, adaptQuality, onRenderSizeChange } = await import('./three-setup.js');
  const { player, updatePlayer } = await import('./player.js');
  const { updateEngineGlow } = await import('./engineGlow.js');
  const { updateEnvironment, setEnvironmentLevel } = await import('./environment.js');
  const { initAudio, sfx, startMusic, setMusicIntensity, musicStinger, pauseAudio, resumeAudio } = await import('./audio.js');

  // 預編譯所有 shader（爆炸/拖尾/道具等 material），避免「第一發擊落」時
  // 手機 GPU 首次編譯 shader 造成卡頓。
  renderer.compile(scene, camera);
  // 發光點尺寸換算（gl_PointSize 是實際像素 → 依繪圖緩衝高度）
  const syncFx = () => setFxViewport(renderer.domElement.height, camera.fov);
  syncFx();
  onRenderSizeChange(syncFx); // 視窗縮放 / 自動畫質改像素比時

  // ---- chase cam：rigid-body 跟隨（零偏擺）----
  // 平滑焦點 focus 同時驅動鏡頭位置與 lookAt → 鏡頭剛性平移、朝向固定（不斜擺）。
  const focus = new THREE.Vector3(player.pos.x, player.pos.y, player.pos.z);
  const camPos = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const lookOffset = new THREE.Vector3(0, 0, CAMERA.lookAhead);
  const shakeTmp = new THREE.Vector3();
  let clearTimer = 0; // levelclear 倒數
  let _prevPaused = false; // 暫停偵測（音樂暫停/恢復）
  let _prevLevel = 0; // 切關偵測（banner；初始 0 讓首關也顯示）
  let _prevState = G.state; // 狀態切換偵測（高紀錄存檔）

  /** 高紀錄存檔（gameover/victory 時寫入 localStorage）。 */
  function saveHighScore() {
    if (G.score > G.highScore) {
      G.highScore = G.score;
      safeSetStorage(STORAGE_KEY, String(G.highScore));
    }
  }

  function update(dt) {
    if (G.state === 'levelclear') {
      clearTimer -= dt;
      if (clearTimer <= 0) {
        G.state = 'playing';
        resetWaves(getLevel() + 1); // 推進下一關
        setEnvironmentLevel(getLevel());
      }
      return;
    }
    if (G.state !== 'playing' || G.paused) return;
    G.time += dt;
    updatePlayer(dt);
    updatePlayerTimers(dt);
    updateLock(dt);   // 鎖定累積 / 放開齊射
    updateGun(dt);    // 機砲常駐自動射擊
    updateWaves(dt);
    updateBullets(dt);
    updateEnemies(dt);
    updateEnemyBullets(dt);
    updateEnemyMissiles(dt);
    updatePowerups(dt);
    checkCollisions();
    updateParticles(dt);
    updateEnvironment(dt);
  }

  function draw() {
    // 平滑焦點跟隨玩家（lag 同時作用於位置與看向點 → 朝向不變）
    focus.lerp(player.pos, 1 - Math.pow(1 - CAMERA.lerp, G.dt)); // 幀率無關（低幀率時鏡頭不會更「黏」）
    camPos.copy(focus).add(CAMERA.offset);
    const sh = getShake();
    camera.position.copy(camPos).add(shakeTmp.set(sh.x, sh.y, 0));
    lookTarget.copy(focus).add(lookOffset);
    camera.lookAt(lookTarget);
    updateShadows();
    updateEngineGlow(G.dt);
    flushFx();
    renderer.render(scene, camera);
    tickShake(G.dt); tickFlash(G.dt); tickToast(G.dt);
    updateUI();
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const t = now / 1000;
    adaptQuality((t - G.lastTime) * 1000); // 依實際幀時間自動調解析度
    let dtr = (t - G.lastTime) * 60; // 幀單位
    G.lastTime = t;
    if (dtr > 3) dtr = 3;            // cap 3x 防 spiral of death
    if (dtr < 0) dtr = 0;
    G.dt = dtr;
    // 暫停偵測：音樂跟隨暫停/恢復
    if (G.paused !== _prevPaused) {
      if (G.paused) pauseAudio(); else resumeAudio();
      _prevPaused = G.paused;
    }
    // 切關偵測：大字 banner
    if (G.state === 'playing' && G.level !== _prevLevel) {
      showLevelBanner(G.level);
      startMusic('L' + G.level); // 每關一首（下一小節切換）
      _prevLevel = G.level;
    }
    // 狀態切換偵測：進入 gameover/victory → 存高紀錄
    if (G.state !== _prevState) {
      if (G.state === 'gameover' || G.state === 'victory') saveHighScore();
      if (G.state === 'levelclear') musicStinger('clear');
      if (G.state === 'gameover') musicStinger('over');
      if (G.state === 'victory') musicStinger('victory');
      _prevState = G.state;
    }
    update(dtr);
    draw();
  }

  // 啟動
  G.lastTime = performance.now() / 1000;
  resetWaves(1);
  setEnvironmentLevel(1);
  requestAnimationFrame(loop);

  // 音效：需使用者手勢才解鎖 AudioContext。第一次互動時初始化 + 起 BGM。
  let _audioReady = false;
  function _onFirstGesture() {
    if (_audioReady) return;
    _audioReady = true;
    initAudio();
    startMusic(G.state === 'playing' ? 'L' + G.level : 'menu');
    window.removeEventListener('keydown', _onFirstGesture);
    window.removeEventListener('pointerdown', _onFirstGesture);
  }
  window.addEventListener('keydown', _onFirstGesture);
  window.addEventListener('pointerdown', _onFirstGesture);

  // ---- 遊戲事件 → 表現層回饋（音效/震動/提示）----
  let _lastImpact = -99;
  on('kill', ({ enemy, salvoMult }) => {
    screenShake(enemy.type === 'boss' ? 9 : enemy.type === 'pod' ? 5 : 2.5);
    sfx('explosion');
    if (salvoMult >= 2) showToast(`LOCK ×${salvoMult}`, '#ff8866');
  });
  on('hit', ({ enemy: e, src }) => {
    if (e.type === 'boss' && e.podsAlive > 0) { // 打在裝甲上：悶響（提示該打弱點）
      if (G.time - _lastImpact < 6) return;
      _lastImpact = G.time; sfx('armor'); return;
    }
    if (src === 'gun') { // 機砲：清脆的命中聲（節流 3 幀，10 發/秒仍聽得出連擊）
      if (G.time - _lastImpact < 3) return;
      _lastImpact = G.time; sfx('hitTick'); return;
    }
    if (G.time - _lastImpact < 6) return;
    _lastImpact = G.time; sfx('impact');
  });
  on('lock', n => sfx('lock', n));
  on('salvo', n => sfx('salvo', n));
  on('roll', () => sfx('roll'));
  on('podDestroyed', ({ boss, role }) => {
    if (role === 'catapult' && boss.catapults === 0) showToast('彈射器全毀！航母停止放飛機', '#ffcc33');
    else showToast(`弱點擊破！剩 ${boss.podsAlive}`, '#ffcc33');
  });
  on('coreExposed', () => { showToast('裝甲解除 — 核心暴露！', '#ff5544'); screenShake(5); });
  on('bossSpawn', () => {
    startMusic('boss', G.level);
    const bn = BOSS_NAMES[G.level - 1] || { name: 'BOSS', kind: '' };
    showToast(`⚠ ${bn.name}（${bn.kind}）— 先擊破發光弱點`, '#ff5544');
  });
  on('enrage', () => { screenShake(4); sfx('enrage'); setMusicIntensity(1); }); // 血條變黃 + 機身變紅在 bosses.js
  on('playerHit', () => sfx('hit'));                       // 扣命（護盾擋下不算）

  // 關卡完成回呼（waves.js 最後一波完成時呼叫）
  setLevelCompleteCallback((completedLevel) => {
    if (completedLevel >= TOTAL_LEVELS) {
      G.state = 'victory';
    } else {
      G.state = 'levelclear';
      clearTimer = 180; // 3s
    }
  });

  // 道具拾取 → 提示（main.js 註冊，避免 powerups↔ui 循環 import）
  setPickupCallback(type => {
    const names = { power: '火力升級!', shield: '護盾!', cooldown: '冷卻減半!' };
    const colors = { power: '#44ff88', shield: '#44aaff', cooldown: '#ffcc44' };
    showToast(names[type] || '', colors[type] || '#fff');
    sfx('powerup');
  });

  // 重開遊戲（gameover 接關 / victory 全破重開）。
  // 接關（fresh=false）：保留 score/powerLevel/shield/level/combo，從死掉那關重開。
  // 全破（fresh=true）：分數續計（不歸零）、從第 1 關、火力/護盾/combo 重置。
  window.__restart = function (fresh) {
    G.state = 'playing';
    if (fresh) {
      // 全破重開：分數續計（第二輪），火力/護盾/combo/接關數重置
      G.powerLevel = 0;
      G.shield = false;
      G.combo = 0;
      G.comboTimer = 0;
      G.continues = 0;
    } else {
      // 接關：街機慣例分數歸零（高紀錄在 GAME OVER 當下已存）、火力 -1 級、combo 歸零
      G.continues++;
      if (CONTINUE.resetScore) G.score = 0;
      G.powerLevel = Math.max(0, G.powerLevel - 1);
      G.combo = 0;
      G.comboTimer = 0;
    }
    G.rapidBuff = 0; // 限時 buff 重置
    G.lives = 3;
    G.time = 0;
    G.pInvincible = 0;
    G.lockHeld = false;
    G.px = 0; G.py = 8; G.pz = 0;
    player.pos.set(0, 8, 0);
    resetPlayer();
    resetBullets();
    resetGun();
    resetEnemies();
    resetWaves(fresh ? 1 : G.level); // 接關：從當前關；全新：第 1 關
    resetParticles();
    resetPowerups();
    setEnvironmentLevel(getLevel());
    _prevLevel = 0; // 強制顯示本關 banner
  };

  // 推進下一關（levelclear 後 Enter/觸控/點擊）
  window.__advanceLevel = function () {
    if (G.state !== 'levelclear') return;
    G.state = 'playing';
    resetWaves(getLevel() + 1);
    setEnvironmentLevel(getLevel());
  };

  // debug：?debug=1 暴露狀態（沿用前作慣例）
  if (new URLSearchParams(location.search).has('debug')) {
    window.__G = G;
    window.__player = player;
    const bl = await import('./bullets.js');
    window.__findLock = bl.findLockTarget;
    window.__config = await import('./config.js');
    window.__audio = await import('./audio.js'); // getMusicState() / getAudioState()
    window.__aim = (await import('./gun.js')).getAimPoint; // 準星位置（測試準星連動）
    window.__resetWaves = resetWaves;
    window.__jumpWave = debugJumpWave;
    window.__setEnvLevel = setEnvironmentLevel;
    window.__fire = bl.fireBullet;
    window.__updateLock = bl.updateLock;
    const ts = await import('./three-setup.js');
    window.__scene = ts.scene;
    window.__renderer = ts.renderer;
    const en = await import('./enemies.js');
    window.__spawnEnemy = en.spawnEnemy;
    window.__killEnemy = en.killEnemy;
    const pu = await import('./powerups.js');
    window.__spawnPU = pu.spawnPowerup;
  }
}

init();