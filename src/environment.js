// ============================================================
//  environment.js — 環境（M11 重寫）：地面 shader、天空、雲、雨/閃電、各關場景道具。
//
//  效能原則（一般手機也要順）：
//  - 地面：波浪/法線/反光/格線全在 GPU（M11 前 CPU 每幀改 4225 個頂點）
//  - 天空：單一穹頂 shader（漸層 + 太陽 + 星星 + 閃電提亮），地平線色 = 霧色 → 無接縫
//  - 雲：Points 公告板 1 draw call；雨：LineSegments 1 draw call
//  - 道具：兩側連續排列循環捲動；每 CHUNK 長度同一側的所有道具合併成 ≤2 mesh（分段合併）
//
//  場景合理性（M11 檢討）：
//  L1 外海巡邏：白天外海、島嶼 + 浮標
//  L2 風暴走廊：大浪暴雨、兩側海蝕柱夾出「走廊」、低垂烏雲、閃電劈下
//  L3 港口接舷：平靜港灣、兩側碼頭（貨櫃/岸橋吊車/倉庫/繫泊貨輪）+ 燈塔；boss 航母在港內
//  L4 城市深處：黃昏運河、兩側堤岸 + 兩排高樓（窗燈）、高空跨河大橋；boss 轟炸機空襲城市
//  L5 天穹外環：要塞金屬甲板（不再是海）、兩側碉堡/尖塔、航道邊燈
//  L6 天穹核心：能量格網地板 + 星空、航道上的巨大能量環、遠方核心光暈（不再有海水/雲）
// ============================================================
import * as THREE from 'three';
import { scene, camera, hemi, sun, rim } from './three-setup.js';
import { WORLD } from './config.js';
import { mergeParts, assemble, glowMaterial } from './models.js';
import { createGlowLayer } from './fx.js';

// ---- 各關主題（新增關卡：THEMES 與 LAYOUTS 各加一筆）----
// ground: 0 海 / 1 平靜水面（港灣/運河）/ 2 金屬甲板 / 3 能量格網；wave = 浪高倍率；shadowY = 影子高度（略高於浪頭）
// sun = 畫面上太陽方向（天空圓盤/水面碎光/rim 光）；disc = 畫不畫太陽圓盤；stars = 星星亮度；grid = 甲板邊燈/格網顏色
const THEMES = [
  { // L1 外海巡邏（晴）
    top: 0x2f7fd6, horizon: 0xbfe3f5, fogNear: 90, fogFar: 320, deep: 0x0b3f63, sky: 0x8cc8ea,
    ground: 0, wave: 1.0, shadowY: 0.8, sun: [0.3, 0.22, 0.93], disc: 1, sunCol: 0xfff1d6, sunI: 2.4, hemiSky: 0xd8ecff, hemiGround: 0x1d4a66, hemiI: 1.1,
    cloud: 0xffffff, cloudOp: 0.85, clouds: 14, cloudY: 45, stars: 0, grid: 0x000000,
  },
  { // L2 風暴走廊
    top: 0x1b222c, horizon: 0x4a5866, fogNear: 50, fogFar: 230, deep: 0x07141e, sky: 0x3c4a58,
    ground: 0, wave: 2.4, shadowY: 1.8, sun: [-0.2, 0.3, 0.9], disc: 0, sunCol: 0xa8b8d0, sunI: 0.9, hemiSky: 0x8a9aae, hemiGround: 0x0c1820, hemiI: 1.0,
    cloud: 0x3a4450, cloudOp: 0.95, clouds: 22, cloudY: 30, stars: 0, grid: 0x000000,
  },
  { // L3 港口接舷（陰天午後）
    top: 0x4f7fa6, horizon: 0xb8c8d2, fogNear: 70, fogFar: 270, deep: 0x123a50, sky: 0x8aa8bc,
    ground: 1, wave: 0.45, shadowY: 0.45, sun: [0.45, 0.2, 0.87], disc: 1, sunCol: 0xffe4c0, sunI: 2.0, hemiSky: 0xd0e0ee, hemiGround: 0x2a3a40, hemiI: 1.05,
    cloud: 0xe6edf2, cloudOp: 0.8, clouds: 12, cloudY: 48, stars: 0, grid: 0x000000,
  },
  { // L4 城市深處（黃昏）
    top: 0x2a2850, horizon: 0xd8835a, fogNear: 60, fogFar: 240, deep: 0x0d1424, sky: 0x8a5a6a,
    ground: 1, wave: 0.18, shadowY: 0.25, sun: [-0.15, 0.06, 0.99], disc: 1, sunCol: 0xffa060, sunI: 2.2, hemiSky: 0xb08aa8, hemiGround: 0x1a1420, hemiI: 0.95,
    cloud: 0xc07a70, cloudOp: 0.7, clouds: 10, cloudY: 55, stars: 0.3, grid: 0x000000,
  },
  { // L5 天穹外環（高空夜，要塞甲板）
    top: 0x060a18, horizon: 0x2a3a5c, fogNear: 55, fogFar: 230, deep: 0x2a3038, sky: 0x3a4a68,
    ground: 2, wave: 0, shadowY: 0.08, sun: [0.3, 0.5, 0.8], disc: 0, sunCol: 0xb8c8ff, sunI: 1.5, hemiSky: 0x7a8ab8, hemiGround: 0x1a1e26, hemiI: 1.0,
    cloud: 0x2a3450, cloudOp: 0.0, clouds: 0, cloudY: 50, stars: 1, grid: 0xffb030,
  },
  { // L6 天穹核心（太空）
    top: 0x02030a, horizon: 0x1a0c2a, fogNear: 50, fogFar: 210, deep: 0x05040c, sky: 0x2a1040,
    ground: 3, wave: 0, shadowY: 0.08, sun: [0.0, 0.6, 0.8], disc: 0, sunCol: 0xd0a0ff, sunI: 1.3, hemiSky: 0x8a6ac8, hemiGround: 0x200a20, hemiI: 1.0,
    cloud: 0x000000, cloudOp: 0.0, clouds: 0, cloudY: 50, stars: 1, grid: 0xff3a6a,
  },
];

