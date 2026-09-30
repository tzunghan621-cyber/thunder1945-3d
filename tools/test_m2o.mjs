export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  // 敵機放遠一點 z=100，飛彈 11/幀 → 9 幀才到，有時間截
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,100); e.mesh.position.copy(e.pos); e.hp=5; G.score=0;} return G.enemies.length; })()`);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  // 發射後 ~3 幀截圖（飛彈飛行中 + 拖尾）
  await api.sleep(60);
  await api.shot('m2_trail2');
  const s = await api.eval(`JSON.stringify({bullets:window.__G.bullets.length})`);
  console.log('IN-FLIGHT', s);
}
