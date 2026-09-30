export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=3; G.score=0; G._fz=function(){e.pos.set(8,8,50);e.mesh.position.copy(e.pos);};} return G.enemies.length; })()`);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  // 每 40ms 讀飛彈位置 + 距敵機距離 + 有沒有 target
  for(let i=0;i<12;i++){
    await api.eval(`window.__G._fz&&window.__G._fz()`);
    await api.sleep(40);
    const s = await api.eval(`
      (function(){
        const G=window.__G;
        const b=G.bullets[G.bullets.length-1];
        const e=G.enemies[0];
        if(!b) return JSON.stringify({b:null, hp:e?e.hp:'dead'});
        const dx=b.pos.x-e.pos.x, dy=b.pos.y-e.pos.y, dz=b.pos.z-e.pos.z;
        return JSON.stringify({b:{x:+b.pos.x.toFixed(1),z:+b.pos.z.toFixed(1)}, dist:+Math.sqrt(dx*dx+dy*dy+dz*dz).toFixed(1), target:b.target?'Y':'N', hp:e?e.hp:'dead'});
      })()
    `);
    console.log('t'+i, s);
    if(JSON.parse(s).hp==='dead') break;
  }
}