// ============================================================
//  地面（海/港灣/甲板/格網）— 單一 ShaderMaterial，波浪與法線在頂點 shader 解析計算
// ============================================================
const groundUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
  uTime: { value: 0 }, uScroll: { value: 0 }, uAmp: { value: 1 },
  uDeep: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uGrid: { value: new THREE.Color() }, uFlash: { value: 0 },
}]);
const groundMat = new THREE.ShaderMaterial({
  uniforms: groundUniforms, fog: true, defines: { MODE: 0 },
  vertexShader: `
    uniform float uTime, uScroll, uAmp;
    varying vec3 vWorld; varying vec3 vN; varying float vH;
    #include <fog_pars_vertex>
    // 4 個正弦疊加；回傳高度，grad 回傳偏導（解析法線，不必相鄰頂點）
    float waves(vec2 p, out vec2 g) {
      float t = uTime;
      float a1 = p.x * 0.05 + t,           s1 = sin(a1), c1 = cos(a1);
      float a2 = p.y * 0.03 + t * 0.7,     s2 = cos(a2), c2 = -sin(a2);
      float a3 = (p.x + p.y) * 0.02 + t * 1.3, s3 = sin(a3), c3 = cos(a3);
      float a4 = p.x * 0.21 - p.y * 0.17 + t * 2.1, s4 = sin(a4), c4 = cos(a4);
      g = vec2(0.015 * c1 + 0.003 * c3 + 0.0126 * c4,
               0.006 * c2 + 0.003 * c3 - 0.0102 * c4) * uAmp;
      return (s1 * 0.3 + s2 * 0.2 + s3 * 0.15 + s4 * 0.06) * uAmp;
    }
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec2 g = vec2(0.0);
      #if MODE < 2
      float h = waves(vec2(wp.x, wp.z + uScroll), g);
      #else
      float h = 0.0;
      #endif
      wp.y += h;
      vH = h;
      vN = normalize(vec3(-g.x, 1.0, -g.y));
      vWorld = wp.xyz;
      vec4 mvPosition = viewMatrix * wp;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform float uTime, uScroll, uAmp, uFlash;
    uniform vec3 uDeep, uSky, uSunDir, uSunCol, uGrid;
    varying vec3 vWorld; varying vec3 vN; varying float vH;
    #include <fog_pars_fragment>
    float gridLine(vec2 q, float w) { vec2 f = abs(fract(q) - 0.5); return smoothstep(0.5 - w, 0.5, max(f.x, f.y)); }
    void main() {
      vec3 V = normalize(cameraPosition - vWorld);
      vec3 col;
      // 模式用 #define MODE 編譯期分支（切關時重編）：執行期 uniform 分支在 SIMD/軟體渲染上常兩邊都算
      #if MODE < 2
        // 水面：菲涅耳（斜看反射天空、俯看透出深海色）+ 太陽高光 + 浪頭白沫
        vec3 N = normalize(vN);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        col = mix(uDeep, uSky, clamp(fres * 1.15, 0.0, 1.0));
        vec3 H = normalize(uSunDir + V);
        col += uSunCol * pow(max(dot(N, H), 0.0), MODE == 1 ? 420.0 : 300.0) * 1.6; // 窄而亮的太陽碎光
        #if MODE == 0
        col += vec3(0.85) * smoothstep(0.32, 0.6, vH / max(uAmp, 0.01)) * 0.22; // 浪頭白沫（只有外海）
        #endif
      #elif MODE == 2
        // 要塞甲板：金屬面板 + 接縫（隨世界捲動）+ 航道邊警示條 + 邊燈
        vec2 q = vec2(vWorld.x, vWorld.z + uScroll);
        float seam = gridLine(q / vec2(8.0, 12.0), 0.025);
        float panel = fract(sin(dot(floor(q / vec2(8.0, 12.0)), vec2(12.9898, 78.233))) * 43758.5453);
        col = uDeep * (0.8 + panel * 0.35) * (1.0 - seam * 0.55);
        float ax = abs(vWorld.x);
        float hazard = step(31.0, ax) * step(ax, 34.0) * step(0.5, fract((vWorld.x + q.y) * 0.18));
        col = mix(col, vec3(0.75, 0.55, 0.08), hazard * 0.85);
        float lamp = (1.0 - smoothstep(0.0, 0.35, abs(ax - 30.0))) * step(0.6, fract(q.y / 10.0));
        col += uGrid * lamp * 2.5;
        vec3 H = normalize(uSunDir + V);
        col += uSunCol * pow(max(H.y, 0.0), 220.0) * 0.18;
      #else
        // 能量格網：暗底 + 發光格線 + 沿航道前進的脈衝
        vec2 q = vec2(vWorld.x, vWorld.z + uScroll);
        float line = gridLine(q / 6.0, 0.03);
        float pulse = 0.5 + 0.5 * sin(q.y * 0.04 - uTime * 4.0);
        col = uDeep + uGrid * line * (0.7 + pulse * 0.9);
        col += uGrid * 0.12 * (1.0 - smoothstep(0.0, 30.0, abs(vWorld.x)));
      #endif
      #if MODE == 0
      col += vec3(0.6, 0.7, 0.9) * uFlash * 0.5; // 閃電照亮
      #endif
      gl_FragColor = vec4(col, 1.0);
      #include <fog_fragment>
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// 只蓋看得到的範圍（x ±320、z -80~620）。實測（軟體渲染）網格本身就是主要成本：
// 96×140 段平塗也要 7ms → 水面 48×80 段（波長 ≥ 30 單位，8 單位一格足夠），
// 甲板/格網完全平坦，用 2×2 段（圖案全在 fragment shader）。
function groundGeometry(segX, segZ) {
  const g = new THREE.PlaneGeometry(640, 700, segX, segZ);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 270);
  return g;
}
const waterGeo = groundGeometry(48, 80);
const flatGeo = groundGeometry(2, 2);
const ground = new THREE.Mesh(waterGeo, groundMat);
ground.frustumCulled = false;
// 地面/天空最後畫（不透明物件中）：被建築/敵機擋住的像素靠深度測試直接跳過，不跑 shader。
// 大面積 shader 是軟體渲染/低階 GPU 的主要成本（實測 L4：地面 19ms、天空 7ms）。
ground.renderOrder = 10;
scene.add(ground);

// ============================================================
//  天空穹頂：地平線 = 霧色（M11 前地平線取中間色 → 海面平面遠端露出一塊白色三角）
// ============================================================
const skyUniforms = {
  uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() },
  uStars: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uDisc: { value: 1 },
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(450, 24, 16),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false, defines: { DISC: 1, STARS: 0 },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uTop, uHorizon, uSunDir, uSunCol; uniform float uStars, uFlash, uTime, uDisc;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.55, pow(h, 0.7)));
        float sd = max(dot(d, uSunDir), 0.0);
        #if DISC
        col += uSunCol * (pow(sd, 900.0) * 6.0 + pow(sd, 40.0) * 0.35 + pow(sd, 6.0) * 0.12); // 暴風雨/夜空/太空不畫太陽
        #else
        col += uSunCol * pow(sd, 6.0) * 0.08;
        #endif
        #if STARS
        vec3 cell = floor(d * 260.0);
        float st = step(0.9965, hash(cell)) * smoothstep(0.03, 0.2, d.y);
        col += vec3(0.9, 0.95, 1.0) * st * uStars * (0.6 + 0.4 * sin(uTime * 2.0 + hash(cell + 3.1) * 40.0));
        #endif
        col += vec3(0.55, 0.6, 0.8) * uFlash;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
);
skyDome.renderOrder = 11;
skyDome.frustumCulled = false;
scene.add(skyDome);

// ============================================================
//  雲：Points 公告板（普通混合 + 柔邊），1 draw call
// ============================================================
const CLOUD_MAX = 24;
const cloudTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 9; i++) { // 幾團重疊的柔邊圓 = 積雲輪廓
    const x = 30 + Math.random() * 68, y = 50 + Math.random() * 30, r = 18 + Math.random() * 22;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
})();
const cloudGeo = new THREE.BufferGeometry();
const cloudPos = new Float32Array(CLOUD_MAX * 3), cloudSize = new Float32Array(CLOUD_MAX);
cloudGeo.setAttribute('position', new THREE.BufferAttribute(cloudPos, 3));
cloudGeo.setAttribute('size', new THREE.BufferAttribute(cloudSize, 1));
const cloudMat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTex: { value: cloudTex }, uCol: { value: new THREE.Color() }, uOp: { value: 1 }, uScale: { value: 300 } }]),
  transparent: true, depthWrite: false, fog: true,
  vertexShader: `
    attribute float size;
    uniform float uScale;
    #include <fog_pars_vertex>
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = size * uScale / -mvPosition.z;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform sampler2D uTex;
    uniform vec3 uCol;
    uniform float uOp;
    #include <fog_pars_fragment>
    void main() {
      vec4 t = texture2D(uTex, gl_PointCoord);
      gl_FragColor = vec4(uCol, t.a * uOp);
      #include <fog_fragment>
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const cloudPts = new THREE.Points(cloudGeo, cloudMat);
cloudPts.frustumCulled = false;
scene.add(cloudPts);
let cloudCount = 0;
function placeCloud(i, z) {
  cloudPos[i * 3] = (Math.random() - 0.5) * 360;
  cloudPos[i * 3 + 1] = curTheme.cloudY + Math.random() * 20;
  cloudPos[i * 3 + 2] = z;
  cloudSize[i] = 50 + Math.random() * 60;
}

// ============================================================
//  雨（L2）：LineSegments 1 draw call；閃電：鋸齒線 + 天空/海面提亮 + 方向光
// ============================================================
const RAIN = 360;
const rainPos = new Float32Array(RAIN * 6);
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x9fb4d0, transparent: true, opacity: 0.45, fog: true }));
rain.frustumCulled = false;
scene.add(rain);
const rainDrops = Array.from({ length: RAIN }, () => ({ x: 0, y: 0, z: 0 }));
function resetDrop(d, anyY) {
  d.x = (Math.random() - 0.5) * 120; d.z = -10 + Math.random() * 160;
  d.y = anyY ? Math.random() * 45 : 45;
}

