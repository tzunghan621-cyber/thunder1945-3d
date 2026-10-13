// ============================================================
//  engineGlow.js — 引擎噴焰 / 飛彈尾焰（M11，發光點 1 次 draw call）。
//  每幀依模型目前姿態算噴口世界座標（localToWorld）→ 灌進發光點層。
//  玩家：雙發後燃器，移動/翻滾時變亮變長；敵機：依型別噴口；
//  玩家飛彈：彈頭白熱點；敵方飛彈：橘紅尾焰（遠處就看得到追來）。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { createGlowLayer } from './fx.js';
import { PLAYER_ENGINES, ENEMY_ENGINES } from './models.js';
import { playerModel } from './player.js';

const layer = createGlowLayer(400);
const _v = new THREE.Vector3();
let t = 0;

/** 每幀呼叫（draw 階段，暫停時也畫：畫面不會少一塊）。 */
export function updateEngineGlow(dt) {
  t += dt;
  layer.begin();
  // 玩家：雙發，每個噴口三點（核心 + 焰身 + 尾暈），閃爍
  if (playerModel.group.visible && (G.state === 'playing' || G.state === 'levelclear')) {
    const boost = G.rollT > 0 ? 1.6 : 1; // 翻滾時後燃器全開
    for (const [x, y, z] of PLAYER_ENGINES) {
      const f = 0.85 + Math.sin(t * 1.7 + x * 9) * 0.1 + Math.random() * 0.08;
      _v.set(x, y, z); playerModel.group.localToWorld(_v);
      layer.add(_v.x, _v.y, _v.z, 0xfff0d0, 0.9 * f, 1.2);
      _v.set(x, y, z - 0.7 * boost); playerModel.group.localToWorld(_v);
      layer.add(_v.x, _v.y, _v.z, 0xff8a30, 1.4 * f * boost, 0.9);
      _v.set(x, y, z - 1.6 * boost); playerModel.group.localToWorld(_v);
      layer.add(_v.x, _v.y, _v.z, 0x5070ff, 1.6 * f, 0.35);
    }
  }
  // 敵機受擊閃白（敵機共用材質無法逐架染色 → 疊一個白熱光點）
  for (const e of G.enemies) {
    if (e.hitFlash > 0 && e.type !== 'boss') layer.add(e.pos.x, e.pos.y, e.pos.z - e.radius * 0.3, 0xffffff, (e.radius + 0.6) * 2.2 * (e.hitFlash / 7), 0.9);
  }
  // 敵機噴口
  for (const e of G.enemies) {
    const list = ENEMY_ENGINES[e.type];
    if (!list || !list.length) continue;
    for (const [x, y, z] of list) {
      _v.set(x, y, z); e.mesh.localToWorld(_v);
      layer.add(_v.x, _v.y, _v.z, 0xff6a30, 1.3, 0.8 + Math.random() * 0.2);
    }
  }
  // 玩家導引飛彈：彈頭白熱
  for (const b of G.bullets) layer.add(b.pos.x, b.pos.y, b.pos.z, 0xffffe0, 1.4, 1);
  // 敵方導引飛彈：尾焰 + 彈頭紅點
  for (const b of G.enemyMissiles) {
    _v.copy(b.vel).normalize();
    layer.add(b.pos.x - _v.x * 1.2, b.pos.y - _v.y * 1.2, b.pos.z - _v.z * 1.2, 0xff7a20, 2.2, 0.9);
    layer.add(b.pos.x, b.pos.y, b.pos.z, 0xff2020, 1.0, 1);
  }
}
