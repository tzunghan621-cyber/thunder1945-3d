// ============================================================
//  audio.js — WebAudio 音效 + 程序生成 BGM（全部即時合成，無外部音檔）。
//  需使用者手勢解鎖 AudioContext（main.js 在首次 keydown/pointerdown 呼叫 initAudio）。
//  API：initAudio() / sfx(name, arg) / startMusic(mood, level) / setMusicIntensity(v) /
//       musicStinger(kind) / stopMusic() / toggleMusic() / pauseAudio() / resumeAudio()
// ============================================================

let ctx = null;
let masterGain = null;
let musicGain = null;

// ---- 初始化（需手勢）----
export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return; // 不支援 WebAudio → 靜默
  ctx = new AC();
  masterGain = ctx.createGain();
  masterGain.gain.value = 0.5;
  // 總線壓縮器：爆炸 + 齊射 + 鼓同時響時不爆音
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
  masterGain.connect(comp).connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.45; // 音樂壓在音效之下（實測 RMS 約 -32 dBFS）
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
    case 'hitTick': { // 機砲命中（短促高頻「喀」+ 一點噪音：清脆、密集也不吵）
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(2200, t);
      o.frequency.exponentialRampToValueAtTime(700, t + 0.035);
      env(g, t, 0.12, 0.04);
      o.connect(g).connect(masterGain);
      o.start(t); o.stop(t + 0.05);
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

// ============================================================
//  BGM：程序生成音序器（M12）
//  M12 前：整首 = 6 個音的琶音 1.7 秒循環、全遊戲同一段、方波、setTimeout 排程（會飄）。
//  現在：
//  - 排程：「兩個時鐘」lookahead——setInterval 每 25ms 醒來，把未來 0.12s 內的音
//    用 AudioContext 的時間精準排進去（節拍不受 JS 卡頓影響）。暫停時 AudioContext 凍結 → 自然停。
//  - 編制：鼓（kick/snare/hat 全合成）+ 貝斯 + 和弦墊音 + 琶音 + 主旋律，每 16 分音符一格。
//  - 曲子 = MOODS 一筆設定：速度、調、音階、4 小節和弦進行、鼓型、貝斯型。
//    每關一首、boss 戰一首（同調、更快、弗里吉亞音階）、選單一首；狂暴時加密鼓點。
//  - 段落：16 小節一輪 = 前奏 4（墊音+貝斯）→ 主段 8（全編制+旋律）→ 間奏 4（琶音+墊音）。
//    旋律用「種子亂數」從和弦音生成，兩個變奏輪替 → 好記又不會一直完全重複。
//  - 換曲在下一小節開頭生效（不會切在半拍）。
//  - M 鍵 / 右上角按鈕：音樂開關（存 localStorage）。
//  CPU：每 16 分音符最多建 ~6 個短命節點，手機無負擔。
// ============================================================
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
};
// prog = 每小節和弦的音階級數（0 = 主和弦）；root = MIDI 音高
const MOODS = {
  menu: { bpm: 92,  root: 57, scale: 'dorian', prog: [0, 5, 3, 4], drums: 'soft',  bass: 'whole', lead: false, seed: 3 },
  L1:   { bpm: 124, root: 60, scale: 'major',  prog: [0, 4, 5, 3], drums: 'drive', bass: 'eighth', lead: true, seed: 11 }, // 外海：明亮 I–V–vi–IV
  L2:   { bpm: 138, root: 62, scale: 'minor',  prog: [0, 5, 6, 4], drums: 'drive', bass: 'eighth', lead: true, seed: 23 }, // 風暴：小調推進
  L3:   { bpm: 128, root: 64, scale: 'dorian', prog: [0, 3, 6, 4], drums: 'drive', bass: 'synco',  lead: true, seed: 37 }, // 港口：多利亞
  L4:   { bpm: 112, root: 57, scale: 'minor',  prog: [0, 5, 2, 6], drums: 'wave',  bass: 'synco',  lead: true, seed: 41 }, // 城市黃昏：synthwave i–VI–III–VII
  L5:   { bpm: 146, root: 54, scale: 'minor',  prog: [0, 6, 5, 4], drums: 'drive', bass: 'eighth', lead: true, seed: 53 }, // 要塞：緊張
  L6:   { bpm: 152, root: 60, scale: 'phrygian', prog: [0, 1, 0, 6], drums: 'hard', bass: 'synco', lead: true, seed: 67 }, // 核心：弗里吉亞
};
/** boss 曲：沿用當關的調，加速 + 弗里吉亞 + 重鼓。 */
function bossMood(level) {
  const m = MOODS['L' + level] || MOODS.L1;
  return { ...m, bpm: m.bpm + 14, scale: 'phrygian', prog: [0, 1, 0, 5], drums: 'hard', bass: 'synco', seed: m.seed + 5 };
}
const DRUMS = { // 16 格：k = kick、s = snare、h = hat（大寫 H = 開放 hat）
  soft:  { k: [], s: [], h: [2, 6, 10, 14] },
  drive: { k: [0, 4, 8, 12], s: [4, 12], h: [2, 6, 10, 14], H: [14] },
  wave:  { k: [0, 8, 10], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14] },
  hard:  { k: [0, 3, 6, 8, 11, 14], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14] },
};
const BASS = { whole: [0], eighth: [0, 2, 4, 6, 8, 10, 12, 14], synco: [0, 3, 6, 8, 11, 14] };

