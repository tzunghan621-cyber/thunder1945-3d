// ============================================================
//  record-music.mjs — 錄各曲 BGM 樣本 + 量測響度/峰值（音樂改動的回歸檢查）。
//  用法：node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/record-music.mjs
//  輸出：SCRATCH/music-<曲>.webm（可直接聽）+ 每曲 RMS/峰值（峰值 ≥ 1.0 = 破音）。
//  環境變數 SECONDS（每曲秒數，預設 14）。
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
export async function run(api) {
  const SCRATCH = process.env.SCRATCH || path.join(os.tmpdir(), 'stormstrike-cdp');
  const secs = +(process.env.SECONDS || 14);
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  await api.key('keyDown', 'Enter', 'Enter', 13); await api.key('keyUp', 'Enter', 'Enter', 13); // 使用者手勢 → 解鎖 AudioContext
  await api.sleep(800);
  await ev(`__G.debugNoWaves = true; __G.enemies.slice().forEach(e=>__killEnemy(e)); return 1;`);
  const moods = [['menu', 1], ['L1', 1], ['L2', 2], ['L4', 4], ['L6', 6], ['boss', 3]];
  for (const [mood, level] of moods) {
    const r = await ev(`
      const A = __audio; const { ctx, masterGain } = A.debugAudioGraph();
      if (!ctx) return { err: 'no audio ctx' };
      A.stopMusic(); A.startMusic('${mood}', ${level});
      if ('${mood}' !== 'boss') {} // boss 曲從主段開始
      const dest = ctx.createMediaStreamDestination(); masterGain.connect(dest);
      const an = ctx.createAnalyser(); an.fftSize = 2048; masterGain.connect(an);
      const buf = new Float32Array(an.fftSize); let peak = 0, sq = 0, n = 0;
      const rec = new MediaRecorder(dest.stream); const chunks = []; rec.ondataavailable = e => chunks.push(e.data);
      rec.start();
      const t0 = performance.now();
      while (performance.now() - t0 < ${secs} * 1000) {
        an.getFloatTimeDomainData(buf);
        for (const v of buf) { const a = Math.abs(v); if (a > peak) peak = a; sq += v * v; n++; }
        await new Promise(r => setTimeout(r, 40));
      }
      rec.stop(); await new Promise(r => rec.onstop = r);
      masterGain.disconnect(dest); masterGain.disconnect(an);
      const blob = new Blob(chunks, { type: rec.mimeType });
      const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(blob); });
      return { rms: +Math.sqrt(sq / n).toFixed(4), peak: +peak.toFixed(3), state: A.getMusicState(), b64 };`);
    if (r.err) { console.log(mood, r.err); continue; }
    const file = path.join(SCRATCH, `music-${mood}.webm`);
    fs.writeFileSync(file, Buffer.from(r.b64, 'base64'));
    console.log('MUSIC', mood, JSON.stringify({ rms: r.rms, peak: r.peak, bpm: r.state && r.state.bpm, scale: r.state && r.state.scale }), file);
  }
}
