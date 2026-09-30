// ============================================================
//  ui.js — HUD + 選單 overlay（DOM，2D 疊在 WebGL 之上）。
//  M1 最小集：HUD（分數/命數/火力）+ 選單提示。完整選單 M3+。
// ============================================================
import { G } from './game.js';

const hudEl = document.getElementById('hud');
const menuEl = document.getElementById('menu');

export function updateUI() {
  hudEl.textContent =
    `SCORE ${G.score}\nLIVES ${Math.max(0, G.lives)}  PWR ${G.pPowerLevel}`;
  if (G.state === 'menu') {
    menuEl.style.display = 'block';
    menuEl.innerHTML = '雷電1945 3D<br><span style="font-size:14px">M1 骨架 — 觸控 / Enter 開始<br>WASD / 方向鍵 / 左半屏搖桿 移動</span>';
  } else if (G.paused) {
    menuEl.style.display = 'block';
    menuEl.innerHTML = 'PAUSED<br><span style="font-size:14px">按 P 繼續</span>';
  } else {
    menuEl.style.display = 'none';
  }
}