const boltGeo = new THREE.BufferGeometry();
const boltPos = new Float32Array(40 * 6);
boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3).setUsage(THREE.DynamicDrawUsage));
const bolt = new THREE.LineSegments(boltGeo, new THREE.LineBasicMaterial({ color: 0xe8f0ff, fog: false, transparent: true }));
bolt.frustumCulled = false;
scene.add(bolt);
const flashLight = new THREE.DirectionalLight(0xddeeff, 0);
flashLight.position.set(0, 60, 40);
scene.add(flashLight);
let boltTimer = 60, boltFlash = 0;
function strikeBolt() {
  // 從雲底劈到海面的鋸齒折線（主幹 + 一條分岔）
  const side = Math.random() < 0.5 ? -1 : 1;
  let x = side * (30 + Math.random() * 60), y = 42, z = 80 + Math.random() * 120, n = 0;
  const seg = (x1, y1, z1, x2, y2, z2) => { const o = n * 6; boltPos.set([x1, y1, z1, x2, y2, z2], o); n++; };
  let bx = 0, by = 0, bz = 0;
  for (let i = 0; i < 14; i++) {
    const nx = x + (Math.random() - 0.5) * 7, ny = y - 3, nz = z + (Math.random() - 0.5) * 3;
    seg(x, y, z, nx, ny, nz);
    if (i === 5) { bx = nx; by = ny; bz = nz; }
    x = nx; y = ny; z = nz;
  }
  for (let i = 0; i < 6; i++) {
    const nx = bx + side * 3 + (Math.random() - 0.5) * 5, ny = by - 2.5, nz = bz;
    seg(bx, by, bz, nx, ny, nz); bx = nx; by = ny; bz = nz;
  }
  boltGeo.setDrawRange(0, n * 2);
  boltGeo.attributes.position.needsUpdate = true;
  boltFlash = 1;
}

