// ============================================================
//  fx.js — 發光點精靈（GPU Points，M11）。
//  敵彈、爆炸、火花、引擎噴焰全部走 Points：每一層 1 次 draw call，
//  不論畫面上有多少顆。取代原本「每顆子彈/粒子一個 Mesh」（爆炸時最多 64+ draw call）。
//  加法混合：顏色越暗越透明，淡出只要把顏色乘小，不需要 per-point alpha。
// ============================================================
import * as THREE from 'three';
import { scene } from './three-setup.js';

// 柔邊光點貼圖（中心白熱 → 外圈透明），canvas 產生，無外部資源
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.55, 'rgba(255,255,255,0.25)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const TEX = glowTexture();

const VERT = `
  attribute float size;
  attribute vec3 color;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // 貼近鏡頭（飛過玩家身邊的敵機噴焰/子彈）淡出：不然會放大成滿版光斑
    vColor = color * smoothstep(4.0, 14.0, -mv.z);
    gl_PointSize = size * uScale / max(-mv.z, 0.1);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  uniform sampler2D uTex;
  varying vec3 vColor;
  void main() {
    vec4 t = texture2D(uTex, gl_PointCoord);
    gl_FragColor = vec4(vColor * t.rgb * t.a, 1.0);
  }`;

const layers = [];

/** 建一層發光點（max 顆）。每幀：layer.begin() → layer.add(...) × N → 自動在 flushFx() 上傳。 */
export function createGlowLayer(max, { depthTest = true } = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: TEX }, uScale: { value: 300 } },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, depthTest,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  scene.add(pts);
  let n = 0;
  const layer = {
    begin() { n = 0; },
    /** 加一顆：位置、顏色（0xRRGGBB 或 r,g,b 0-1）、世界尺寸、亮度倍率。 */
    add(x, y, z, hex, s, k = 1) {
      if (n >= max) return;
      const i3 = n * 3;
      pos[i3] = x; pos[i3 + 1] = y; pos[i3 + 2] = z;
      col[i3] = ((hex >> 16) & 255) / 255 * k;
      col[i3 + 1] = ((hex >> 8) & 255) / 255 * k;
      col[i3 + 2] = (hex & 255) / 255 * k;
      size[n] = s;
      n++;
    },
    flush() {
      geo.setDrawRange(0, n);
      if (n) {
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        geo.attributes.size.needsUpdate = true;
      }
    },
    material: mat,
  };
  layers.push(layer);
  return layer;
}

/** 視窗高度變了要更新點大小換算（gl_PointSize 是像素）。 */
export function setFxViewport(heightPx, fovDeg) {
  const s = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
  for (const l of layers) l.material.uniforms.uScale.value = s;
}

/** 每幀渲染前呼叫：上傳所有層。 */
export function flushFx() { for (const l of layers) l.flush(); }
