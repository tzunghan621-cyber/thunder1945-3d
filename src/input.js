// ============================================================
//  input.js — 鍵盤 + 觸控（WASD/方向鍵 + 浮動搖桿）。
//  鍵盤：移動 + Enter 開始/重開 + 空白鍵發射 + P/Esc 暫停。
//  觸控：左半屏浮動搖桿移動、右半屏發射；選單/暫停/GameOver 觸控即操作。
// ============================================================
import { G } from './game.js';
import { pauseAudio } from './audio.js';

// 測試模式：?test=1&debug=1 按 1-6 生成各型敵機（strafe/diver/weaver/sweeper/kamikaze/boss）
const TEST_MODE = new URLSearchParams(location.search).has('test');
const TEST_TYPES = ['strafe', 'diver', 'weaver', 'sweeper', 'kamikaze', 'boss'];

const JOY_RADIUS = 60; // 觸控搖桿半徑（px）

// ---- 輸入 flag（main.js 每幀讀）----
// fireQueued：本幀有發射請求（空白鍵 / 觸右半屏），main.js 讀完清掉。
// 用 flag 而非直接 import player.js，避免循環 import。

window.addEventListener('keydown', e => {
  G.keys[e.key] = true;
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  // 測試模式：1-6 生成各型敵機（需 ?debug=1 暴露 __spawnEnemy）
  if (TEST_MODE && G.state === 'playing' && window.__spawnEnemy) {
    const idx = '123456'.indexOf(e.key);
    if (idx >= 0) window.__spawnEnemy(TEST_TYPES[idx]);
  }
  if (e.key === 'Enter' && G.state === 'menu') { G.state = 'playing'; }
  if (e.key === 'Enter' && G.state === 'levelclear') { if (window.__advanceLevel) window.__advanceLevel(); }
  if (e.key === 'Enter' && (G.state === 'gameover' || G.state === 'victory')) { if (window.__restart) window.__restart(G.state === 'victory'); }
  if (e.key === ' ' && G.state === 'playing' && !G.paused && !e.repeat) G.fireHeld = !G.fireHeld; // 連射切換（手遊式：按一次開、再按一次停；擋 auto-repeat 防長按連切）
  if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && (G.state === 'playing' || G.paused)) {
    G.paused = !G.paused;
  }
});
window.addEventListener('keyup', e => { G.keys[e.key] = false; });

// 失焦/切離暫停。直接調 pauseAudio()：切離/收掉瀏覽器時 rAF 停跳、main.js 迴圈的
// 暫停偵測不會執行，若不在此直接凍結 AudioContext，BGM 會照播。
function pauseOnHide() {
  if (G.state === 'playing' && !G.paused) { G.paused = true; pauseAudio(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseOnHide(); });
window.addEventListener('pagehide', pauseOnHide);
window.addEventListener('blur', pauseOnHide);

// ---- 觸控：左半屏浮動搖桿移動、右半屏發射 ----
const canvas = document.getElementById('game');
function toScreen(evt) { return { x: evt.clientX, y: evt.clientY }; }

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
    } else {
      // 右半屏：連射切換（手遊式：按一次開、再按一次停）
      G.fireHeld = !G.fireHeld;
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
  }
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