// ============================================================
//  場景道具：每件合併幾何 + 共用材質；兩側連續排列循環捲動
// ============================================================
// 場景道具用 Lambert（無 PBR 高光）：大面積建築佔滿半個畫面，Standard 的逐像素 PBR 太貴；
// 低 poly 平塗風格本來就不需要金屬反光。
const propLit = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
const propGlow = glowMaterial();
const M = (c) => new THREE.MeshStandardMaterial({ color: c });
const B = (c) => new THREE.MeshBasicMaterial({ color: c });
function part(p, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); p.add(m); return m;
}
const R = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// 道具不逐件合併：一段 z 範圍（CHUNK）內同一側的所有道具合併成一塊（見下方 chunk 系統）。

// ---- 各型道具（length = 沿 z 佔多長，用於連續排列）----
const PROPS = {
  island() { // 低多邊形島：岩體 + 沙灘環 + 樹
    const g = new THREE.Group();
    const r = R(9, 16), h = R(5, 11);
    const rock = new THREE.IcosahedronGeometry(1, 1);
    const p = rock.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.8 + Math.random() * 0.4; p.setXYZ(i, p.getX(i) * k, Math.max(p.getY(i), -0.2) * k, p.getZ(i) * k); }
    part(g, rock, M(0x6f6a5a), 0, 0, 0).scale.set(r, h, r * R(0.7, 1));
    part(g, new THREE.CylinderGeometry(r * 1.12, r * 1.2, 0.8, 10), M(0xd8c89a), 0, 0.1, 0);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r * 0.55;
      const th = R(2.5, 4.5);
      part(g, new THREE.ConeGeometry(R(1.2, 2.0), th, 6), M(pick([0x2e7a3a, 0x3a8a40, 0x2a6a34])), Math.cos(a) * d, h * 0.55 + th / 2, Math.sin(a) * d);
    }
    return { obj: g, length: r * 2.6, hitR: r * 0.9 };
  },
  buoy() {
    const g = new THREE.Group();
    part(g, new THREE.CylinderGeometry(0.5, 0.75, 1.6, 8), M(0xe85a1a), 0, 0.6, 0);
    part(g, new THREE.CylinderGeometry(0.06, 0.06, 1.4, 4), M(0x333333), 0, 2.0, 0);
    part(g, new THREE.SphereGeometry(0.25, 8, 6), B(0xffd060), 0, 2.8, 0);
    return { obj: g, length: 0 };
  },
  seastack() { // 海蝕柱（L2 走廊兩壁）
    const g = new THREE.Group();
    const h = R(18, 38), r = R(4, 8);
    part(g, new THREE.CylinderGeometry(r * 0.55, r, h, 7), M(0x3a3e44), 0, h / 2 - 1, 0);
    part(g, new THREE.CylinderGeometry(r * 0.3, r * 0.6, h * 0.35, 6), M(0x2e3238), R(-1, 1), h + h * 0.12, R(-1, 1));
    part(g, new THREE.CylinderGeometry(r * 1.3, r * 1.5, 2, 8), M(0x2a2e33), 0, 0, 0);
    return { obj: g, length: r * 2.4 + R(4, 14) };
  },
  quay() { // 港口碼頭段：岸壁 + 貨櫃堆 / 岸橋 / 倉庫（隨機一種主體）
    const g = new THREE.Group();
    const L = 30;
    part(g, new THREE.BoxGeometry(26, 3, L), M(0x8a8a84), 13, 0.5, 0);          // 岸壁（x 0 = 臨水邊）
    part(g, new THREE.BoxGeometry(0.6, 0.5, L), M(0xd0b030), 0.6, 2.25, 0);      // 岸邊黃線
    for (let i = 0; i < 4; i++) part(g, new THREE.CylinderGeometry(0.3, 0.35, 0.6, 6), M(0x333333), 1.3, 2.3, -L / 2 + 4 + i * 7.5); // 繫纜樁
    const kind = Math.random();
    if (kind < 0.45) {
      const cols = [0xc0392b, 0x2a6fb0, 0xd08a20, 0x2f8a4a, 0x7a7a7a, 0xe0e0d8];
      for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) {
        const hgt = 1 + Math.floor(Math.random() * 4);
        for (let lv = 0; lv < hgt; lv++) part(g, new THREE.BoxGeometry(2.4, 2.5, 6), M(pick(cols)), 7 + row * 3, 3.25 + lv * 2.55, -10 + k * 6.6);
      }
    } else if (kind < 0.75) { // 岸橋吊車（STS）：門型腿 + 前伸臂越過水面
      const c = M(0xd04a2a);
      for (const z of [-5, 5]) for (const x of [3, 14]) part(g, new THREE.BoxGeometry(0.8, 22, 0.8), c, x, 13, z);
      part(g, new THREE.BoxGeometry(14, 1.5, 11), c, 8.5, 24, 0);
      part(g, new THREE.BoxGeometry(24, 1.0, 2.2), c, 2, 25.5, 0);               // 伸臂（朝水面伸出 -x）
      part(g, new THREE.BoxGeometry(3, 2, 3), M(0x333a40), -6, 23.4, 0);
      part(g, new THREE.SphereGeometry(0.35, 6, 4), B(0xff3322), -9.5, 26.3, 0);
    } else { // 倉庫
      part(g, new THREE.BoxGeometry(16, 8, 22), M(0x6a7680), 13, 6, 0);
      part(g, new THREE.CylinderGeometry(1, 1, 22, 3), M(0x4a5660), 13, 10.4, 0, Math.PI / 2, 0, 0).scale.set(8, 1, 1.4);
      for (let i = 0; i < 3; i++) part(g, new THREE.BoxGeometry(0.2, 4, 5), M(0x3a4048), 4.9, 4, -6 + i * 6);
    }
    return { obj: g, length: L };
  },
  freighter() { // 繫泊貨輪（臨水邊）
    const g = new THREE.Group();
    const L = R(34, 46);
    part(g, new THREE.BoxGeometry(7, 4, L), M(pick([0x24324a, 0x5a2a24, 0x2a4a3a])), 0, 1, 0);
    part(g, new THREE.BoxGeometry(7.2, 0.6, L), M(0x8a2a22), 0, -0.6, 0);
    part(g, new THREE.BoxGeometry(6, 6, 6), M(0xe8e8e0), 0, 6, L / 2 - 5);
    part(g, new THREE.BoxGeometry(6.2, 0.6, 1.0), M(0x1a2430), 0, 7.5, L / 2 - 8.1);
    part(g, new THREE.CylinderGeometry(0.8, 1, 4, 8), M(0xd0a020), 0, 11, L / 2 - 4);
    const cols = [0xc0392b, 0x2a6fb0, 0xd08a20, 0x2f8a4a];
    for (let k = 0; k < Math.floor((L - 14) / 6.6); k++) for (let lv = 0; lv < 2; lv++) part(g, new THREE.BoxGeometry(5.6, 2.4, 6), M(pick(cols)), 0, 4.2 + lv * 2.5, -L / 2 + 5 + k * 6.6);
    return { obj: g, length: L + R(6, 20) };
  },
  lighthouse() {
    const g = new THREE.Group();
    part(g, new THREE.CylinderGeometry(4, 5, 2, 8), M(0x6a6a6a), 0, 0.5, 0);
    part(g, new THREE.CylinderGeometry(1.3, 1.8, 12, 10), M(0xeeeeee), 0, 7, 0);
    for (const y of [4, 8.5]) part(g, new THREE.CylinderGeometry(1.45, 1.6, 1.4, 10), M(0xc02020), 0, y, 0);
    part(g, new THREE.CylinderGeometry(1.0, 1.0, 1.6, 8), B(0xfff0a0), 0, 13.8, 0);
    part(g, new THREE.ConeGeometry(1.4, 1.5, 8), M(0x303030), 0, 15.3, 0);
    return { obj: g, length: 30 };
  },
  embank() { // 運河堤岸 + 人行道 + 路燈（L4）
    const g = new THREE.Group();
    const L = 24;
    part(g, new THREE.BoxGeometry(6, 4, L), M(0x4a4652), 3, 0.5, 0);
    part(g, new THREE.BoxGeometry(0.3, 1, L), M(0x6a6670), 0.2, 3, 0);
    for (const z of [-8, 4]) {
      part(g, new THREE.CylinderGeometry(0.12, 0.12, 5, 4), M(0x2a2a30), 1.5, 5, z);
      part(g, new THREE.SphereGeometry(0.4, 6, 4), B(0xffd890), 1.0, 7.4, z);
    }
    return { obj: g, length: L };
  },
  tower() { // 高樓（L4，兩排；窗燈為自發光條 → 黃昏城市一眼認得出）
    const g = new THREE.Group();
    const w = R(9, 14), d = R(9, 14), h = R(18, 55);
    const body = pick([0x2a3040, 0x3a3440, 0x283848, 0x403a3a]);
    part(g, new THREE.BoxGeometry(w, h, d), M(body), w / 2, h / 2, 0);
    const winCol = pick([0xffd890, 0xffe8b0, 0xa0d0ff]);
    for (let y = 3; y < h - 2; y += 3) {
      if (Math.random() < 0.2) continue;
      part(g, new THREE.BoxGeometry(0.1, 0.9, d * R(0.5, 0.9)), B(winCol), -0.06, y, R(-1, 1));  // 朝航道那面
      if (Math.random() < 0.5) part(g, new THREE.BoxGeometry(w * R(0.4, 0.8), 0.9, 0.1), B(winCol), w / 2, y, -d / 2 - 0.06); // 朝玩家那面
    }
    if (h > 35) { part(g, new THREE.CylinderGeometry(0.15, 0.25, 8, 4), M(0x222222), w / 2, h + 4, 0); part(g, new THREE.SphereGeometry(0.5, 6, 4), B(0xff2a1a), w / 2, h + 8.2, 0); }
    return { obj: g, length: d + R(2, 6) };
  },
  bridge() { // 高空跨河大橋（y 34，高於玩家/鏡頭活動範圍，純景深參照）
    const g = new THREE.Group();
    part(g, new THREE.BoxGeometry(110, 2.2, 7), M(0x50505a), 0, 34, 0);
    for (const x of [-38, 38]) part(g, new THREE.BoxGeometry(4, 36, 5), M(0x45454e), x, 16, 0);
    for (let i = -5; i <= 5; i++) part(g, new THREE.BoxGeometry(0.5, 0.5, 0.5), B(0xffe0a0), i * 9, 35.4, -3.6);
    return { obj: g, length: 0 };
  },
  bunker() { // 要塞碉堡（L5）
    const g = new THREE.Group();
    const w = R(10, 16), h = R(5, 9), L = R(14, 24);
    part(g, new THREE.BoxGeometry(w, h, L), M(0x3a424e), w / 2, h / 2, 0);
    part(g, new THREE.BoxGeometry(w * 0.5, h * 0.6, L * 0.5), M(0x2e343e), w / 2, h + h * 0.3, 0);
    part(g, new THREE.BoxGeometry(0.15, 0.5, L * 0.8), B(0x60c0ff), -0.08, h * 0.7, 0);
    if (Math.random() < 0.6) { // 砲塔
      part(g, new THREE.CylinderGeometry(1.6, 2, 1.6, 8), M(0x4a525e), w / 2, h * 1.6 + 0.8, 0);
      part(g, new THREE.CylinderGeometry(0.25, 0.3, 5, 6), M(0x1a1e24), w / 2 - 2.2, h * 1.6 + 1.2, -1.5, 0.4, 0, Math.PI / 2 - 0.5);
    }
    return { obj: g, length: L + R(4, 10) };
  },
  spire() { // 天穹尖塔（L5）
    const g = new THREE.Group();
    const h = R(28, 50);
    part(g, new THREE.CylinderGeometry(0.8, 2.6, h, 6), M(0x4a5466), 0, h / 2, 0);
    for (let y = 8; y < h; y += 9) part(g, new THREE.CylinderGeometry(2.2 - y / h * 1.6, 2.4 - y / h * 1.6, 0.6, 6), M(0x2a3040), 0, y, 0);
    part(g, new THREE.OctahedronGeometry(1.4, 0), B(0xff5a2a), 0, h + 1.4, 0);
    return { obj: g, length: 0 };
  },
  pylon() { // 能量塔（L6 兩側）
    const g = new THREE.Group();
    const h = R(16, 30);
    for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(1.2, h, 1.2), M(0x2a2034), s * 2, h / 2, 0);
    for (let y = 4; y < h; y += 5) part(g, new THREE.BoxGeometry(5.2, 0.4, 0.4), B(0xff3a6a), 0, y, 0);
    part(g, new THREE.SphereGeometry(1.1, 8, 6), B(0xffb0d0), 0, h + 1, 0);
    return { obj: g, length: R(18, 34) };
  },
  energyRing() { // 航道上的巨大能量環（L6，可穿越）
    const g = new THREE.Group();
    part(g, new THREE.TorusGeometry(15, 0.7, 6, 32), M(0x3a2a4a), 0, 9, 0);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      part(g, new THREE.BoxGeometry(1.4, 1.4, 1.4), B(i % 2 ? 0xff3a6a : 0x9a6aff), Math.cos(a) * 15, 9 + Math.sin(a) * 15, 0, 0, 0, a);
    }
    return { obj: g, length: 0 };
  },
};

