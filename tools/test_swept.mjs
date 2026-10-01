// swept collision 回歸測試（M3a 版）：凍第一架 + 移除其他，發射應命中。
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(2000); // 等 wave 1 生成
  // 凍第一架 (8,8,60) hp=1，其餘從 G.enemies 移除（findLockTarget 只看 G.enemies）
  const n = await api.eval(`(function(){ const G=window.__G; if(G.enemies.length===0) return 0;
    const keep=G.enemies[0]; keep.pos.set(8,8,60); keep.mesh.position.copy(keep.pos); keep.hp=1; G.score=0;
    for(let i=G.enemies.length-1;i>=1;i--){ G.enemies[i].mesh.visible=false; G.enemies.splice(i,1); }
    G._fz=function(){keep.pos.set(8,8,60);keep.mesh.position.copy(keep.pos);}; return 1; })()`);
  if (n === 0) { console.log('SKIP no enemy yet'); return; }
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
