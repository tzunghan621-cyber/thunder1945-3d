export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  const chk = await api.eval(`
    (function(){
      const G=window.__G;
      if(!G.enemies.length) return 'NO ENEMY';
      const e=G.enemies[0];
      e.pos.set(8,8,50); e.mesh.position.copy(e.pos); e.hp=5;
      const dx=e.pos.x-G.px, dy=e.pos.y-G.py, dz=e.pos.z-G.pz;
      const dist=Math.sqrt(dx*dx+dy*dy+dz*dz);
      const dot=dz/dist;
      return JSON.stringify({enemyPos:[+e.pos.x.toFixed(1),+e.pos.y.toFixed(1),+e.pos.z.toFixed(1)],player:[G.px,G.py,G.pz],dist:+dist.toFixed(1),dot:+dot.toFixed(3),inRange:dist<=120&&dist>=1,inCone:dot>=0.707});
    })()
  `);
  console.log('LOCK MATH', chk);
}
