export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,120); e.mesh.position.copy(e.pos); e.hp=99; G.score=0;} return G.enemies.length; })()`);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  // 發射後讀拖尾數（飛彈飛行中）
  await api.sleep(80);
  const s = await api.eval(`JSON.stringify({bullets:window.__G.bullets.length, trails:window.__countTrail()})`);
  console.log('TRAILS', s);
  await api.sleep(100);
  console.log('TRAILS2', await api.eval(`JSON.stringify({bullets:window.__G.bullets.length, trails:window.__countTrail()})`));
}
