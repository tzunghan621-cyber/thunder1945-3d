// test_freeze.mjs — 第一發擊落後是否卡死（rAF 是否還活）
export async function run(api) {
  const ev = (expr) => api.eval(`(function(){ return ${expr}; })()`);
  await api.sleep(1500);

  // 開始遊戲
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(300);

  // 清掉自動生成的敵機，在玩家正前方放一隻 strafe
  await api.eval(`(function(){ const G=window.__G; G.enemies.length=0; G.bullets.length=0; window.__spawnEnemy('strafe',{x:0,y:8}); return G.enemies.length; })()`);
  await api.sleep(100);

  const t0 = await ev('window.__G.time');
  await api.sleep(400);
  const t1 = await ev('window.__G.time');
  const aliveBefore = t1 > t0;

  // 發射擊落
  await api.key('keyDown', ' ', 'Space', 32);
  await api.key('keyUp', ' ', 'Space', 32);
  await api.sleep(1200);

  const t2 = await ev('window.__G.time');
  await api.sleep(400);
  const t3 = await ev('window.__G.time');
  const aliveAfter = t3 > t2;

  const kills = await ev('window.__G.killCount');
  const score = await ev('window.__G.score');
  const state = await ev('window.__G.state');
  const enemies = await ev('window.__G.enemies.length');
  const powerups = await ev('window.__G.powerups.length');

  console.log('FREEZE ' + JSON.stringify({
    aliveBefore, aliveAfter, t0: +t0.toFixed(1), t1: +t1.toFixed(1),
    t2: +t2.toFixed(1), t3: +t3.toFixed(1),
    kills, score, state, enemies, powerups,
  }));
}