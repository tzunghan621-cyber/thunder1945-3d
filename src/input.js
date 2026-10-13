// ============================================================
//  input.js — 鍵盤 + 觸控（WASD/方向鍵 + 浮動搖桿）。
//  鍵盤：WASD/方向鍵移動、空白鍵（或 J）按住鎖定/放開齊射、Shift（或 K）翻滾、
//        Enter 開始/重開、P/Esc 暫停、M 音樂開關。機砲常駐自動射擊。
//  觸控：左半屏浮動搖桿移動；右半屏按住 = 鎖定、放開 = 齊射；
//        右半屏輕點（< INPUT.tapMs）= 翻滾（期間順手鎖到的取消，不齊射）。選單/暫停/GameOver 觸控即操作。
// ============================================================
import { G } from './game.js';
import { pauseAudio, toggleMusic, isMusicOn } from './audio.js';
import { INPUT } from './config.js';

// 測試模式：?test=1&debug=1 按數字鍵生成各型敵機（1-9 一般敵機、0 = 當關 boss）
const TEST_MODE = new URLSearchParams(location.search).has('test');
const TEST_TYPES = ['strafe', 'diver', 'weaver', 'sweeper', 'kamikaze', 'drone', 'missile', 'gunship', 'turret', 'boss'];

const JOY_RADIUS = INPUT.joyRadius;

// ---- 輸入 flag（遊戲邏輯每幀讀）----
// G.lockHeld：鎖定鍵按住中（bullets.js updateLock 讀，放開即齊射）
// G.rollQueued：翻滾請求（player.js 消耗）
// 用 flag 而非直接 import player.js，避免循環 import。
const isLockKey = k => k === ' ' || k === 'j' || k === 'J';
const isRollKey = k => k === 'Shift' || k === 'k' || k === 'K';

window.addEventListener('keydown', e => {
  G.keys[e.key] = true;
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  // 測試模式：1-6 生成各型敵機（需 ?debug=1 暴露 __spawnEnemy）
  if (TEST_MODE && G.state === 'playing' && window.__spawnEnemy) {
    const idx = '1234567890'.indexOf(e.key);
    if (idx >= 0) window.__spawnEnemy(TEST_TYPES[idx]);
  }
  if (e.key === 'Enter' && G.state === 'menu') { G.state = 'playing'; }
  if (e.key === 'Enter' && G.state === 'levelclear') { if (window.__advanceLevel) window.__advanceLevel(); }
  if (e.key === 'Enter' && (G.state === 'gameover' || G.state === 'victory')) { if (window.__restart) window.__restart(G.state === 'victory'); }
  if (G.state === 'playing' && !G.paused && !e.repeat) {
    if (isLockKey(e.key)) G.lockHeld = true;
    if (isRollKey(e.key)) G.rollQueued = true;
  }
  if ((e.key === 'm' || e.key === 'M') && !e.repeat) setMusicButton(toggleMusic());
  if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (G.state === 'playing' || G.paused)) {
    G.paused = !G.paused;
  }
});
window.addEventListener('keyup', e => {
  G.keys[e.key] = false;
  if (isLockKey(e.key)) G.lockHeld = false;
});

// ---- 音樂開關按鈕（右上角；觸控玩家沒有 M 鍵）----
const musicBtn = document.getElementById('music');
function setMusicButton(on) {
  if (!musicBtn) return;
  musicBtn.style.textDecoration = on ? 'none' : 'line-through';
  musicBtn.style.opacity = on ? '0.8' : '0.4';
}
if (musicBtn) {
  setMusicButton(isMusicOn());
  musicBtn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); setMusicButton(toggleMusic()); });
}

// ---- 暫停按鈕（右上角；觸控玩家沒有 P 鍵）。圖示由 ui.js 每幀依狀態更新 ----
const pauseBtn = document.getElementById('pause');
if (pauseBtn) pauseBtn.addEventListener('pointerdown', e => {
  e.stopPropagation(); e.preventDefault();
  if (G.state === 'playing') { G.paused = !G.paused; G.lockHeld = false; }
});

