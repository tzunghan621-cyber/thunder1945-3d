// ============================================================
//  audio.js — WebAudio 音效 + 簡易 BGM（純合成，無外部音檔，純靜態）。
//  需使用者手勢解鎖 AudioContext（main.js 在首次 keydown/pointerdown 呼叫 initAudio）。
//  API：initAudio() / sfx(name) / startMusic() / stopMusic()
// ============================================================

let ctx = null;
let masterGain = null;
let musicGain = null;
let musicNodes = []; // BGM 節點（osc + gain）
let musicTimer = null; // BGM 排程
let _started = false;

// ---- 初始化（需手勢）----
export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return; // 不支援 WebAudio → 靜默
  ctx = new AC();
  masterGain = ctx.createGain();
  masterGain.gain.value = 0.5;
  masterGain.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.25;
  musicGain.connect(masterGain);
  if (ctx.state === 'suspended') ctx.resume();
}

// ---- 通用：建一個 osc + gain 節點，接 master ----
function env(gainNode, t0, peak, decay) {
  gainNode.gain.setValueAtTime(0.0001, t0);
  gainNode.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
}

// ---- 音效 ----
// arg：lock = 第幾鎖（音高逐鎖上升）；salvo = 齊射發數。
export function sfx(name, arg = 1) {
  if (!ctx) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'lock': { // 鎖定（短促高音，逐鎖升半音階 → 鎖滿有「蓄滿」感）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = 660 * Math.pow(2, (arg - 1) * 2 / 12);
      env(g, t, 0.16, 0.07);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.08);
      break;
    }
    case 'salvo': { // 齊射（噪音 whoosh，發數越多越長越響）
      const dur = 0.25 + Math.min(arg, 8) * 0.04;
      const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(600, t);
      f.frequency.exponentialRampToValueAtTime(2400, t + dur);
      const g = ctx.createGain();
      env(g, t, 0.25 + Math.min(arg, 8) * 0.03, dur);
      src.connect(f).connect(g).connect(masterGain);
      src.start(t); src.stop(t + dur);
      break;
    }
    case 'roll': { // 翻滾（低→高掃頻 swish）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(720, t + 0.25);
      env(g, t, 0.2, 0.28);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.3);
      break;
    }
    case 'armor': { // 打在裝甲上（悶響，告訴玩家打錯地方）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
      env(g, t, 0.2, 0.09);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.1);
      break;
    }
    case 'fire': { // 短促上升音（發射）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(880, t);
      o.frequency.exponentialRampToValueAtTime(220, t + 0.12);
      env(g, t, 0.3, 0.12);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.13);
      break;
    }
    case 'explosion': { // 噪音爆（低頻 + 隨機）
      const dur = 0.4;
      const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 900;
      const g = ctx.createGain();
      env(g, t, 0.6, dur);
      src.connect(f).connect(g).connect(masterGain);
      src.start(t); src.stop(t + dur);
      break;
    }
    case 'hit': { // 受擊（雙音下墜）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(300, t);
      o.frequency.exponentialRampToValueAtTime(80, t + 0.3);
      env(g, t, 0.4, 0.3);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.31);
      break;
    }
    case 'powerup': { // 上升琶音（拾取）
      [440, 554, 659, 880].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        const s = t + i * 0.06;
        env(g, s, 0.25, 0.15);
        o.connect(g).connect(masterGain);
        o.start(s); o.stop(s + 0.16);
      });
      break;
    }
    case 'impact': { // 命中（短促金屬敲擊，區別於爆炸）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(600, t);
      o.frequency.exponentialRampToValueAtTime(200, t + 0.06);
      env(g, t, 0.18, 0.07);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.08);
      break;
    }
    case 'enrage': { // boss 狂暴警報（低頻下墜 + 雙音）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(320, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.5);
      env(g, t, 0.35, 0.5);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.55);
      const o2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      o2.type = 'square';
      o2.frequency.setValueAtTime(520, t + 0.1);
      o2.frequency.exponentialRampToValueAtTime(140, t + 0.55);
      env(g2, t + 0.1, 0.2, 0.45);
      o2.connect(g2).connect(masterGain);
      o2.start(t + 0.1); o2.stop(t + 0.6);
      break;
    }
  }
}

// ---- BGM：簡易循環琶音（4 音 loop，方波 + 三角波疊層）----
const BGM_NOTES = [261.6, 329.6, 392.0, 523.3, 392.0, 329.6]; // C D E G E D
const BGM_STEP = 0.28; // 每音秒

export function startMusic() {
  if (!ctx || _started) return;
  _started = true;
  let step = 0;
  function schedule() {
    if (!_started) return;
    const t = ctx.currentTime + 0.05;
    const f = BGM_NOTES[step % BGM_NOTES.length];
    // 主旋律（方波）
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square'; o.frequency.value = f;
    env(g, t, 0.18, BGM_STEP * 0.9);
    o.connect(g).connect(musicGain);
    o.start(t); o.stop(t + BGM_STEP);
    //低音（三角，半音程下）
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = 'triangle'; o2.frequency.value = f / 2;
    env(g2, t, 0.12, BGM_STEP * 0.9);
    o2.connect(g2).connect(musicGain);
    o2.start(t); o2.stop(t + BGM_STEP);
    step++;
    musicTimer = setTimeout(schedule, BGM_STEP * 1000);
  }
  schedule();
}

export function stopMusic() {
  _started = false;
  if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
  musicNodes = [];
}

// ---- 暫停/恢復（凍結整個 AudioContext：BGM + SFX 全停）----
export function pauseAudio() {
  if (ctx && ctx.state === 'running') ctx.suspend();
}
export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
// debug：讀 AudioContext 狀態（'running'/'suspended'/'no-ctx'）
export function getAudioState() { return ctx ? ctx.state : 'no-ctx'; }