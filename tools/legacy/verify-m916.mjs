// 驗證 M9.16：敵機血量隨關卡遞增（L1 ×1.0 → L6 ×2.0）
export async function run(api) {
  const ev = (e) => api.eval(e);
  await ev(`(function(){ window.__G.state='playing'; return 1; })()`);
  const results = [];
  for (const lvl of [1, 3, 6]) {
    await ev(`(function(){ window.__G.enemies.length=0; window.__G.level=${lvl}; window.__spawnEnemy('strafe', {x:0,y:8,z:100}); return 1; })()`);
    const hp = await ev(`(function(){ const e=window.__G.enemies.find(e=>e.type==='strafe'); return e?e.hp:'none'; })()`);
    results.push(`L${lvl} strafe hp=${hp}`);
    // gunship
    await ev(`(function(){ window.__G.enemies.length=0; window.__G.level=${lvl}; window.__spawnEnemy('gunship', {x:0,y:8,z:100}); return 1; })()`);
    const ghp = await ev(`(function(){ const e=window.__G.enemies.find(e=>e.type==='gunship'); return e?e.hp:'none'; })()`);
    results.push(`L${lvl} gunship hp=${ghp}`);
  }
  // boss 不該被 scale（L6 boss 應 200）
  await ev(`(function(){ window.__G.enemies.length=0; window.__G.level=6; window.__spawnEnemy('boss'); return 1; })()`);
  const bhp = await ev(`(function(){ const e=window.__G.enemies.find(e=>e.type==='boss'); return e?e.hp:'none'; })()`);
  results.push(`L6 boss hp=${bhp} (期望 200，不被 scale)`);
  console.log(results.join('\n'));
  // 期望：L1 strafe=3, L3 strafe=5, L6 strafe=6; L1 gunship=12, L6 gunship=24; L6 boss=200
}