// 直接驗證：找有 target 的子彈，看 vel.x 是否非零（導引在彎）
export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  // 放敵機在圓錐內，並把它 speed 凍住：改 pos 每幀回位（用 hook）
  await api.eval(`
    (function(){
      const G=window.__G;
      if(G.enemies.length>0){
        const e=G.enemies[0];
        e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=5;
        // 凍住：每幀把 z 拉回 50（hook 到 update 後）
        G._freeze = function(){ e.pos.z=50; e.mesh.position.z=50; };
      }
      return G.enemies.length;
    })()
  `);
  // 每 100ms 凍一次 + 讀有 target 的子彈
  for (let i=0;i<8;i++){
    await api.eval(`window.__G._freeze && window.__G._freeze()`);
    await api.sleep(100);
    const b = await api.eval(`
      (function(){
        const G=window.__G;
        const withT = G.bullets.filter(x=>x.target);
        const s = withT.slice(0,2).map(x=>({x:+x.pos.x.toFixed(1),z:+x.pos.z.toFixed(1),vx:+x.vel.x.toFixed(2),vz:+x.vel.z.toFixed(2)}));
        return JSON.stringify({locked:withT.length, sample:s, enemies:G.enemies.length, score:G.score});
      })()
    `);
    console.log('t'+i, b);
  }
}