// ---- 各關布局：每條「列」= 一側連續排列的道具，循環捲動 ----
// types: 從 PROPS 隨機挑 / side: -1 左、1 右、0 兩側 / x: [最小,最大] 臨航道那側的 |x|
// gap: 道具之間額外間距 / mounted: 道具本地 x=0 是臨航道邊（左側自動鏡像）/ center: 放航道正中（x=0）
// 玩家活動範圍 x ±30：實體道具的臨航道邊要 ≥ 34，否則會擋視線（道具沒有碰撞，只有 L1 的島有）。
const LAYOUTS = [
  [ { types: ['island'], side: 0, x: [48, 80], gap: [20, 60] }, { types: ['buoy'], side: 0, x: [8, 30], gap: [40, 80], lane: true } ],
  [ { types: ['seastack'], side: 0, x: [42, 54], gap: [2, 12] } ],
  [ { types: ['quay'], side: 0, x: [41, 41], gap: [0, 0], mounted: true },
    { types: ['freighter'], side: 0, x: [36.5, 36.5], gap: [12, 70] },
    { types: ['lighthouse'], side: 1, x: [70, 90], gap: [140, 220] } ],
  [ { types: ['embank'], side: 0, x: [34, 34], gap: [0, 0], mounted: true },
    { types: ['tower'], side: 0, x: [41, 41], gap: [0, 3], mounted: true },
    { types: ['tower'], side: 0, x: [64, 64], gap: [8, 24], mounted: true }, // 後排天際線（稀疏，被前排擋大半）
    { types: ['bridge'], side: 1, x: [0, 0], gap: [160, 240], center: true } ],
  [ { types: ['bunker'], side: 0, x: [36, 36], gap: [2, 10], mounted: true },
    { types: ['spire'], side: 0, x: [62, 80], gap: [30, 60] } ],
  [ { types: ['pylon'], side: 0, x: [36, 44], gap: [10, 30] },
    { types: ['energyRing'], side: 1, x: [0, 0], gap: [150, 230], center: true } ],
];

