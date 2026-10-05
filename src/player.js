// ============================================================
//  player.js — 玩家機（3D）。
//  模型抽象層：buildFighter() 回傳程序化幾何 Object3D；
//  之後換 GLTF 只改此處（getMesh() 回傳 GLTFLoader 載入的 Object3D），
//  遊戲邏輯（移動/碰撞）只依賴 pos + hitbox，不碰視覺模型。
// ============================================================
import * as THREE from 'three';
import { G } from './game.js';
import { PLAYER } from './config.js';
import { getMoveVector } from './input.js';
import { scene } from './three-setup.js';
import { fireBullet, clearVolleyLocks } from './bullets.js';

// ---- 程序化幾何：二戰戰機（fuselage + 機翼 + 尾翼），朝 +z（前方）----
function buildFighter() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5a6e4a, roughness: 0.6, metalness: 0.2 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x4a5e3a, roughness: 0.6, metalness: 0.2 });

  // 機身（沿 z 軸，nose 朝 +z）
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 3.2), bodyMat);
  g.add(fuselage);
  // 機頭（cone 朝 +z）
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 12), bodyMat);
  nose.rotation.x = Math.PI / 2; // cone 預設朝 +y，旋轉朝 +z
  nose.position.z = 2.2;
  g.add(nose);
  // 機翼（左右）
  const wingGeo = new THREE.BoxGeometry(4.5, 0.12, 1.1);
  const wing = new THREE.Mesh(wingGeo, wingMat);
  wing.position.set(0, 0, 0.2);
  g.add(wing);
  // 尾翼（垂直）
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.9), wingMat);
  tail.position.set(0, 0.4, -1.4);
  g.add(tail);
  // 水平尾翼
  const htail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.7), wingMat);
  htail.position.set(0, 0, -1.5);
  g.add(htail);
  return g;
}

// ---- 玩家模型（可替換層）----
export const playerModel = {
  group: buildFighter(),
  getMesh() { return this.group; }, // 未來：回傳 GLTFLoader 載入的 Object3D
};
scene.add(playerModel.group);

// ---- 玩家狀態（世界座標）----
export const player = {
  pos: new THREE.Vector3(G.px, G.py, G.pz),
  hitboxRadius: PLAYER.hitboxRadius,
};

// 慣性速度（飛機 banking 感：不會瞬間全速/急停）
const _vel = { x: 0, y: 0 };
// 擊退位移（受擊時朝離開擊點方向推、快速衰減；獨立於 _vel，避免被慣性放大漂移）
const _knock = { x: 0, y: 0 };

/** 讀輸入並移動玩家機（x/y 平面，z 固定）。dt 為幀單位。
 *  慣性：速度朝「輸入方向×最大速度」lerp，模擬飛機加速/減速/ banking。 */
export function updatePlayer(dt) {
  const mv = getMoveVector();
  const tx = mv.x * PLAYER.speed;
  const ty = mv.y * PLAYER.speed;
  const k = 1 - Math.pow(1 - PLAYER.inertia, dt); // 幀率無關的 lerp 係數
  _vel.x += (tx - _vel.x) * k;
  _vel.y += (ty - _vel.y) * k;
  player.pos.x += _vel.x * dt + _knock.x * dt;
  player.pos.y += _vel.y * dt + _knock.y * dt;
  // 擊退快速衰減（~0.3s 消失）
  const kd = Math.pow(0.85, dt);
  _knock.x *= kd; _knock.y *= kd;
  player.pos.x = Math.max(PLAYER.bounds.xMin, Math.min(PLAYER.bounds.xMax, player.pos.x));
  player.pos.y = Math.max(PLAYER.bounds.yMin, Math.min(PLAYER.bounds.yMax, player.pos.y));
  player.pos.z = PLAYER.z; // 鎖 z

  // 同步回 G（供 HUD / 碰撞 / 子彈使用）
  G.px = player.pos.x; G.py = player.pos.y; G.pz = player.pos.z;

  // 視覺模型跟隨 + banking（移動時機身傾斜，飛機感）
  playerModel.group.position.copy(player.pos);
  playerModel.group.rotation.z = -_vel.x * 0.35; // 左移右傾
  playerModel.group.rotation.x = _vel.y * 0.25;  // 上升機頭微抬
}

