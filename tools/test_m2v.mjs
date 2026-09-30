// 驗證 swept：敵機凍在 z=50，子彈端點 z=50 但碰撞帶 [48.75,51.25]
// 端點判定：子彈 z 從 39→50，端點 z=50 在帶內會命中；要測 tunneling 需端點在帶外
// 用 hp=1，凍敵機，發射，看 hp 有沒有掉
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  // 敵機凍在 (8,8,50)，hp=1，每幀 freeze 防漂移
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=1; G.score=0; G._fz=function(){e.pos.set(8,8,50);e.mesh.position.copy(e.pos);};} return G.enemies.length; })()`);
  // 連續 freeze + 發射（freeze 每 50ms，發射一次）
  let hit=false;
  for(let i=0;i<10;i++){
    await api.eval(`window.__G._fz&&window.__G._fz()`);
    await api.sleep(50);
    if(i===2){ await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32); }
    const hp = await api.eval(`window.__G.enemies[0]?window.__G.enemies[0].hp:'dead'`);
    if(hp==='dead'){ hit=true; console.log('HIT at t'+i); break; }
  }
  console.log('RESULT', hit?'KILLED (swept 生效)':'NOT KILLED (tunneling 還在)');
}
