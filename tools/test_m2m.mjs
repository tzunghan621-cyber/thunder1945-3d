export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=2; G.score=0; G._fz=function(){e.pos.z=50;e.mesh.position.z=50;};} return G.enemies.length; })()`);
  // 每 100ms 凍一次 + 發射
  for(let i=0;i<6;i++){
    await api.eval(`window.__G._fz&&window.__G._fz()`);
    await api.sleep(100);
    if(i===1){ await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32); }
    if(i===3){ await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32); }
    const s = await api.eval(`JSON.stringify({score:window.__G.score, hp:window.__G.enemies[0]?window.__G.enemies[0].hp:'dead'})`);
    console.log('t'+i, s);
  }
}
