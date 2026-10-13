// test_killEnemy 直接觸發擊落路徑（spawnExplosion + maybeDrop + killEnemy），看是否凍住/拋錯
export async function run(api) {
  const ev = (expr) => api.eval(`(function(){ return ${expr}; })()`);
  await api.sleep(1500);
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(300);

  // 生成一隻 strafe
  await api.eval(`(function(){ const G=window.__G; G.enemies.length=0; G.bullets.length=0; window.__spawnEnemy('strafe',{x:0,y:8}); return G.enemies.length; })()`);
  await api.sleep(100);

  const t0 = await ev('window.__G.time');
  await api.sleep(300);
  const t1 = await ev('window.__G.time');
  const aliveBefore = t1 > t0;

  // 直接觸發擊落（繞過飛彈命中，直接測擊落路徑）
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length){ window.__killEnemy(G.enemies[0]); } return G.killCount; })()`);
  await api.sleep(300);
  const t2 = await ev('window.__G.time');
  await api.sleep(300);
  const t3 = await ev('window.__G.time');
  const aliveAfter = t3 > t2;

  // 再連續擊落 5 隻（壓力測試）
  for (let i = 0; i < 5; i++) {
    await api.eval(`(function(){ const G=window.__G; G.enemies.length=0; const e=window.__spawnEnemy('strafe',{x:0,y:8}); window.__killEnemy(e); return G.killCount; })()`);
    await api.sleep(80);
  }
  await api.sleep(300);
  const t4 = await ev('window.__G.time');
  await api.sleep(300);
  const t5 = await ev('window.__G.time');
  const aliveAfter5 = t5 > t4;

  const kills = await ev('window.__G.killCount');
  const score = await ev('window.__G.score');
  const state = await ev('window.__G.state');
  const powerups = await ev('window.__G.powerups.length');

  console.log('KILLPATH ' + JSON.stringify({
    aliveBefore, aliveAfter, aliveAfter5,
    t1: +t1.toFixed(1), t3: +t3.toFixed(1), t5: +t5.toFixed(1),
    kills, score, state, powerups,
  }));
}