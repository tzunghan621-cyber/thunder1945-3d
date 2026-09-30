// ============================================================
//  ui.js — HUD + 選單 overlay（DOM，2D 疊在 WebGL 之上）。
//  M1 最小集：HUD（分數/命數/火力）+ 選單提示。完整選單 M3+。
// ============================================================
import { G } from './game.js';

const hudEl = document.getElementById('hud');
const menuEl = document.getElementById('menu');

export function updateUI() {
  const cd = G.pShootTimer > 0 ? 'CD' : 'RDY';
  hudEl.textContent =
    `SCORE ${G.score}\nLIVES ${Math.max(0, G.lives)}  MISSILE ${cd}`;
  if (G.state === 'menu') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = '雷電1945 3D<br><span style="font-size:14px">M2.6 飛彈式 — 觸控 / Enter 開始<br>左搖桿移動・空白鍵/觸右半屏發射導引飛彈</span>';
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