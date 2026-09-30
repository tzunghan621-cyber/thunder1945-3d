// M2 導引驗證 v2：圓錐內斜側敵機 → 命中；圓錐外 → 不命中
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(300);

  await api.eval(`(function(){ const G = window.__G; for (const e of G.enemies) { e.mesh.visible = false; } G.enemies.length = 0; return 'cleared'; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G = window.__G; if (G.enemies.length > 0) { const e = G.enemies[0]; e.pos.set(8, 8, 50); e.mesh.position.copy(e.pos); e.hp = 1; } return G.enemies.length; })()`);
  await api.sleep(1500);
  const a1 = await api.eval('window.__G ? JSON.stringify({score:__G.score, enemies:__G.enemies.length}) : "noG"');
  console.log('IN-CONE (8,8,50) ->', a1);

  await api.sleep(2500);
  await api.eval(`(function(){ const G = window.__G; for (const e of G.enemies) { e.mesh.visible = false; } G.enemies.length = 0; return 'cleared'; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G = window.__G; if (G.enemies.length > 0) { const e = G.enemies[0]; e.pos.set(40, 8, 40); e.mesh.position.copy(e.pos); e.hp = 1; } return G.enemies.length; })()`);
  await api.sleep(2000);
  const a2 = await api.eval('window.__G ? JSON.stringify({score:__G.score, enemies:__G.enemies.length}) : "noG"');
  console.log('OUT-OF-CONE (40,8,40) ->', a2);

  await api.shot('m2_homing2');
}
