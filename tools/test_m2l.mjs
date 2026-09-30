export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=3; G.score=0;} return G.enemies.length; })()`);
  // 不發射 → 子彈應為 0
  await api.sleep(1000);
  const noFire = await api.eval(`JSON.stringify({bullets:window.__G.bullets.length, score:window.__G.score})`);
  console.log('NO FIRE (bullets 應 0)', noFire);
  // 按空白鍵發射
  await api.key('keyDown', ' ', 'Space', 32);
  await api.key('keyUp', ' ', 'Space', 32);
  await api.sleep(150);
  const fired = await api.eval(`JSON.stringify({bullets:window.__G.bullets.length, cd:window.__G.pShootTimer>0})`);
  console.log('AFTER FIRE (bullets 應 1, cd 應 true)', fired);
  // 冷卻中再按 → 不發
  await api.key('keyDown', ' ', 'Space', 32);
  await api.key('keyUp', ' ', 'Space', 32);
  await api.sleep(100);
  const cdBlock = await api.eval(`JSON.stringify({bullets:window.__G.bullets.length})`);
  console.log('CD BLOCK (bullets 應不變)', cdBlock);
  await api.sleep(2000);
  console.log('AFTER', await api.eval(`JSON.stringify({score:window.__G.score, enemies:window.__G.enemies.length})`));
}
