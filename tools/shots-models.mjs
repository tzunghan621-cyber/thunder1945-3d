// ============================================================
//  shots-models.mjs — 模型展示截圖（暫停遊戲、把各型敵機排在鏡頭前、轉 3/4 角度）。
//  用法：node tools/cdp.mjs "http://127.0.0.1:8766/index.html?debug=1" tools/shots-models.mjs
// ============================================================
export async function run(api) {
  const ev = (e) => api.eval(`(async()=>{ ${e} })()`);
  const sleep = (ms) => api.sleep(ms);
  const tag = process.env.TAG ? '-' + process.env.TAG : '';
  await ev(`__G.state='playing'; __G.debugNoWaves=true; __G.lives=99; return 1;`);
  await sleep(1500);
  // 1) 玩家機特寫（鏡頭後方正常視角）+ 側面
  await ev(`__G.enemies.slice().forEach(e=>__killEnemy(e)); __G.paused=false; return 1;`);
  await sleep(800);
  await ev(`__G.paused=true; document.getElementById('menu').style.display='none'; return 1;`);
  await api.shot(`model-player${tag}`);
  // 2) 敵機陣列（3/4 角度）
  const types = ['strafe', 'diver', 'weaver', 'sweeper', 'kamikaze', 'drone', 'missile', 'gunship', 'turret'];
  await ev(`const T=${JSON.stringify(types)}; T.forEach((t,i)=>{ const col=i%3, row=Math.floor(i/3);
      const e=__spawnEnemy(t,{x:(1-col)*9, y:14-row*4.5, z:26+row*6, noSwarm:true});
      e.mesh.rotation.y = 0.7; e.mesh.rotation.x = 0.25; });
    __player.pos.y=1; return 1;`);
  await sleep(600);
  await api.shot(`model-enemies${tag}`);
  // 3) 各關 boss（暫停狀態下逐一生成在前方）
  for (let L = 1; L <= 6; L++) {
    await ev(`__G.enemies.slice().forEach(e=>__killEnemy(e)); __G.level=${L}; __setEnvLevel(${L});
      const b=__spawnEnemy('boss'); b.pos.z=48; b.pos.x=0; b.mesh.position.copy(b.pos); b.mesh.rotation.y=0.6; return 1;`);
    await sleep(500);
    await api.shot(`model-boss${L}${tag}`);
  }
}
