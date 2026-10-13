// ============================================================
//  balance-run.mjs — bot 從第 1 關打到全破（或逾時），量每關時長/掉命/火力。
//  用法：node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/balance-run.mjs
//  命數鎖 99（只計數），火力照正常規則升降。檢查：波次會不會卡住、整場多長。
// ============================================================
export async function run(api) {
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  await ev(`await new Promise((res,rej)=>{const s=document.createElement('script'); s.src='tools/autopilot.js'; s.onload=res; s.onerror=rej; document.head.appendChild(s);});
            __G.state='playing'; __G.lives=99; __autopilot.start({ reaction: 6 }); return 1;`);
  const rows = [];
  let lvl = 1, t0 = 0, lost0 = 0, waveSeen = '', stuck = 0;
  const real0 = Date.now();
  while (Date.now() - real0 < 20 * 60 * 1000) {
    await api.sleep(1000);
    const s = await ev(`const st=__autopilot.stats(); if (__G.state==='levelclear') __advanceLevel();
      return { state: __G.state, level: __G.level, t: st.seconds, lost: st.livesLost, pw: __G.powerLevel,
               wave: document.getElementById('hud').textContent.split(String.fromCharCode(10))[1], n: __G.enemies.length, score: __G.score };`);
    if (s.level !== lvl || s.state === 'victory') {
      rows.push({ level: lvl, sec: +(s.t - t0).toFixed(1), livesLost: s.lost - lost0, pwAtEnd: s.pw, score: s.score });
      console.log(JSON.stringify(rows[rows.length - 1]));
      lvl = s.level; t0 = s.t; lost0 = s.lost;
      if (s.state === 'victory') break;
    }
    stuck = s.wave === waveSeen ? stuck + 1 : 0; waveSeen = s.wave;
    if (stuck > 150) { console.log('STUCK?', JSON.stringify(s)); break; }
  }
  console.table(rows);
}
