// 診斷：讀子彈 vel 確認導引有沒有在彎
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(300);
  await api.eval(`(function(){ const G = window.__G; for (const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=1;} return G.enemies.length; })()`);
  // 等 10 幀（~166ms）讀子彈 vel
  await api.sleep(170);
  const info = await api.eval(`
    (function(){
      const G = window.__G;
      const bs = G.bullets.slice(0,3).map(b => ({
        x:+b.pos.x.toFixed(1), z:+b.pos.z.toFixed(1),
        vx:+b.vel.x.toFixed(2), vz:+b.vel.z.toFixed(2),
        target: b.target ? 'yes' : 'no'
      }));
      return JSON.stringify({bullets:bs, enemies:G.enemies.length, score:G.score});
    })()
  `);
  console.log('BULLET STATE', info);
  await api.sleep(1500);
  const after = await api.eval('window.__G ? JSON.stringify({score:__G.score, enemies:__G.enemies.length}) : "noG"');
  console.log('AFTER', after);
}
