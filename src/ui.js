// ============================================================
//  ui.js — HUD + 選單 overlay（DOM，2D 疊在 WebGL 之上）。
// ============================================================
import { G, comboMult } from './game.js';
import { getWave, getLevel, getWaveTotal, TOTAL_LEVELS } from './waves.js';
import { LEVEL_NAMES } from './config.js';

const hudEl = document.getElementById('hud');
const menuEl = document.getElementById('menu');
const flashEl = document.getElementById('flash');
const toastEl = document.getElementById('toast');

// ---- 關卡 banner（切關時大字顯示 2s）----
let _bannerT = 0;
export function showLevelBanner(level) {
  const name = LEVEL_NAMES[level - 1] || '';
  toastEl.innerHTML = `<span style="font-size:34px;font-weight:bold">LEVEL ${level}</span><br><span style="font-size:22px">${name}</span>`;
  toastEl.style.color = '#fff';
  toastEl.style.opacity = '1';
  _bannerT = 120; // 2s
}

// ---- 特效 ----
let _shake = 0; // 屏幕震動強度（main.js draw 讀取，每幀衰減）
export function screenShake(amount) { _shake = Math.max(_shake, amount); }
export function tickShake(dt) { if (_shake > 0) _shake = Math.max(0, _shake - 0.5 * dt); }
export function getShake() {
  if (_shake <= 0) return { x: 0, y: 0 };
  return { x: (Math.random() - 0.5) * _shake, y: (Math.random() - 0.5) * _shake };
}

let _flashT = 0;
export function hitFlash(color = '#ff5544') {
  flashEl.style.background = color;
  flashEl.style.opacity = '0.45';
  _flashT = 12;
}
export function tickFlash(dt) {
  if (_enrageOn) return; // 狂暴警示優先
  if (_flashT > 0) {
    _flashT -= dt;
    flashEl.style.opacity = String(Math.max(0, _flashT / 12) * 0.45);
  }
}

// ---- boss 狂暴紅邊警示（螢幕內陰影脈動）----
let _enrageOn = false;
export function setEnrageWarning(on) {
  _enrageOn = on;
  if (on) {
    flashEl.style.background = 'radial-gradient(ellipse at center, transparent 55%, rgba(255,40,30,0.55) 100%)';
    flashEl.style.opacity = '1';
  } else if (_flashT <= 0) {
    flashEl.style.opacity = '0';
  }
}
export function tickEnrage(dt) {
  if (_enrageOn) {
    // 脈動（0.5~1.0）
    flashEl.style.opacity = String(0.55 + Math.sin(G.time * 0.2) * 0.45);
  }
}

let _toastT = 0;
export function showToast(text, color = '#fff') {
  if (_bannerT > 0) return; // banner 顯示中不覆蓋
  toastEl.textContent = text;
  toastEl.style.color = color;
  toastEl.style.opacity = '1';
  _toastT = 60;
}
export function tickToast(dt) {
  // banner 優先（切關大字），否則一般 toast
  if (_bannerT > 0) {
    _bannerT -= dt;
    if (_bannerT <= 0) toastEl.style.opacity = '0';
    return;
  }
  if (_toastT > 0) {
    _toastT -= dt;
    if (_toastT <= 0) toastEl.style.opacity = '0';
  }
}

export function updateUI() {
  const cd = G.pShootTimer > 0 ? 'CD' : 'RDY';
  const combo = G.combo >= 5 ? `  COMBO x${comboMult()}` : '';
  const pw = G.powerLevel > 0 ? `  PW${G.powerLevel}` : '';
  const sh = G.shield ? ' SHIELD' : '';
  hudEl.textContent =
    `SCORE ${G.score}${combo}\nLV${getLevel()} WAVE ${getWave()}/${getWaveTotal()}  LIVES ${Math.max(0, G.lives)}  MISSILE ${cd}${pw}${sh}`;
  if (G.state === 'menu') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = 'STORM STRIKE<br><span style="font-size:14px">風暴突擊</span><br><span style="font-size:14px">觸控 / Enter 開始<br>左搖桿移動・空白鍵/觸右半屏發射導引飛彈</span>';
  } else if (G.state === 'levelclear') {
    menuEl.style.display = 'block';
    const nextName = LEVEL_NAMES[getLevel()] || '';
    menuEl.innerHTML = `LEVEL ${getLevel()} CLEAR!<br><span style="font-size:14px">SCORE ${G.score}<br>下一關：${getLevel() + 1} ${nextName}<br>觸控 / Enter 進入</span>`;
  } else if (G.state === 'victory') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = `🎉 ALL CLEAR!<br><span style="font-size:14px">${TOTAL_LEVELS} 關全破！<br>SCORE ${G.score}（最高 ${Math.max(G.highScore, G.score)}）<br>觸控 / Enter 重新開始</span>`;
  } else if (G.state === 'gameover') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = `GAME OVER<br><span style="font-size:14px">SCORE ${G.score}（最高 ${Math.max(G.highScore, G.score)}）<br>觸控 / Enter 接關（第 ${G.level} 關 ${LEVEL_NAMES[G.level - 1] || ''}）</span>`;
  } else if (G.paused) {
    menuEl.style.display = 'block';
    menuEl.innerHTML = 'PAUSED<br><span style="font-size:14px">按 P 繼續</span>';
  } else {
    menuEl.style.display = 'none';
  }
}