export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  // 清掉現有敵機，等一個自然生成的
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies){e.mesh.visible=false;} G.enemies.length=0; return 1; })()`);
  await api.sleep(2500);
  // 凍敵機在 (8,8,60) hp=1
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,60); e.mesh.position.copy(e.pos); e.hp=1; G.score=0; G._fz=function(){e.pos.set(8,8,60);e.mesh.position.copy(e.pos);};} return G.enemies.length; })()`);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  let result='no-hit';
  for(let i=0;i<15;i++){
    await api.eval(`window.__G._fz&&window.__G._fz()`);
    await api.sleep(50);
    const hp = await api.eval(`window.__G.enemies[0]?window.__G.enemies[0].hp:'dead'`);
    if(hp==='dead'){ result='KILLED t'+i; break; }
  }
  const score = await api.eval(`window.__G.score`);
  console.log('HIT', result, 'score', score);
}