// 失焦/切離暫停。直接調 pauseAudio()：切離/收掉瀏覽器時 rAF 停跳、main.js 迴圈的
// 暫停偵測不會執行，若不在此直接凍結 AudioContext，BGM 會照播。
function pauseOnHide() {
  G.lockHeld = false; // 失焦時 keyup 收不到 → 不清會卡在「按住鎖定」
  for (const k in G.keys) G.keys[k] = false;
  if (G.state === 'playing' && !G.paused) { G.paused = true; pauseAudio(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnHide(); });
window.addEventListener('pagehide', pauseOnHide);
window.addEventListener('blur', pauseOnHide);

// ---- 觸控：左半屏浮動搖桿移動、右半屏發射 ----
const canvas = document.getElementById('game');
function toScreen(evt) { return { x: evt.clientX, y: evt.clientY }; }

const _lockTouch = { id: null, t0: 0 };
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    // 選單/暫停畫面：觸控即開始/繼續（手機無鍵盤 Enter）
    if (G.state === 'menu') { G.state = 'playing'; continue; }
    if (G.state === 'levelclear') { if (window.__advanceLevel) window.__advanceLevel(); continue; }
    if (G.state === 'gameover' || G.state === 'victory') { if (window.__restart) window.__restart(G.state === 'victory'); continue; }
    if (G.paused) { G.paused = false; continue; }
    const { x, y } = toScreen(t);
    if (x < window.innerWidth / 2) {
      G.joy.active = true; G.joy.id = t.identifier;
      G.joy.bx = x; G.joy.by = y; G.joy.dx = 0; G.joy.dy = 0;
    } else if (_lockTouch.id === null) {
      // 右半屏：按住 = 鎖定（放開齊射）；輕點 = 翻滾（touchend 判定）
      _lockTouch.id = t.identifier;
      _lockTouch.t0 = e.timeStamp; // 用事件產生時間（主執行緒忙時事件會排隊，performance.now() 會把輕點量成長按）
      G.lockHeld = true;
    }
  }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === G.joy.id && G.joy.active) {
      const { x, y } = toScreen(t);
      let dx = x - G.joy.bx, dy = y - G.joy.by;
      const mag = Math.hypot(dx, dy);
      if (mag > JOY_RADIUS) { dx = dx / mag * JOY_RADIUS; dy = dy / mag * JOY_RADIUS; }
      G.joy.dx = dx; G.joy.dy = dy;
    }
  }
}, { passive: false });
canvas.addEventListener('touchend', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === G.joy.id) {
      G.joy.active = false; G.joy.id = null; G.joy.dx = 0; G.joy.dy = 0;
    }
    if (t.identifier === _lockTouch.id) {
      if (e.timeStamp - _lockTouch.t0 < INPUT.tapMs) {
        G.locks.length = 0; // 輕點的意圖是翻滾：丟掉這 0.18s 內順手鎖到的，不齊射
        G.rollQueued = true;
      }
      _lockTouch.id = null;
      G.lockHeld = false;
    }
  }
}, { passive: false });
canvas.addEventListener('touchcancel', () => {
  G.joy.active = false; G.joy.id = null; G.joy.dx = 0; G.joy.dy = 0;
  _lockTouch.id = null; G.lockHeld = false;
}, { passive: false });

// 滑鼠點擊：選單/暫停畫面即開始/繼續；gameover 即重開
canvas.addEventListener('click', () => {
  if (G.state === 'menu') G.state = 'playing';
  else if (G.state === 'levelclear') { if (window.__advanceLevel) window.__advanceLevel(); }
  else if (G.paused) G.paused = false;
  else if (G.state === 'gameover' || G.state === 'victory') { if (window.__restart) window.__restart(G.state === 'victory'); }
});

/** 回傳正規化移動向量 {x, y}（鍵盤 + 觸控搖桿合成）。
 *  注意：chase cam 在 -z 往前看，螢幕右 = 世界 -x，所以 x 要反號。 */
export function getMoveVector() {
  let dx = 0, dy = 0;
  if (G.keys['ArrowLeft'] || G.keys['a']) dx = 1;    // 螢幕左 = 世界 +x
  if (G.keys['ArrowRight'] || G.keys['d']) dx = -1;  // 螢幕右 = 世界 -x
  if (G.keys['ArrowUp'] || G.keys['w']) dy = 1;
  if (G.keys['ArrowDown'] || G.keys['s']) dy = -1;
  // 觸控搖桿：拖曳向量即移動向量
  const j = G.joy;
  if (j.active) {
    const mag = Math.hypot(j.dx, j.dy);
    if (mag > 4) { dx = -j.dx / mag; dy = -j.dy / mag; } // 螢幕 x 反號、y 向下→世界向上
  }
  const m = Math.hypot(dx, dy);
  if (m > 1) { dx /= m; dy /= m; }
  return { x: dx, y: dy };
}