// 讀最新子彈（陣列最後）確認導引 engaged
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(300);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=1;} return G.enemies.length; })()`);
  await api.sleep(120); // ~7 幀
  const info = await api.eval(`
    (function(){
      const G = window.__G;
      const b = G.bullets[G.bullets.length-1];
      return JSON.stringify({
        n:G.bullets.length,
        last: b ? {x:+b.pos.x.toFixed(1), z:+b.pos.z.toFixed(1), vx:+b.vel.x.toFixed(2), vz:+b.vel.z.toFixed(2), target:b.target?'Y':'N'} : null,
        enemies:G.enemies.length, score:G.score
      });
    })()
  `);
  console.log('FRESHEST BULLET', info);
  await api.sleep(1200);
  console.log('AFTER', await api.eval('JSON.stringify({score:window.__G.score, enemies:window.__G.enemies.length})'));
}
