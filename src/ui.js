// ============================================================
//  ui.js — HUD + 選單 overlay（DOM，2D 疊在 WebGL 之上）。
// ============================================================
import { G, comboMult } from './game.js';
import { getWave } from './waves.js';

const hudEl = document.getElementById('hud');
const menuEl = document.getElementById('menu');

export function updateUI() {
  const cd = G.pShootTimer > 0 ? 'CD' : 'RDY';
  const combo = G.combo >= 5 ? `  COMBO x${comboMult()}` : '';
  const pw = G.powerLevel > 0 ? `  PW${G.powerLevel}` : '';
  const sh = G.shield ? ' SHIELD' : '';
  hudEl.textContent =
    `SCORE ${G.score}${combo}\nLIVES ${Math.max(0, G.lives)}  WAVE ${getWave()}  MISSILE ${cd}${pw}${sh}`;
  if (G.state === 'menu') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = '雷電1945 3D<br><span style="font-size:14px">觸控 / Enter 開始<br>左搖桿移動・空白鍵/觸右半屏發射導引飛彈</span>';
  } else if (G.state === 'levelclear') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = 'LEVEL CLEAR!<br><span style="font-size:14px">SCORE ' + G.score + '<br>下一波即將開始…</span>';
  } else if (G.state === 'gameover') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = `GAME OVER<br><span style="font-size:14px">SCORE ${G.score}（最高 ${Math.max(G.highScore, G.score)}）<br>觸控 / Enter 重開</span>`;
  } else if (G.paused) {
    menuEl.style.display = 'block';
    menuEl.innerHTML = 'PAUSED<br><span style="font-size:14px">按 P 繼續</span>';
  } else {
    menuEl.style.display = 'none';
  }
}