const Z_FAR = 330, Z_BEHIND = -70;
// ---- 分段合併（chunk）----
// 一側 CHUNK 長度內「所有列的所有道具」合併成 ≤2 個 mesh。
// M11 初版逐件合併 → L4 城市一關 194 個 draw call、軟體渲染 28ms；分段後一側 ~5 段 × 2。
// 各列跨段延續自己的 nextZ，所以街景是連續的，分段只是渲染單位。
const CHUNK = 80;
let sides = [];            // { side, rows:[{cfg, nextZ}], chunks:[{obj, z0, z1, islands:[]}], end }
export const islands = []; // 有碰撞的島（碰撞代理 { position, userData.hitR }；只有 L1 有）

function buildChunk(sd, z0) {
  const z1 = z0 + CHUNK;
  const g = new THREE.Group();
  const chunkIslands = [];
  for (const row of sd.rows) {
    const cfg = row.cfg;
    while (row.nextZ < z1) {
      const type = pick(cfg.types);
      const { obj, length, hitR } = PROPS[type]();
      const len = Math.max(length, 0.1);
      const x = sd.side * (cfg.center ? 0 : R(cfg.x[0], cfg.x[1]));
      obj.position.set(x, 0, row.nextZ + len / 2);
      if (cfg.mounted && sd.side < 0) obj.scale.x = -1; // 本地 x=0 是臨航道邊、往 +x 延伸；左側鏡像轉向內
      g.add(obj);
      if (hitR) chunkIslands.push({ position: new THREE.Vector3(x, 0, row.nextZ + len / 2), userData: { hitR } });
      row.nextZ += len + R(cfg.gap[0], cfg.gap[1]);
    }
  }
  const merged = g.children.length ? assemble(mergeParts(g), propLit, propGlow) : new THREE.Group();
  scene.add(merged);
  for (const isl of chunkIslands) islands.push(isl);
  sd.chunks.push({ obj: merged, z1, islands: chunkIslands });
  sd.end = z1;
}