// ---- 射擊（飛彈式：手動發射 + 冷卻 + 多發時間差隊列）----
// 觸發來源：空白鍵 / 觸控右半屏。冷卻中不發。
// 多發時每發隔 4 幀（時間差，不疊一起）+ 每發鎖不同目標（bullets._volleyLocks）。
const VOLLEY_GAP = 4; // 發射間隔（幀）
let _volley = { left: 0, timer: 0 };

export function tryFireMissile() {
  if (G.pShootTimer > 0) return false;
  clearVolleyLocks();
  _volley.left = 1 + G.powerLevel; // 火力等級 → 1/2/3/4 發
  _volley.timer = 0;
  // 冷卻：base - 火力等級*每級減少；cooldownBuff 期間再減半
  let cd = PLAYER.missileCooldown - G.powerLevel * PLAYER.cooldownPerLevel;
  if (G.cooldownBuff > 0) cd *= 0.5;
  G.pShootTimer = Math.max(0.2, cd);
  return true;
}

/** 每幀：冷卻倒數 + 發射隊列 + 無敵閃爍。dt 為幀單位。 */
export function updatePlayerTimers(dt) {
  if (G.pShootTimer > 0) G.pShootTimer -= dt;
  if (G.cooldownBuff > 0) G.cooldownBuff -= dt;
  // 受擊紅閃（機身材質疊紅，衰減回原色）
  if (_hitFlash > 0) {
    _hitFlash -= dt;
    const t = Math.max(0, _hitFlash / 12);
    for (const { mat, orig } of _bodyMats) mat.color.copy(orig).lerp(_hitRed, t * 0.8);
    if (_hitFlash <= 0) for (const { mat, orig } of _bodyMats) mat.color.copy(orig);
  }
  // 發射隊列：時間差逐發（x 偏移左右分佈）
  if (_volley.left > 0) {
    _volley.timer -= dt;
    if (_volley.timer <= 0) {
      const off = (1 - _volley.left) * 0.6; // 單側散開：4發 -1.8,-1.2,-0.6,0（left 遞減）
      fireBullet(off);
      _volley.left--;
      _volley.timer = VOLLEY_GAP;
    }
  }
  if (G.pInvincible > 0) {
    G.pInvincible -= dt;
    playerModel.group.visible = Math.floor(G.pInvincible / 4) % 2 === 0;
  } else {
    playerModel.group.visible = true;
  }
}

// ---- 受擊回饋：機身紅閃 + 擊退（collisions.js 呼叫）----
let _hitFlash = 0;
const _hitRed = new THREE.Color(0xff3322);
const _bodyMats = [];
playerModel.group.traverse(o => { if (o.isMesh) _bodyMats.push({ mat: o.material, orig: o.material.color.clone() }); });

/** 受擊：朝離開擊點方向擊退（x/y 平面）+ 機身紅閃。 */
export function playerHitFeedback(sx, sy) {
  const dx = player.pos.x - sx, dy = player.pos.y - sy;
  const d = Math.hypot(dx, dy) || 1;
  _knock.x = (dx / d) * 0.75;
  _knock.y = (dy / d) * 0.75;
  _hitFlash = 12;
}

/** 重開時重置玩家視覺 + 發射隊列（main.js 呼叫）。 */
export function resetPlayer() {
  playerModel.group.visible = true;
  playerModel.group.rotation.set(0, 0, 0);
  _vel.x = 0; _vel.y = 0;
  _knock.x = 0; _knock.y = 0;
  _volley.left = 0;
  _volley.timer = 0;
  _hitFlash = 0;
  for (const { mat, orig } of _bodyMats) mat.color.copy(orig);
}