// ============================================================
//  particles.js — 爆炸 / 火花 / 煙（M11：GPU Points，1~2 次 draw call）。
//  原本 64 個小球 Mesh 各自一個材質（爆炸時最多 64 draw call）；
//  改成資料陣列 + 每幀灌進發光點層。加法混合下「顏色變暗 = 變透明」，淡出零成本。
//  爆炸 = 閃光（大、短）+ 火球碎片（亮黃/主色，淡出）；big = boss/弱點用的大爆炸。
// ============================================================
import { createGlowLayer } from './fx.js';

const MAX = 320;
const parts = []; // { x,y,z, vx,vy,vz, life, max, color, size, grow, drag }
const fire = createGlowLayer(MAX);

function push(p) {
  if (parts.length >= MAX) parts.shift(); // 滿了丟最舊的
  parts.push(p);
}

/** 爆炸：閃光 + 火球碎片。color = 主色。big = boss/弱點等大爆炸。 */
export function spawnExplosion(x, y, z, color, big = false) {
  const k = big ? 2.2 : 1;
  push({ x, y, z, vx: 0, vy: 0, vz: 0, life: 10, max: 10, color: 0xfff2d0, size: 7 * k, grow: 0.6 * k, drag: 1 });
  const n = big ? 30 : 16;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * Math.PI;
    const sp = (0.25 + Math.random() * 0.7) * k;
    push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp + 0.1, vz: Math.sin(a) * Math.cos(e) * sp,
      life: 18 + Math.random() * 18, max: 36,
      color: Math.random() < 0.4 ? 0xffd27a : color,
      size: (1.2 + Math.random() * 1.6) * k, grow: 0.04, drag: 0.94,
    });
  }
}

/** 命中火花：短命亮點。n = 顆數、size = 大小、vz = 往 z 的偏移速度（負 = 朝玩家噴，從機尾看得到）。 */
export function spawnHitSpark(x, y, z, color = 0xffdd66, n = 5, size = 0.7, vz = 0) {
  if (size > 0.9) push({ x, y, z, vx: 0, vy: 0, vz: 0, life: 4, max: 4, color: 0xffffff, size: size * 2.6, grow: 0.3, drag: 1 }); // 命中閃光
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.25 + Math.random() * 0.5;
    push({ x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (Math.random() - 0.5) * sp + vz,
      life: 8 + Math.random() * 6, max: 14, color, size, grow: 0, drag: 0.9 });
  }
}

/** 更新 + 重建發光點。dt 為幀單位。 */
export function updateParticles(dt) {
  fire.begin();
  const drag = (d) => Math.pow(d, dt);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    const dr = drag(p.drag);
    p.vx *= dr; p.vy *= dr; p.vz *= dr;
    p.vy -= 0.008 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt - 0.4 * dt; // 跟世界一起往後飄（前進感）
    p.size += p.grow * dt;
    const t = p.life / p.max;
    fire.add(p.x, p.y, p.z, p.color, p.size, t * t * 1.4);
  }
}

/** 重置。 */
export function resetParticles() { parts.length = 0; fire.begin(); }