function disposeChunk(c) {
  scene.remove(c.obj);
  c.obj.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
  for (const isl of c.islands) { const i = islands.indexOf(isl); if (i >= 0) islands.splice(i, 1); }
}

function clearRows() {
  for (const sd of sides) for (const c of sd.chunks) disposeChunk(c);
  sides = [];
  islands.length = 0;
}

function buildRows(level) {
  const cfgs = LAYOUTS[level - 1] || [];
  for (const side of [-1, 1]) {
    const rows = cfgs.filter(c => c.center ? side === 1 : (c.side === 0 || c.side === side))
      .map(cfg => ({ cfg, nextZ: cfg.center ? R(120, 220) : Z_BEHIND + R(0, 20) }));
    const sd = { side, rows, chunks: [], end: Z_BEHIND };
    while (sd.end < Z_FAR) buildChunk(sd, sd.end);
    sides.push(sd);
  }
}

function scrollRows(dz) {
  for (const sd of sides) {
    sd.end -= dz;
    for (const row of sd.rows) row.nextZ -= dz;
    for (let i = sd.chunks.length - 1; i >= 0; i--) {
      const c = sd.chunks[i];
      c.obj.position.z -= dz;
      c.z1 -= dz;
      for (const isl of c.islands) isl.position.z -= dz;
      if (c.z1 < Z_BEHIND) { disposeChunk(c); sd.chunks.splice(i, 1); }
    }
    while (sd.end < Z_FAR) buildChunk(sd, sd.end);
  }
}

// L6 遠方核心光暈（發光點，不受霧影響 → 永遠看得到「目的地」）
const farGlow = createGlowLayer(4, { depthTest: true });

// ============================================================
//  切關 / 每幀
// ============================================================
let curTheme = THEMES[0], curLevel = 1, waveT = 0, scroll = 0;

