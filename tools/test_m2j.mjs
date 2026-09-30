export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  // 圓錐外：(45,8,30) angle≈56° > 45°
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(45,8,30); e.mesh.position.copy(e.pos); e.hp=3; G.score=0;} return G.enemies.length; })()`);
  await api.sleep(2500);
  const r = await api.eval(`JSON.stringify({score:window.__G.score, enemies:window.__G.enemies.length, findLock: window.__findLock()?'Y':'N'})`);
  console.log('OUT-OF-CONE', r);
  await api.shot('m2_outcone');
}
