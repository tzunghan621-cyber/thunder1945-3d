// ============================================================
//  ui.js — HUD + 選單/過關/GameOver overlay + 震動/閃白/toast（DOM，疊在 WebGL 之上）。
//  畫面文字（操作說明、劇情）都在這裡；關卡/boss 名稱在 config.js。
// ============================================================
import { G, comboMult } from './game.js';
import { getWave, getLevel, getWaveTotal } from './waves.js';
import { LEVEL_NAMES, BOSS_NAMES, STORY, LOCK } from './config.js';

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
  if (_flashT > 0) {
    _flashT -= dt;
    flashEl.style.opacity = String(Math.max(0, _flashT / 12) * 0.45);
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

const pauseBtn = document.getElementById('pause');
export function updateUI() {
  if (pauseBtn) { // 只在遊戲中顯示；暫停時變播放鍵
    pauseBtn.style.display = G.state === 'playing' ? 'block' : 'none';
    const icon = G.paused ? '▶' : 'Ⅱ';
    if (pauseBtn.textContent !== icon) pauseBtn.textContent = icon;
  }
  const maxLocks = LOCK.maxLocks[G.powerLevel];
  const lock = G.lockReload > 0 ? 'RELOAD' : G.lockHeld ? `LOCK ${G.locks.length}/${maxLocks}` : `MSL ×${maxLocks}`;
  const roll = G.rollCd > 0 ? 'ROLL ··' : 'ROLL ✓';
  const combo = G.combo >= 5 ? `  COMBO x${comboMult()}` : '';
  const pw = `  PW${G.powerLevel}`;
  const sh = G.shield ? ' SHIELD' : '';
  const rapid = G.rapidBuff > 0 ? ' RAPID' : '';
  hudEl.textContent =
    `SCORE ${G.score}${combo}\nLV${getLevel()} WAVE ${getWave()}/${getWaveTotal()}  LIVES ${Math.max(0, G.lives)}
${lock}  ${roll}${pw}${sh}${rapid}`;
  if (G.state === 'menu') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = `STORM STRIKE<br><span style="font-size:14px">風暴突擊</span><br><span style="font-size:13px;line-height:1.5">${STORY.tagline.replace('\n', '<br>')}</span><br><span style="font-size:14px">觸控 / Enter 開始</span><br><span style="font-size:12px;line-height:1.6">機砲自動射擊——開飛機對準敵機<br>鍵盤：方向鍵移動・<b>按住空白鍵</b>掃過敵機鎖定、<b>放開齊射</b>・Shift 翻滾閃避・M 音樂<br>觸控：左搖桿移動・右半屏<b>按住鎖定／放開齊射</b>・右半屏輕點翻滾<br>一次齊射擊落越多，分數倍率越高</span>`;
  } else if (G.state === 'levelclear') {
    menuEl.style.display = 'block';
    const nextName = LEVEL_NAMES[getLevel()] || '';
    const nextBoss = BOSS_NAMES[getLevel()] || null;
    const bossLine = nextBoss ? `BOSS：${nextBoss.name}（${nextBoss.kind}）<br>` : '';
    menuEl.innerHTML = `LEVEL ${getLevel()} CLEAR!<br><span style="font-size:14px">SCORE ${G.score}<br>下一關：${getLevel() + 1} ${nextName}<br>${bossLine}觸控 / Enter 進入</span>`;
  } else if (G.state === 'victory') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = `🎉 ALL CLEAR!<br><span style="font-size:14px">天穹核心擊破・${STORY.enemy}瓦解<br>SCORE ${G.score}（最高 ${Math.max(G.highScore, G.score)}）<br>觸控 / Enter 重新開始</span>`;
  } else if (G.state === 'gameover') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = `GAME OVER<br><span style="font-size:14px">${STORY.player}中彈<br>SCORE ${G.score}（最高 ${Math.max(G.highScore, G.score)}）<br>觸控 / Enter 接關（第 ${G.level} 關 ${LEVEL_NAMES[G.level - 1] || ''}）<br><span style="font-size:12px;opacity:0.8">接關：分數歸零、火力 -1</span></span>`;
  } else if (G.paused) {
    menuEl.style.display = 'block';
    menuEl.innerHTML = 'PAUSED<br><span style="font-size:14px">按 P、點畫面或 ▶ 繼續</span>';
  } else {
    menuEl.style.display = 'none';
  }
}