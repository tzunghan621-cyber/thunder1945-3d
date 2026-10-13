// ============================================================
//  balance-bosses.mjs — 用 autopilot bot 打 6 關 boss，量化平衡。
//  用法：node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/balance-bosses.mjs
//  輸出每關：擊破秒數（遊戲時間）、掉命數、齊射數、翻滾數。命數鎖 99 只計數不 game over。
//  環境變數 PW=0..3 可固定火力（預設依關卡：L1-2 PW1、L3-4 PW2、L5-6 PW3）。
// ============================================================
export async function run(api) {
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  await ev(`await new Promise((res,rej)=>{const s=document.createElement('script'); s.src='tools/autopilot.js'; s.onload=res; s.onerror=rej; document.head.appendChild(s);});
            __G.state='playing'; return 1;`);
  const pwFor = (L) => process.env.PW !== undefined ? +process.env.PW : [1, 1, 2, 2, 3, 3][L - 1];
  const rows = [];
  for (let L = 1; L <= 6; L++) {
    const r = await ev(`
      __restart(true); __resetWaves(${L}); __setEnvLevel(${L}); __G.powerLevel=${pwFor(L)}; __G.lives=99;
      __jumpWave(5);
      __autopilot.start({ reaction: 6 });
      const r0 = Date.now(); let seen = false, maxGameSec = 120;
      while (Date.now() - r0 < 150000) {
        await new Promise(r => setTimeout(r, 200));
        __G.powerLevel = ${pwFor(L)}; // 鎖定火力（撿到 power 不升、受擊不降），量的是固定火力下的 boss 強度
        const b = __G.enemies.find(e => e.type === 'boss');
        if (b) seen = true;
        if ((seen && !b) || __autopilot.stats().seconds > maxGameSec) break;
      }
      const st = __autopilot.stats(); __autopilot.stop();
      const b = __G.enemies.find(e => e.type === 'boss');
      return { L: ${L}, pw: ${pwFor(L)}, sec: st.seconds, livesLost: st.livesLost, salvos: st.salvos, rolls: st.rolls,
               result: b ? 'TIMEOUT hp' + Math.round(b.hp) + ' pods' + b.podsAlive : 'killed' };`);
    console.log(JSON.stringify(r));
    rows.push(r);
  }
  console.table(rows);
}
