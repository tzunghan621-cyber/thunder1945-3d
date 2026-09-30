export async function run(api) {
  await api.key('keyDown', 'Enter', 'Enter', 13);
  await api.key('keyUp', 'Enter', 'Enter', 13);
  await api.sleep(400);
  await api.eval(`(function(){ const G=window.__G; for(const e of G.enemies) e.mesh.visible=false; G.enemies.length=0; return 1; })()`);
  await api.sleep(2000);
  await api.eval(`(function(){ const G=window.__G; if(G.enemies.length>0){const e=G.enemies[0]; e.pos.set(8,8,120); e.mesh.position.copy(e.pos); e.hp=99; G.score=0;} return G.enemies.length; })()`);
  await api.key('keyDown',' ','Space',32); await api.key('keyUp',' ','Space',32);
  await api.sleep(80);
  // 掃 scene：所有 sphere mesh 的 color + visible + 總數
  const s = await api.eval(`
    (function(){
      const scene = window.__scene;
      let spheres=0, orange=0, orangeVis=0, sample='';
      for(const o of scene.children){
        if(o.isMesh && o.geometry && o.geometry.type==='SphereGeometry'){
          spheres++;
          const hex = o.material.color.getHex();
          if(hex===0xffaa44){ orange++; if(o.visible){orangeVis++; if(!sample) sample='pos='+o.position.z.toFixed(1);} }
        }
      }
      return JSON.stringify({spheres, orange, orangeVis, sample});
    })()
  `);
  console.log('SCENE SCAN', s);
}
