export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(10,8,50); e.mesh.position.copy(e.pos); e.hp=5; G.score=0;} return G.enemies.length; })()`);
  let maxX=0;
  for(let i=0;i<8;i++){
    await api.sleep(80);
    const s = await api.eval(`(function(){const G=window.__G; let mx=0; for(const b of G.bullets) if(b.pos.x>mx) mx=b.pos.x; const e=G.enemies[0]; return JSON.stringify({mx:+mx.toFixed(1), hp:e?e.hp:'dead', score:G.score});})()`);
    const o = JSON.parse(s);
    if(o.mx>maxX) maxX=o.mx;
    console.log('t'+i, s);
  }
  console.log('MAX BULLET X (target x=10, 大幅超過=繞圈):', maxX);
}
