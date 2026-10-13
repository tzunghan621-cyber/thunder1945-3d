// 驗證 M9.14：失焦/切離直接凍結音訊（不靠 rAF 迴圈）
export async function run(api) {
  const ev = (e) => api.eval(e);
  // 初始化音訊 + 起 BGM
  const s0 = await ev(`(async()=>{ const m=await import('/src/audio.js'); m.initAudio(); m.startMusic(); return m.getAudioState(); })()`);
  await api.sleep(300);
  const s1 = await ev(`(async()=>{ const m=await import('/src/audio.js'); return m.getAudioState(); })()`);
  console.log('startMusic 後 ctx.state =', s1, '(起播後應 running)');

  // 模擬切離：設 playing + 後 dispatch blur（blur handler 直接調 pauseOnHide→pauseAudio）
  await ev(`window.__G.state='playing'; window.__G.paused=false;`);
  await ev(`window.dispatchEvent(new Event('blur'));`);
  await api.sleep(200);
  const s2 = await ev(`(async()=>{ const m=await import('/src/audio.js'); return m.getAudioState(); })()`);
  const paused = await ev(`window.__G.paused`);
  console.log('blur 後 ctx.state =', s2, '(期望 suspended), G.paused =', paused, '(期望 true)');

  // 恢復：focus → 但恢復靠 main.js 迴圈（rAF）。這裡直接測 resumeAudio 邏輯
  const s3 = await ev(`(async()=>{ const m=await import('/src/audio.js'); m.resumeAudio(); return m.getAudioState(); })()`);
  console.log('resumeAudio 後 ctx.state =', s3, '(期望 running)');
}