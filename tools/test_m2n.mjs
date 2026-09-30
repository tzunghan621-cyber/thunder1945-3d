export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=5; G.score=0; G._fz=function(){e.pos.z=50;e.mesh.position.z=50;};} return G.enemies.length; })()`);
  // 發射 2 發（隔 600ms 過冷卻）
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  await api.sleep(600);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  await api.sleep(200);
  // 截圖（飛彈 + 拖尾飛行中）
  await api.shot('m2_trail');
  const s = await api.eval(`JSON.stringify({bullets:window.__G.bullets.length, score:window.__G.score, hp:window.__G.enemies[0]?window.__G.enemies[0].hp:'dead'})`);
  console.log('STATE', s);
  await api.sleep(1500);
  console.log('AFTER', await api.eval(`JSON.stringify({score:window.__G.score, hp:window.__G.enemies[0]?window.__G.enemies[0].hp:'dead'})`));
}