let mus = null;        // { mood, step, bar, nextTime, variant, intensity }
let pendingMood = null;
let schedTimer = null;
let noiseBuf = null;
let musicOn = true;
try { musicOn = localStorage.getItem('stormstrike_music') !== 'off'; } catch {}

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
function rng(seed) { // mulberry32：固定種子 → 固定旋律
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** 音階級數 → 半音（可跨八度）。 */
function degree(m, d) { const sc = SCALES[m.scale]; const o = Math.floor(d / 7); return sc[((d % 7) + 7) % 7] + 12 * o; }
function chordTones(m, bar) { const d = m.prog[bar % m.prog.length]; return [degree(m, d), degree(m, d + 2), degree(m, d + 4)]; }

/** 生成一小節旋律（8 個 8 分音符格，null = 休止）。同 mood + 變奏 + 小節 → 永遠同一句。 */
function melodyBar(m, bar, variant) {
  const r = rng(m.seed * 97 + variant * 13 + (bar % 4) * 7);
  const ct = chordTones(m, bar);
  const rhythms = [[1, 0, 1, 0, 1, 1, 0, 1], [1, 0, 0, 1, 0, 1, 1, 0], [1, 1, 0, 1, 0, 0, 1, 0], [1, 0, 1, 1, 0, 1, 0, 0]];
  const rh = rhythms[Math.floor(r() * rhythms.length)];
  let prev = ct[0] + 12;
  return rh.map(on => {
    if (!on) return null;
    // 大多跳到和弦音，偶爾走音階經過音；往前一個音附近收斂（好唱）
    const cand = r() < 0.75 ? ct.map(x => x + 12) : [prev + (r() < 0.5 ? 2 : -2)];
    cand.sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev));
    prev = cand[Math.floor(r() * Math.min(2, cand.length))];
    return prev;
  });
}

// ---- 樂器（都接 musicGain）----
function voice(type, f, t, dur, peak, cutoff, dest = musicGain, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.02, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (cutoff) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff; o.connect(fl).connect(g); }
  else o.connect(g);
  g.connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(t, dur, peak, hp) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(musicGain);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}
function kick(t) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g).connect(musicGain); o.start(t); o.stop(t + 0.3);
}
function snare(t) { noise(t, 0.16, 0.45, 1400); voice('triangle', 190, t, 0.09, 0.25); }

/** 排一格（16 分音符）。 */
function scheduleStep(t) {
  const m = mus.mood, st = mus.step % 16, bar = mus.bar, sec = bar % 16;
  const section = sec < 4 ? 'intro' : sec < 12 ? 'main' : 'break';
  const sixteenth = 60 / m.bpm / 4;
  const ct = chordTones(m, bar);
  const root = m.root;
  // 鼓
  const d = DRUMS[m.drums];
  if (section !== 'break') {
    if (d.k.includes(st) && (section === 'main' || st % 8 === 0)) kick(t);
    if (section === 'main' && d.s.includes(st)) snare(t);
  }
  const hats = mus.intensity > 0 ? true : d.h.includes(st); // 狂暴：16 分 hat 全開
  if (hats && section !== 'intro') noise(t, d.H && d.H.includes(st) ? 0.14 : 0.035, mus.intensity > 0 && st % 2 ? 0.08 : 0.13, 7000);
  // 貝斯
  if (section !== 'break' && BASS[m.bass].includes(st)) {
    const oct = m.bass === 'eighth' && st % 4 === 2 ? 12 : 0;
    const len = m.bass === 'whole' ? sixteenth * 15 : sixteenth * 1.6;
    voice('sawtooth', midiHz(root - 24 + ct[0] + oct), t, len, 0.32, 520 + (mus.intensity ? 300 : 0));
  }
  // 和弦墊音（每小節開頭，延音一整小節）
  if (st === 0) for (const n of ct) {
    voice('triangle', midiHz(root + n), t, sixteenth * 16, 0.07, 1600);
    voice('sawtooth', midiHz(root + n), t, sixteenth * 16, 0.025, 900, musicGain, 8);
  }
  // 琶音（主段/間奏；16 分音符掃和弦）
  if (section !== 'intro' && (st % 2 === 0 || mus.intensity > 0)) {
    const n = ct[(st >> (mus.intensity ? 0 : 1)) % 3] + 12 + (st >= 8 ? 12 : 0);
    voice('square', midiHz(root + n), t, sixteenth * 0.9, 0.035, 2600);
  }
  // 主旋律（主段；8 分音符）
  if (m.lead && section === 'main' && st % 2 === 0) {
    const line = mus.melody[bar % 4];
    const n = line && line[st / 2];
    if (n != null) {
      voice('sawtooth', midiHz(root + n), t, sixteenth * 1.9, 0.055, 2200);
      voice('triangle', midiHz(root + n), t, sixteenth * 1.9, 0.07);
    }
  }
}

