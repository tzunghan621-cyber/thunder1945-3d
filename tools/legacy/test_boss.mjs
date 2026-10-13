// test_boss.mjs — 驗證 boss 依關卡模式（發子彈 + 移動 + 血量）
export async function run(api) {
  const ev = (expr) => api.eval(`(function(){ return ${expr}; })()`);
  await api.sleep(1500);

  const results = {};
  for (const lv of [1, 2, 5]) {
    await api.eval(`(function(){ const G=window.__G; G.state='playing'; G.level=${lv}; G.enemies.length=0; G.enemyBullets.length=0; G.lives=99; const b=window.__spawnEnemy('boss'); b.pos.z=70; b.pos.x=0; b.baseX=0; b.pos.y=10; window.__boss=b; return 1; })()`);
    const x0 = await ev('window.__boss.pos.x');
    await api.sleep(1500); // ~90 幀，讓 boss 發子彈 + 移動
    const r = await api.eval(`(function(){ const b=window.__boss; const G=window.__G; return JSON.stringify({hp:b.hp, move:b.mode.move, fire:b.mode.fire, eb:G.enemyBullets.length, x:+b.pos.x.toFixed(1)}); })()`);
    results['L' + lv] = { x0: +x0.toFixed(1), ...JSON.parse(r) };
  }
  console.log('BOSS ' + JSON.stringify(results));
}