export function setEnvironmentLevel(level) {
  curLevel = level;
  curTheme = THEMES[Math.min(level - 1, THEMES.length - 1)];
  const th = curTheme;
  scene.background = new THREE.Color(th.horizon);
  scene.fog = new THREE.Fog(th.horizon, th.fogNear, th.fogFar);
  const sd = new THREE.Vector3(...th.sun).normalize();
  // 地面
  const u = groundUniforms;
  u.uAmp.value = th.wave;
  if (groundMat.defines.MODE !== th.ground) { groundMat.defines.MODE = th.ground; groundMat.needsUpdate = true; }
  ground.geometry = th.ground >= 2 ? flatGeo : waterGeo;
  u.uDeep.value.set(th.deep); u.uSky.value.set(th.sky);
  u.uSunDir.value.copy(sd); u.uSunCol.value.set(th.sunCol); u.uGrid.value.set(th.grid);
  // 天空
  skyUniforms.uTop.value.set(th.top); skyUniforms.uHorizon.value.set(th.horizon);
  skyUniforms.uSunDir.value.copy(sd); skyUniforms.uSunCol.value.set(th.sunCol);
  skyUniforms.uStars.value = th.stars;
  skyUniforms.uDisc.value = th.disc;
  const sm = skyDome.material, stars = th.stars > 0 ? 1 : 0;
  if (sm.defines.DISC !== th.disc || sm.defines.STARS !== stars) { sm.defines.DISC = th.disc; sm.defines.STARS = stars; sm.needsUpdate = true; }
  // 燈光
  // 主光從鏡頭後上方打（敵機/boss 朝玩家的那面受光，不再是逆光黑剪影）；
  // 畫面上的太陽（天空圓盤、水面碎光）仍在前方，改由 rim 光沿太陽方向勾輪廓。
  sun.color.set(th.sunCol); sun.intensity = th.sunI * 0.9;
  sun.position.set(-sd.x * 40, 90, -70);
  rim.color.set(th.sunCol); rim.intensity = th.sunI * 0.55;
  rim.position.copy(sd).multiplyScalar(100);
  hemi.color.set(th.hemiSky); hemi.groundColor.set(th.hemiGround); hemi.intensity = th.hemiI;
  // 雲
  cloudCount = th.clouds;
  for (let i = 0; i < CLOUD_MAX; i++) placeCloud(i, -60 + Math.random() * 400);
  cloudGeo.setDrawRange(0, cloudCount);
  cloudGeo.attributes.position.needsUpdate = true; cloudGeo.attributes.size.needsUpdate = true;
  cloudMat.uniforms.uCol.value.set(th.cloud); cloudMat.uniforms.uOp.value = th.cloudOp;
  // 雨
  rain.visible = level === 2;
  for (const d of rainDrops) resetDrop(d, true);
  bolt.visible = false; boltFlash = 0; boltTimer = 90;
  // 道具
  clearRows();
  buildRows(level);
}

/** 當關影子高度（略高於浪頭，平地貼地）。shadows.js 用。 */
export function shadowY() { return curTheme.shadowY; }

export function updateEnvironment(dt) {
  waveT += dt * 0.02;
  const dz = WORLD.scrollSpeed * dt;
  scroll += dz;
  groundUniforms.uTime.value = waveT;
  groundUniforms.uScroll.value = scroll;
  skyUniforms.uTime.value = waveT;
  scrollRows(dz);
  // 雲：慢慢往後飄，過頭回到遠方
  if (cloudCount) {
    for (let i = 0; i < cloudCount; i++) {
      cloudPos[i * 3 + 2] -= dz * 0.35;
      if (cloudPos[i * 3 + 2] < -80) placeCloud(i, 340);
    }
    cloudGeo.attributes.position.needsUpdate = true;
    cloudGeo.attributes.size.needsUpdate = true;
  }
  // 雨 + 閃電（L2）
  if (curLevel === 2) {
    for (let i = 0; i < RAIN; i++) {
      const d = rainDrops[i];
      d.y -= 2.6 * dt; d.z -= dz * 1.5; d.x += 0.25 * dt;
      if (d.y < 0 || d.z < -15) resetDrop(d, false);
      const o = i * 6;
      rainPos[o] = d.x; rainPos[o + 1] = d.y; rainPos[o + 2] = d.z;
      rainPos[o + 3] = d.x - 0.3; rainPos[o + 4] = d.y + 2.6; rainPos[o + 5] = d.z + 1.2;
    }
    rainGeo.attributes.position.needsUpdate = true;
    boltTimer -= dt;
    if (boltTimer <= 0) { strikeBolt(); boltTimer = 150 + Math.random() * 240; }
  }
  boltFlash *= Math.pow(0.86, dt);
  bolt.visible = boltFlash > 0.15;
  bolt.material.opacity = Math.min(1, boltFlash * 1.5);
  flashLight.intensity = boltFlash * 3;
  skyUniforms.uFlash.value = boltFlash * 0.6;
  groundUniforms.uFlash.value = boltFlash;
  // 天空穹頂跟著鏡頭（永遠在最遠處）
  skyDome.position.copy(camera.position);
  // L6 核心光暈
  farGlow.begin();
  if (curLevel === 6) {
    const p = 0.85 + Math.sin(waveT * 6) * 0.15;
    farGlow.add(0, 40, 420, 0xff4a8a, 260 * p, 0.9);
    farGlow.add(0, 40, 420, 0xffe0f0, 70 * p, 1.0);
  }
}

// 初始化：設第 1 關
setEnvironmentLevel(1);