function buildMelody() {
  mus.melody = [0, 1, 2, 3].map(b => melodyBar(mus.mood, b, mus.variant));
}

function schedulerTick() {
  if (!ctx || !mus || ctx.state !== 'running') return;
  while (mus.nextTime < ctx.currentTime + 0.12) {
    if (mus.step % 16 === 0) {
      // 小節開頭：套用待換的曲子；每 16 小節換一次旋律變奏
      // boss 曲直接從主段開始（不要 4 小節前奏）
      if (pendingMood) { mus.mood = pendingMood; pendingMood = null; mus.bar = mus.mood.drums === 'hard' ? 4 : 0; mus.variant = 0; buildMelody(); }
      else if (mus.bar % 16 === 0 && mus.bar > 0) { mus.variant ^= 1; buildMelody(); }
    }
    if (musicOn) scheduleStep(mus.nextTime);
    mus.nextTime += 60 / mus.mood.bpm / 4;
    mus.step++;
    if (mus.step % 16 === 0) mus.bar++;
  }
}

/** 開始播（或切換）曲子。mood = 'menu' | 'L1'..'L6' | 'boss'（boss 用當關 level）。 */
export function startMusic(mood = 'menu', level = 1) {
  if (!ctx) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const m = mood === 'boss' ? bossMood(level) : (MOODS[mood] || MOODS.menu);
  if (!mus) {
    mus = { mood: m, step: 0, bar: m.drums === 'hard' ? 4 : 0, variant: 0, intensity: 0, nextTime: ctx.currentTime + 0.1 };
    buildMelody();
    schedTimer = setInterval(schedulerTick, 25);
  } else if (mus.mood !== m) {
    pendingMood = m; mus.intensity = 0;
  }
}
/** 狂暴等高強度段：0 正常 / 1 加密（16 分 hat、琶音全開、貝斯亮）。 */
export function setMusicIntensity(v) { if (mus) mus.intensity = v; }

/** 停止循環（GameOver/過關時，接短樂句）。 */
export function stopMusic() {
  if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
  mus = null; pendingMood = null;
}

/** 短樂句：'clear' 過關 / 'over' 被擊落 / 'victory' 全破。會先停掉循環。 */
export function musicStinger(kind) {
  if (!ctx) return;
  stopMusic();
  if (!musicOn) return;
  const t = ctx.currentTime + 0.05;
  const seq = {
    clear:   [[60, 0], [64, 0.12], [67, 0.24], [72, 0.36], [76, 0.48], [79, 0.6, 0.9]],
    over:    [[67, 0], [63, 0.25], [60, 0.5], [55, 0.75, 1.2]],
    victory: [[60, 0], [64, 0.15], [67, 0.3], [72, 0.45], [67, 0.75], [72, 0.9], [76, 1.05], [84, 1.2, 1.6]],
  }[kind] || [];
  for (const [n, dt, len = 0.2] of seq) {
    voice('sawtooth', midiHz(n), t + dt, len, 0.08, 2400);
    voice('triangle', midiHz(n), t + dt, len, 0.12);
  }
  const last = seq[seq.length - 1];
  if (last) for (const n of kind === 'over' ? [43, 46, 50] : [48, 52, 55]) voice('triangle', midiHz(n), t + last[1], 1.6, 0.09, 1200);
}

/** 音樂開關（M 鍵 / 按鈕）。回傳新狀態。 */
export function toggleMusic() {
  musicOn = !musicOn;
  try { localStorage.setItem('stormstrike_music', musicOn ? 'on' : 'off'); } catch {}
  return musicOn;
}
export function isMusicOn() { return musicOn; }
/** debug：目前曲子與段落。 */
export function getMusicState() { return mus ? { bpm: mus.mood.bpm, scale: mus.mood.scale, bar: mus.bar, variant: mus.variant, intensity: mus.intensity } : null; }

// ---- 暫停/恢復（凍結整個 AudioContext：BGM + SFX 全停）----
export function pauseAudio() {
  if (ctx && ctx.state === 'running') ctx.suspend();
}
export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
// debug：讀 AudioContext 狀態（'running'/'suspended'/'no-ctx'）
export function getAudioState() { return ctx ? ctx.state : 'no-ctx'; }/** debug：取音訊圖（錄音/量測用，tools/record-music.mjs）。 */
export function debugAudioGraph() { return { ctx, masterGain }; }
