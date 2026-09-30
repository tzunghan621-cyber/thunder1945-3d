// 乾淨測試：放敵機後等足夠久，看 score 有沒有增加（導引命中）
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  // 清敵機
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  // 等自然生成
  await api.sleep(2000);
  // 放敵機在圓錐內斜側，hp=3
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=3; G.score=0;} return G.enemies.length; })()`);
  await api.sleep(3000); // 足夠多子彈發射
  const r = await api.eval('JSON.stringify({score:window.__G.score, enemies:window.__G.enemies.length})');
  console.log('RESULT', r);
  await api.shot('m2_homing_final');
}
